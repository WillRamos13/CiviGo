"use strict";
const express = require("express"),
  { randomUUID } = require("node:crypto"),
  db = require("../lib/db");
const { auth, requireEmail } = require("../lib/auth"),
  { asyncRoute, text, HttpError } = require("../lib/http");
const router = express.Router();
const { currentParticipant } = require("../lib/auth");
const { pagination, pageResult } = require("../lib/pagination");
const providers = require("../lib/providers");
router.post(
  "/contact",
  auth,
  requireEmail,
  asyncRoute(async (req, res) => {
    const asunto = text(req.body.asunto, "Asunto", 100, 3),
      mensaje = text(req.body.mensaje, "Mensaje", 3000, 10);
    const id = randomUUID();
    await db.$transaction(
      async (tx) => {
        // Serialize this account's quota before reading it. ReadCommitted takes a
        // fresh snapshot after the lock; Serializable snapshots can exhaust retries
        // under a burst even when the quota has already been reached.
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${req.user.id} FOR UPDATE`;
        await currentParticipant(tx, req.user.id);
        const recent = await tx.appConfig.count({
          where: {
            clave: { startsWith: `contact:${req.user.id}:` },
            valor: { path: ["creadoEn"], gte: new Date(Date.now() - 3600000).toISOString() },
          },
        });
        if (recent >= 5)
          throw new HttpError(
            429,
            "Ya enviaste varias consultas. Inténtalo más tarde.",
          );
        await tx.appConfig.create({
          data: {
            clave: `contact:${req.user.id}:${id}`,
            valor: {
              id,
              usuarioId: req.user.id,
              nickname: req.user.nombreUsuario,
              correo: req.user.correo,
              asunto,
              mensaje,
              estado: "PENDIENTE",
              creadoEn: new Date().toISOString(),
            },
          },
        });
      },
      { isolationLevel: "ReadCommitted", maxWait: 10000, timeout: 30000 },
    );
    res.status(201).json({
      id,
      mensaje: "Tu consulta quedó registrada para el equipo de CiviGo.",
    });
  }),
);

async function inbox(req, res, personal) {
  const paging = pagination(req.query, 200);
  const where = { clave: { startsWith: personal ? `contact:${req.user.id}:` : "contact:" } };
  if (req.query.estado !== undefined) {
    if (!["PENDIENTE", "ATENDIDO"].includes(req.query.estado))
      throw new HttpError(400, "Estado de consulta inválido.");
    where.valor = { path: ["estado"], equals: req.query.estado };
  }
  const entries = db.appConfig.findMany({
    where,
    orderBy: [{ actualizadoEn: req.query.estado === "PENDIENTE" ? "asc" : "desc" }, { clave: "asc" }],
    ...paging.args,
  });
  const [rows, count] = paging.paged
    ? await db.$transaction([entries, db.appConfig.count({ where })])
    : [await entries, 0];
  const items = rows.map(({ clave, valor }) => {
    if (!personal) return { ...valor, clave };
    const { id, asunto, mensaje, estado, creadoEn, respuesta, atendidoEn } = valor;
    return { id, asunto, mensaje, estado, creadoEn, respuesta, atendidoEn };
  });
  res.set("Cache-Control", "private, no-store");
  res.json(pageResult(items, count, paging));
}
router.get("/contact/mine", auth, asyncRoute((req, res) => inbox(req, res, true)));
router.use("/admin/contact", auth, (req, res, next) =>
  req.user.rol === "ADMIN"
    ? next()
    : next(new HttpError(403, "Se requiere acceso de administrador.")),
);
router.get(
  "/admin/contact",
  asyncRoute((req, res) => inbox(req, res, false)),
);
router.patch(
  ["/admin/contact", "/admin/contact/respuesta"],
  asyncRoute(async (req, res) => {
    const clave = text(req.body.clave, "Consulta", 200, 10);
    if (!/^contact:\d+:[a-f0-9-]{36}$/.test(clave))
      throw new HttpError(400, "Consulta inválida.");
    const reply = req.body.respuesta === undefined ? null : text(req.body.respuesta, "Respuesta", 3000, 3);
    const retry = req.body.reintentarCorreo === true;
    if (req.path.endsWith("/respuesta") && !reply && !retry)
      throw new HttpError(400, "Escribe una respuesta para esta consulta.");
    if (retry && reply) throw new HttpError(400, "Reintenta el aviso de la respuesta ya guardada.");
    const record = await db.$transaction(async tx => {
      const [row] = await tx.$queryRaw`SELECT valor FROM "AppConfig" WHERE clave = ${clave} FOR UPDATE`;
      if (!row) throw new HttpError(404, "Consulta no encontrada.");
      const previous = row.valor;
      if (retry && !previous.respuesta) throw new HttpError(409, "La consulta aún no tiene respuesta.");
      if (previous.respuesta && reply && previous.respuesta !== reply)
        throw new HttpError(409, "Otro administrador ya respondió esta consulta. Actualiza la lista.");
      if (retry || previous.respuesta || (previous.estado === "ATENDIDO" && !reply)) return previous;
      const valor = { ...previous, estado: "ATENDIDO", atendidoPor: req.user.id,
        atendidoEn: new Date().toISOString(),
        ...(reply ? { respuesta: reply, avisoCorreo: "PENDIENTE" } : {}) };
      await tx.appConfig.update({ where: { clave }, data: { valor } });
      return valor;
    });
    let avisoCorreo = record.avisoCorreo;
    if ((reply || retry) && avisoCorreo === "PENDIENTE") {
      // The reply is already available to its owner, including when delivery fails.
      const owner = await db.user.findUnique({
        where: { id: record.usuarioId }, select: { correo: true, correoVerificado: true },
      });
      const sent = owner?.correoVerificado && owner.correo === record.correo &&
        await providers.sendEmail(owner.correo, "CiviGo respondió a tu consulta",
          '<p>Tu respuesta está disponible en tu cuenta de CiviGo.</p><p><a href="https://civigo.online/contactanos">Consultar la respuesta</a></p>',
          { idempotencyKey: `contact-reply-${record.id}` });
      if (sent) {
        await db.appConfig.updateMany({
          where: { clave, valor: { path: ["avisoCorreo"], equals: "PENDIENTE" } },
          data: { valor: { ...record, avisoCorreo: "ENVIADO" } },
        });
        avisoCorreo = "ENVIADO";
      }
    }
    res.json({ atendido: true, avisoCorreo });
  }),
);
module.exports = router;
