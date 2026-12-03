import { useState } from "react";
import { api } from "@/lib/api";
import { usePagedRemote, Pagination, RemoteStatus, Feedback, message, dateTime } from "./common";
type Contact = {
  id: string;
  clave: string;
  nickname: string;
  correo: string;
  asunto: string;
  mensaje: string;
  estado: string;
  creadoEn: string;
  respuesta?: string;
  avisoCorreo?: "PENDIENTE" | "ENVIADO";
};
export default function ContactPanel() {
  const [status, setStatus] = useState("PENDIENTE");
  const inbox = usePagedRemote<Contact>("/admin/contact", { estado: status, limit: 20 });
  const { data, error, loading, reload } = inbox;
  const [failure, setFailure] = useState(""),
    [busy, setBusy] = useState("");
  const [success, setSuccess] = useState("");
  const [editor, setEditor] = useState<{ id: string; reply: string } | null>(null);
  async function save(row: Contact, action: "reply" | "close" | "retry") {
    setBusy(row.id); setFailure(""); setSuccess("");
    try {
      const result = await api<{ avisoCorreo?: string }>(action === "close" ? "/admin/contact" : "/admin/contact/respuesta", {
        method: "PATCH",
        body: JSON.stringify({ clave: row.clave, ...(action === "reply" ? { respuesta: editor?.reply } : {}),
          ...(action === "retry" ? { reintentarCorreo: true } : {}) }),
      });
      setEditor(null);
      setSuccess(action === "close" ? "Consulta marcada como atendida." :
        result.avisoCorreo === "ENVIADO" ? "Respuesta publicada. El proveedor aceptó el aviso por correo." :
        "Respuesta publicada. El aviso por correo quedó pendiente y se puede reintentar desde Atendidas.");
      reload();
    } catch (reason) { setFailure(message(reason)); }
    finally { setBusy(""); }
  }
  return (
    <section className="card">
      <div className="card-header">
        <h2>Consultas de Contáctanos</h2>
        <button className="btn btn-secondary" onClick={reload}>
          Actualizar
        </button>
      </div>
      <label className="field">Estado de la consulta
        <select value={status} disabled={!!busy} onChange={e => { setStatus(e.target.value); setEditor(null); }}>
          <option value="PENDIENTE">Pendientes · más antiguas primero</option>
          <option value="ATENDIDO">Atendidas</option><option value="TODOS">Todas</option>
        </select>
      </label>
      <RemoteStatus loading={loading} error={error || inbox.refreshError} retry={reload} />
      <Feedback error={failure} success={success} />
      {data?.length === 0 && <p>No hay consultas recibidas.</p>}
      {data?.map((row) => (
        <article className="contact-admin-message" key={row.id}>
          <div className="card-header">
            <h3>{row.asunto}</h3>
            <span className="badge">{row.estado}</span>
          </div>
          <small>
            {row.nickname} · {row.correo} · {dateTime(row.creadoEn)} · {row.id}
          </small>
          <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{row.mensaje}</p>
          {row.respuesta ? <>
            <strong>Respuesta de CiviGo</strong><p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{row.respuesta}</p>
            {row.avisoCorreo === "PENDIENTE" && <button type="button" className="btn btn-secondary" disabled={!!busy} onClick={() => void save(row, "retry")}>Reintentar aviso por correo</button>}
          </> : editor?.id === row.id ? <form onSubmit={e => { e.preventDefault(); void save(row, "reply"); }}>
            <label className="field">Respuesta para {row.nickname}
              <textarea autoFocus required minLength={3} maxLength={3000} rows={4} value={editor.reply} disabled={!!busy}
                onChange={e => setEditor({ id: row.id, reply: e.target.value })} />
            </label>
            <div className="flex flex-wrap gap-2 mt-3">
              <button className="btn btn-primary" disabled={!!busy || editor.reply.trim().length < 3}>Publicar respuesta y avisar por correo</button>
              <button type="button" className="btn btn-secondary" disabled={!!busy} onClick={() => setEditor(null)}>Cancelar</button>
            </div>
          </form> : <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => setEditor({ id: row.id, reply: "" })}>Responder</button>
            {row.estado === "PENDIENTE" && <button type="button" className="btn btn-secondary" disabled={!!busy} onClick={() => void save(row, "close")}>Marcar atendido</button>}
          </div>}
        </article>
      ))}
      {data && <Pagination page={inbox.page} pages={inbox.pages} total={inbox.total}
        disabled={!!busy} onPage={page => { setEditor(null); inbox.setPage(page); }} />}
    </section>
  );
}
