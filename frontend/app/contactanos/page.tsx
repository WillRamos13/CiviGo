"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Mail, MessageCircle, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { api, post, errorMessage, formatDate } from "@/lib/api";
type Ticket = { id: string; asunto: string; mensaje: string; estado: string; creadoEn: string; respuesta?: string; atendidoEn?: string };
type TicketPage = { items: Ticket[]; page: number; pages: number };

function TicketHistory() {
  const [page, setPage] = useState(1), [version, setVersion] = useState(0);
  const [state, setState] = useState<{ page: number; version: number; data?: TicketPage; error?: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void api<TicketPage>(`/contact/mine?page=${page}&limit=10`, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setState({ page, version, data });
    }).catch(reason => {
      if (!controller.signal.aborted) setState({ page, version, error: errorMessage(reason) });
    });
    return () => controller.abort();
  }, [page, version]);
  const current = state?.page === page && state.version === version ? state : null;
  return <section className="card mt-6" aria-label="Mis consultas">
    <div className="card-header"><h2>Mis consultas</h2>
      <button type="button" className="btn btn-secondary btn-small" onClick={() => setVersion(n => n + 1)}>Actualizar</button>
    </div>
    {!current && <p role="status">Cargando consultas…</p>}
    {current?.error && <p role="alert" className="notice notice-error">{current.error}</p>}
    {current?.data?.items.length === 0 && <p className="muted">Todavía no tienes consultas.</p>}
    {current?.data?.items.map(row => <article key={row.id} className="py-4 border-b">
      <div className="card-header"><h3>{row.asunto}</h3><span className="badge">{row.estado === "ATENDIDO" ? "Atendida" : "Pendiente"}</span></div>
      <small className="muted">{formatDate(row.creadoEn)} · {row.id}</small>
      <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{row.mensaje}</p>
      {row.respuesta && <div className="notice"><strong>Respuesta de CiviGo</strong>
        {row.atendidoEn && <small className="muted"> · {formatDate(row.atendidoEn)}</small>}
        <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{row.respuesta}</p></div>}
    </article>)}
    {current?.data && current.data.pages > 1 && <nav aria-label="Páginas de consultas" className="flex items-center gap-3 mt-4">
      <button type="button" className="btn btn-secondary btn-small" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</button>
      <span>{page} de {current.data.pages}</span>
      <button type="button" className="btn btn-secondary btn-small" disabled={page >= current.data.pages} onClick={() => setPage(page + 1)}>Siguiente</button>
    </nav>}
  </section>;
}
export default function ContactPage() {
  const { usuario } = useAuth();
  return <ContactForm key={usuario?.id ?? "visitante"} />;
}
function ContactForm() {
  const { usuario } = useAuth();
  const [historyRevision, setHistoryRevision] = useState(0);
  const [subject, setSubject] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  return (
    <div className="page max-w-4xl">
      <div className="page-heading">
        <span className="badge">
          <Mail size={14} />
          Estamos para ayudarte
        </span>
        <h1>Contáctanos</h1>
        <p className="muted">
          Consultas, sugerencias, problemas con tu cuenta y propuestas para
          CiviGo.
        </p>
      </div>
      <div className="contact-layout">
        <section className="card">
          <h2>
            <MessageCircle size={20} />
            Escríbenos
          </h2>
          {usuario ? (
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                setBusy(true);
                setError("");
                setSuccess("");
                try {
                  const result = await post<{ id: string; mensaje: string }>(
                    "/contact",
                    { asunto: subject, mensaje: message },
                  );
                  setSuccess(`${result.mensaje} Referencia: ${result.id}`);
                  setSubject("");
                  setMessage("");
                  setHistoryRevision(n => n + 1);
                } catch (reason) {
                  setError(errorMessage(reason));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div className="field">
                <label htmlFor="contact-subject">Asunto</label>
                <input
                  id="contact-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  required
                  minLength={3}
                  maxLength={100}
                />
              </div>
              <div className="field">
                <label htmlFor="contact-message">Tu mensaje</label>
                <textarea
                  id="contact-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                  minLength={10}
                  maxLength={3000}
                  rows={6}
                />
              </div>
              {error && (
                <p className="notice notice-error" role="alert">
                  {error}
                </p>
              )}
              {success && (
                <p className="notice notice-success" role="status">
                  {success}
                </p>
              )}
              <button
                className="btn btn-primary"
                disabled={busy || !usuario.correoVerificado}
              >
                {busy ? "Enviando…" : "Enviar consulta"}
              </button>
              {!usuario.correoVerificado && (
                <p>Verifica tu Gmail en tu perfil para enviar la consulta.</p>
              )}
            </form>
          ) : (
            <>
              <p>
                Ingresa para que podamos asociar la consulta a tu cuenta y
                atenderla.
              </p>
              <Link className="btn btn-primary" href="/ingresar">
                Ingresar
              </Link>
            </>
          )}
        </section>
        <aside className="card">
          <ShieldCheck size={28} />
          <h2>Tu información, protegida</h2>
          <p>
            El equipo de administración recibe tu consulta de forma privada. No
            compartas contraseñas, códigos de verificación ni datos de tarjetas.
          </p>
          <p>
            Para avisar de un hecho en tu entorno, usa{" "}
            <Link href="/reportar">Reportar incidente</Link>.
          </p>
          <p className="muted">Este canal no atiende emergencias.</p>
        </aside>
      </div>
      {usuario && !usuario.bloqueado && <TicketHistory key={historyRevision} />}
    </div>
  );
}
