const path = require('node:path');
const DEFAULT_BACKEND = 'https://civigo-production.up.railway.app';
const DEFAULT_ORIGIN = 'https://civigo.online';
const RENDERER_URL = 'civigo://app/index.html';
const FILE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'video/mp4', 'video/webm', 'video/quicktime']);
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const EXPORT_TABLES = Object.freeze(['usuarios', 'reportes', 'incidentes', 'catalogo', 'estadisticas']);
const DISTRICTS = Object.freeze(['Ica', 'La Tinguiña', 'Los Aquijes', 'Ocucaje', 'Pachacútec', 'Parcona', 'Pueblo Nuevo', 'Salas', 'San José de Los Molinos', 'San Juan Bautista', 'Santiago', 'Subtanjalla', 'Tate', 'Yauca del Rosario']);

class DesktopError extends Error {
  constructor(message, status = 400, code = 'DESKTOP_INVALID') { super(message); this.status = status; this.code = code; }
}
function backendUrl(value = DEFAULT_BACKEND, development = false) {
  if (typeof value !== 'string' || value.length > 2048) throw new DesktopError('Configuración del servidor inválida.');
  let url;
  try { url = new URL(value.trim()); } catch { throw new DesktopError('Configuración del servidor inválida.'); }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(development && local && url.protocol === 'http:')) || url.username || url.password || url.search || url.hash || !['', '/'].includes(url.pathname))
    throw new DesktopError('Usa una dirección HTTPS del backend, sin rutas ni credenciales.');
  return url.origin;
}
function requestOrigin(value = DEFAULT_ORIGIN, development = false) { return backendUrl(value, development); }
const numeric = '[1-9][0-9]{0,9}';
const readRoutes = [
  /^\/admin(?:\/(?:incidents|users|catalog|businesses|config|rewards|redemptions|appeals|recoveries|audit|integrations|integration-probes|permissions|statistics|site-statistics|control|exports))?$/,
  new RegExp(`^/admin/incidents/${numeric}/messages$`),
  /^\/catalog$/, /^\/users\/me$/, /^\/notifications$/,
  /^\/announcements\/(?:manage|traffic-moderation)$/, /^\/navigation\/traffic\/incidents$/,
  /^\/admin\/contact$/, /^\/payments\/manage$/,
];
const writeRoutes = [
  ['PATCH', /^\/admin\/contact(?:\/respuesta)?$/],
  ['DELETE', /^\/uploads\/[a-zA-Z0-9_-]{1,100}$/],
  ['POST', new RegExp(`^/admin/incidents/${numeric}/messages/${numeric}/moderate$`)],
  ['PUT', new RegExp(`^/notifications/${numeric}/read$`)],
  ['POST', new RegExp(`^/admin/reports/${numeric}/review$`)],
  ['POST', new RegExp(`^/admin/incidents/${numeric}/flags/${numeric}/review$`)],
  ['POST', /^\/announcements\/(?:manage|traffic-moderation)$/],
  ['PATCH', new RegExp(`^/announcements/manage/${numeric}$`)],
  ['DELETE', new RegExp(`^/announcements/manage/${numeric}$`)],
  ['POST', /^\/admin\/users$/],
  ['POST', new RegExp(`^/admin/(?:incidents/${numeric}/(?:classify|review)|users/${numeric}/adjustments|appeals/${numeric}|recoveries/${numeric}|ranking/settle|lifecycle/run|categories|types|businesses|rewards|redemptions/${numeric})$`)],
  ['PATCH', new RegExp(`^/admin/(?:users/${numeric}|config|categories/${numeric}|types/${numeric}|businesses/${numeric}|rewards/${numeric})$`)],
  ['POST', /^\/history\/import\/(?:preview|commit)$/],
];
function validateRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new DesktopError('Solicitud inválida.');
  const { route, method = 'GET', body, requestId } = input;
  if (typeof route !== 'string' || route.length > 2000 || !route.startsWith('/') || /[#\\\s]/.test(route)) throw new DesktopError('Ruta no permitida.');
  const [pathname, query, extra] = route.split('?');
  if (/[%]/.test(pathname) || pathname.includes('..') || pathname.includes('//') || extra !== undefined) throw new DesktopError('Ruta no permitida.');
  if (query !== undefined) {
    if (method !== 'GET') throw new DesktopError('Consulta no permitida.');
    const params = new URLSearchParams(query), seen = new Set();
    if (pathname === '/admin/statistics' || pathname === '/admin/exports') {
      for (const [key, value] of params) {
        if (seen.has(key) || !['district', 'type', ...(pathname === '/admin/exports' ? ['table', 'limit', 'cursor'] : [])].includes(key)) throw new DesktopError('Filtro de estadísticas o exportación no permitido.');
        seen.add(key);
        if (key === 'district' && !DISTRICTS.includes(value)) throw new DesktopError('Distrito inválido.');
        if (key === 'type' && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || (key === 'type' && value.length > 100)) throw new DesktopError('Tipo de incidente inválido.');
        if (key === 'table' && !EXPORT_TABLES.includes(value)) throw new DesktopError('Tabla de exportación no permitida.');
        if (key === 'limit' && (!/^[1-9]\d{0,2}$/.test(value) || Number(value) > 250)) throw new DesktopError('Límite de exportación inválido.');
        if (key === 'cursor' && (!/^[a-zA-Z0-9_.-]{1,1000}$/.test(value))) throw new DesktopError('Cursor de exportación inválido.');
      }
      if (pathname === '/admin/exports' && !params.has('table')) throw new DesktopError('Selecciona una tabla de exportación.');
    } else if (pathname === '/announcements/manage') {
      if (Array.from(params).length !== 1 || !['CABECERA', 'REPORTAR'].includes(params.get('ubicacion'))) throw new DesktopError('Ubicación no permitida.');
    } else {
    if (!/^\/admin\/(incidents|users|appeals|audit|contact)$/.test(pathname)) throw new DesktopError('Consulta no permitida.');
    if (!params.has('page')) throw new DesktopError('Página requerida.');
    for (const [key, value] of params) {
      if (seen.has(key) || !['page', 'limit', 'q', 'estado'].includes(key)) throw new DesktopError('Filtro no permitido.');
      if (pathname === '/admin/contact' && (key === 'q' || (key === 'estado' && !['PENDIENTE', 'ATENDIDO'].includes(value)))) throw new DesktopError('Filtro de consultas inválido.');
      seen.add(key);
      if (key === 'page' && (!/^[1-9]\d{0,5}$/.test(value))) throw new DesktopError('Página inválida.');
      if (key === 'limit' && (!/^[1-9]\d{0,2}$/.test(value) || Number(value) > 100)) throw new DesktopError('Límite inválido.');
      if (key === 'q' && (value.length > 160 || /[\x00-\x1f\x7f]/.test(value))) throw new DesktopError('Búsqueda inválida.');
      if (key === 'estado' && pathname !== '/admin/contact' && !['REVISION', 'PUBLICADOS', 'SIN_PUBLICAR', 'ACTIVO', 'FALSO', 'RETIRADO', 'RESUELTO', 'VALIDADO', 'PENDIENTE', 'ACEPTADA', 'RECHAZADA'].includes(value)) throw new DesktopError('Estado inválido.');
    }
    }
  }
  if (!(method === 'GET' && readRoutes.some(r => r.test(pathname))) && !writeRoutes.some(([m, r]) => method === m && r.test(pathname))) throw new DesktopError('Operación no permitida.');
  if (method === 'GET' && body !== undefined) throw new DesktopError('Solicitud inválida.');
  if (body !== undefined && (typeof body !== 'string' || Buffer.byteLength(body, 'utf8') > 3 * 1024 * 1024)) throw new DesktopError('La solicitud supera el tamaño permitido.');
  if (body !== undefined) { try { const json = JSON.parse(body); if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error(); } catch { throw new DesktopError('Datos de solicitud inválidos.'); } }
  if (requestId !== undefined && (method !== 'GET' || typeof requestId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(requestId))) throw new DesktopError('Lectura inválida.');
  return { route, method, body, requestId };
}
function validateExport(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !['table', 'filters'].includes(key)) || !EXPORT_TABLES.includes(input.table)) throw new DesktopError('Exportación no permitida.');
  const filters = input.filters ?? {};
  if (!filters || typeof filters !== 'object' || Array.isArray(filters) || Object.keys(filters).some(key => !['district', 'type'].includes(key))) throw new DesktopError('Filtros de exportación inválidos.');
  if (filters.district !== undefined && !DISTRICTS.includes(filters.district)) throw new DesktopError('Distrito inválido.');
  if (filters.type !== undefined && (typeof filters.type !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(filters.type) || filters.type.length > 100)) throw new DesktopError('Tipo de incidente inválido.');
  return { table: input.table, filters: { ...(filters.district ? { district: filters.district } : {}), ...(filters.type ? { type: filters.type } : {}) } };
}
function validateUpload(input) {
  if (!input || typeof input !== 'object' || typeof input.name !== 'string' || input.name.length > 150 || /[\\/\x00-\x1f]/.test(input.name) || !FILE_TYPES.has(input.mimeType) || !['PUBLICO', 'EVIDENCIA', 'IDENTIDAD', 'ANUNCIO'].includes(input.tipo) || typeof input.privado !== 'boolean') throw new DesktopError('Archivo inválido.');
  const bytes = input.bytes;
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1 || bytes.byteLength > MAX_FILE_BYTES) throw new DesktopError('Cada archivo debe pesar como máximo 15 MB.');
  return { ...input, bytes: new Uint8Array(bytes) };
}
function uploadId(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(value)) throw new DesktopError('Archivo inválido.');
  return value;
}
function publicUrl(value) {
  if (typeof value !== 'string' || !/^\/(?:mapa|ranking|incidentes\/[1-9][0-9]{0,9})$/.test(value)) throw new DesktopError('Enlace no permitido.');
  return DEFAULT_ORIGIN + value;
}
function imageReferenceUrl(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\\\x00-\x20\x7f]/.test(value)) throw new DesktopError('Referencia de imagen no permitida.');
  let url;
  try { url = new URL(value); } catch { throw new DesktopError('Referencia de imagen no permitida.'); }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port || !host.includes('.') || !/^[a-z0-9.-]+$/.test(host) || /^\d+(?:\.\d+){3}$/.test(host) || /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|test|invalid|example)$/.test(host) || host.split('.').some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) throw new DesktopError('Referencia de imagen no permitida.');
  url.hostname = host;
  url.hash = '';
  return url.href;
}
function senderAllowed(event, window) {
  return !!window && !window.isDestroyed() && event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame && event.senderFrame.url === RENDERER_URL;
}
function bundlePath(root, value) {
  let url;
  try { url = new URL(value); } catch { throw new DesktopError('Recurso inválido.'); }
  if (url.protocol !== 'civigo:' || url.host !== 'app' || url.search || url.hash) throw new DesktopError('Recurso inválido.');
  let name;
  try { name = decodeURIComponent(url.pathname); } catch { throw new DesktopError('Recurso inválido.'); }
  if (name.includes('\\') || /[\x00-\x1f]/.test(name)) throw new DesktopError('Recurso inválido.');
  const target = path.resolve(root, '.' + (name === '/' ? '/index.html' : name));
  const relative = path.relative(root, target);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new DesktopError('Recurso inválido.');
  return target;
}
module.exports = { DEFAULT_BACKEND, DEFAULT_ORIGIN, RENDERER_URL, FILE_TYPES, MAX_FILE_BYTES, EXPORT_TABLES, DISTRICTS, DesktopError, backendUrl, requestOrigin, validateRequest, validateExport, validateUpload, uploadId, publicUrl, imageReferenceUrl, senderAllowed, bundlePath };
