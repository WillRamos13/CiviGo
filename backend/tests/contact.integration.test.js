const test = require("node:test"),
  assert = require("node:assert/strict"),
  { randomUUID } = require("node:crypto");
const connection = process.env.TEST_DATABASE_URL;
test(
  "private contact inbox requires verified ownership to send and an administrator to read or attend",
  { skip: !connection },
  async (t) => {
    assert.ok(
      ["127.0.0.1", "localhost"].includes(new URL(connection).hostname),
    );
    require("./helpers/provider-environment").disableExternalProviders();
    process.env.NODE_ENV = "test";
    const { PrismaClient } = require("@prisma/client"),
      db = new PrismaClient({ datasourceUrl: connection });
    const previous = globalThis.__civigoPrisma;
    globalThis.__civigoPrisma = db;
    const users = [],
      tokens = [],
      uid = randomUUID();
    let server;
    try {
      const { hashToken } = require("../src/lib/auth");
      for (const [index, rol, verified] of [
        [0, "USUARIO", true],
        [1, "ADMIN", true],
        [2, "USUARIO", false],
      ]) {
        const user = await db.user.create({
          data: {
            correo: `contact-${index}-${uid}@example.invalid`,
            nombreUsuario: `contact-${index}-${uid}`,
            telefono: "contact-fixture:" + uid + ":" + index,
            password: "not-used-by-test",
            rol,
            correoVerificado: verified,
          },
        });
        users.push(user);
        const token = String(index + 1).repeat(64);
        tokens.push(token);
        await db.session.create({
          data: {
            id: hashToken(token),
            usuarioId: user.id,
            expiresAt: new Date(Date.now() + 60000),
          },
        });
      }
      const express = require("express"),
        app = express();
      app.use(express.json());
      app.use("/api", require("../src/routes/contact"));
      app.use((error, req, res, next) =>
        res.status(error.status || 500).json({ error: error.message }),
      );
      server = app.listen(0, "127.0.0.1");
      await new Promise((resolve) => server.once("listening", resolve));
      const call = async (path, actor, method = "GET", body) => {
        const response = await fetch(
          `http://127.0.0.1:${server.address().port}/api${path}`,
          {
            method,
            headers: {
              "Content-Type": "application/json",
              ...(actor == null
                ? {}
                : { Cookie: `civigo_session=${tokens[actor]}` }),
            },
            ...(body ? { body: JSON.stringify(body) } : {}),
          },
        );
        return { status: response.status, data: await response.json() };
      };
      const body = {
        asunto: "Consulta privada",
        mensaje: "Necesito ayuda con mi cuenta de CiviGo.",
      };
      assert.equal((await call("/contact", null, "POST", body)).status, 401);
      assert.equal((await call("/contact", 2, "POST", body)).status, 403);
      assert.equal((await call("/admin/contact", 0)).status, 403);
      const sent = await call("/contact", 0, "POST", body);
      assert.equal(sent.status, 201);
      const inbox = await call("/admin/contact", 1);
      assert.equal(inbox.status, 200);
      const entry = inbox.data.find((row) => row.id === sent.data.id);
      assert.equal(entry.correo, users[0].correo);
      assert.equal(
        (await call("/admin/contact", 0, "PATCH", { clave: entry.clave }))
          .status,
        403,
      );
      assert.equal(
        (await call("/admin/contact", 1, "PATCH", { clave: "reglas" })).status,
        400,
      );
      assert.equal(
        (await call("/admin/contact", 1, "PATCH", { clave: entry.clave }))
          .status,
        200,
      );
      assert.equal(
        (await db.appConfig.findUnique({ where: { clave: entry.clave } })).valor
          .estado,
        "ATENDIDO",
      );
      const providers = require("../src/lib/providers");
      let acceptEmail = false;
      const mockMail = t.mock.method(providers, "sendEmail", async () => acceptEmail);
      const replyPath = "/admin/contact/respuesta";
      const reply = { clave: entry.clave, respuesta: "Ya revisamos tu consulta y tienes respuesta." };
      assert.equal((await call(replyPath, 0, "PATCH", reply)).status, 403);
      const answered = await call(replyPath, 1, "PATCH", reply);
      assert.equal(answered.status, 200);
      assert.equal(answered.data.avisoCorreo, "PENDIENTE");
      const own = await call("/contact/mine?page=1", 0);
      assert.equal(own.data.items[0].respuesta, reply.respuesta);
      assert.equal(own.data.items[0].correo, undefined);
      assert.equal(own.data.items[0].atendidoPor, undefined);
      assert.equal((await call("/contact/mine?page=1", 2)).data.total, 0);
      assert.equal((await call("/contact/mine", null)).status, 401);
      assert.equal((await call(replyPath, 1, "PATCH", { ...reply, respuesta: "Otra revisión" })).status, 409);
      acceptEmail = true;
      const retry = { clave: entry.clave, reintentarCorreo: true };
      assert.equal((await call(replyPath, 1, "PATCH", retry)).data.avisoCorreo, "ENVIADO");
      assert.equal((await call(replyPath, 1, "PATCH", retry)).data.avisoCorreo, "ENVIADO");
      assert.equal(mockMail.mock.calls.length, 2);
      for (const { arguments: args } of mockMail.mock.calls) {
        assert.equal(args[0], users[0].correo);
        assert.equal(args[3].idempotencyKey, `contact-reply-${entry.id}`);
      }
      const parallel = await Promise.all(
        Array.from({ length: 8 }, () => call("/contact", 0, "POST", body)),
      );
      assert.equal(
        parallel.filter((result) => result.status === 201).length,
        4,
      );
      assert.ok(
        parallel
          .filter((result) => result.status !== 201)
          .every((result) => result.status === 429),
        JSON.stringify(
          parallel.map((result) => ({
            status: result.status,
            error: result.data.error,
          })),
        ),
      );
      assert.equal(
        await db.appConfig.count({
          where: { clave: { startsWith: `contact:${users[0].id}:` } },
        }),
        5,
      );
      assert.equal((await call("/contact", 0, "POST", body)).status, 429);
      const historicalTickets = Array.from({ length: 205 }, (_, i) => {
        const id = randomUUID();
        return { clave: `contact:${users[0].id}:${id}`, actualizadoEn: new Date(2015, 0, i+1),
          valor: { ...body, id, usuarioId: users[0].id, estado: "PENDIENTE", creadoEn: "2015-01-01T00:00:00.000Z" } };
      });
      await db.appConfig.createMany({ data: historicalTickets });
      const oldest = await call("/admin/contact?page=1&limit=20&estado=PENDIENTE", 1);
      assert.equal(oldest.data.items[0].clave, historicalTickets[0].clave);
      const last = await call("/contact/mine?page=11&limit=20&estado=PENDIENTE", 0);
      assert.equal(last.data.total, 209);
      assert.equal(last.data.items.length, 9);
      assert.equal((await call("/admin/contact?page=1&estado=DESCONOCIDO", 1)).status, 400);
    } finally {
      if (server) await new Promise((resolve) => server.close(resolve));
      await db.appConfig.deleteMany({
        where: {
          OR: users.map((user) => ({
            clave: { startsWith: `contact:${user.id}:` },
          })),
        },
      });
      await db.session.deleteMany({
        where: { usuarioId: { in: users.map((user) => user.id) } },
      });
      await db.user.deleteMany({
        where: { id: { in: users.map((user) => user.id) } },
      });
      await db.$disconnect();
      if (previous === undefined) delete globalThis.__civigoPrisma;
      else globalThis.__civigoPrisma = previous;
    }
  },
);
