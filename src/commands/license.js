// Licencia por WhatsApp: el bot solo funciona si el administrador envía un
// código firmado. No requiere servidor: todo viaja como mensajes de WhatsApp.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { MASTER_NUMBER, PUBLIC_KEY } from '../license.config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const LIC_FILE = path.join(DATA_DIR, 'license.json');
const KEY_FILE = process.env.LICENSE_KEY_FILE || path.join(process.env.HOME || '/root', '.bot-master', 'master_private.pem');

let ownNumber = '';
let ownName = '';
let masterCache = null;

const leer = () => { try { return JSON.parse(fs.readFileSync(LIC_FILE, 'utf8')); } catch { return {}; } };
function guardar(o) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const t = LIC_FILE + '.tmp';
  fs.writeFileSync(t, JSON.stringify(o, null, 2));
  fs.renameSync(t, LIC_FILE);
}
const dia = (ms) => new Date(ms).toISOString().slice(0, 10);

function publicKey() {
  try { return crypto.createPublicKey({ key: Buffer.from(PUBLIC_KEY, 'base64'), format: 'der', type: 'spki' }); }
  catch { return null; }
}

// Es "maestro" (puede firmar licencias) solo si tiene la llave privada que
// corresponde a la llave pública incluida en el código de todos los bots.
export function isMaster() {
  if (masterCache !== null) return masterCache;
  masterCache = false;
  try {
    const priv = crypto.createPrivateKey(fs.readFileSync(KEY_FILE));
    const der = crypto.createPublicKey(priv).export({ type: 'spki', format: 'der' }).toString('base64');
    masterCache = der === PUBLIC_KEY;
  } catch {}
  return masterCache;
}

export function signToken(payload) {
  const priv = crypto.createPrivateKey(fs.readFileSync(KEY_FILE));
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const s = crypto.sign(null, Buffer.from(p), priv).toString('base64url');
  return `LIC1.${p}.${s}`;
}

function verificar(token) {
  if (typeof token !== 'string') return null;
  const partes = token.split('.');
  if (partes.length !== 3 || partes[0] !== 'LIC1') return null;
  const pub = publicKey();
  if (!pub) return null;
  try {
    const ok = crypto.verify(null, Buffer.from(partes[1]), pub, Buffer.from(partes[2], 'base64url'));
    if (!ok) return null;
    return JSON.parse(Buffer.from(partes[1], 'base64url').toString('utf8'));
  } catch { return null; }
}

// Estado del bot DISTRIBUIDO (Termux de un cliente): revisa su propio token guardado.
export function estado() {
  if (isMaster()) return { ok: true, motivo: 'maestro' };
  const pl = verificar(leer().token);
  if (!pl || pl.n !== ownNumber) return { ok: false, motivo: 'sin_licencia' };
  if (pl.t === 'rev') return { ok: false, motivo: 'revocada' };
  if (pl.t !== 'act') return { ok: false, motivo: 'sin_licencia' };
  if (pl.exp && Date.now() > pl.exp) return { ok: false, motivo: 'vencida' };
  return { ok: true, motivo: 'activa', exp: pl.exp || 0 };
}
export const isLicensed = () => estado().ok;

function textoEstado(e, idMostrado) {
  if (e.motivo === 'vencida') {
    return `┌───────────────────────┐\n│   ⏰ *LICENCIA VENCIDA*   │\n└───────────────────────┘\n\n👉 Tu ID: \`${idMostrado}\`\nContacta al administrador para renovar.`;
  }
  if (e.motivo === 'revocada') {
    return `┌───────────────────────┐\n│  🚫 *ACCESO SUSPENDIDO*  │\n└───────────────────────┘\n\nContacta al administrador.`;
  }
  return `╭───────────────────────╮\n│  🔒 *BOT NO AUTORIZADO*  │\n╰───────────────────────╯\n\n👉 Tu ID: \`${idMostrado}\`\n\n⏳ Espera a que el administrador te active.\nCuando esté listo, te llegará un mensaje de confirmación aquí mismo. ✅`;
}
export { textoEstado };

// Al conectar: si no está autorizado, avisa al dueño del número y al administrador.
export async function onConnectionOpen(sock) {
  ownNumber = String(sock.user?.id || '').split(':')[0].split('@')[0];
  ownName = sock.user?.name || '';
  const e = estado();
  if (e.ok) return;

  const lic = leer();
  const ahora = Date.now();
  if (lic.lastRequest && ahora - lic.lastRequest < 12 * 3600 * 1000) return; // no repetir antes de 12h
  lic.lastRequest = ahora;
  guardar(lic);

  await sock.sendMessage(`${ownNumber}@s.whatsapp.net`, { text: textoEstado(e, ownNumber) });

  if (MASTER_NUMBER) {
    guardarPendiente({ numero: ownNumber, directo: false, ts: Date.now() });
    const motivo = { vencida: '⏰ Licencia vencida', revocada: '🚫 Acceso suspendido' }[e.motivo] || '🆕 Nuevo cliente';
    await sock.sendMessage(`${MASTER_NUMBER}@s.whatsapp.net`, {
      text: `╭─────────────────────────╮\n│  📩 *SOLICITUD DE ACCESO*  │\n╰─────────────────────────╯\n\n▸ ID / número: *${ownNumber}*\n▸ Nombre: ${ownName || '—'}\n▸ Motivo: ${motivo}\n\n👉 *Responde con los días* (ej. \`60\`) o escribe \`si\` para 30 días.\n\n▸ O usa el comando directo:\n\`.licencia ${ownNumber} 60\``,
    });
  }
}

// Pedido pendiente de aprobación: permite que el admin responda solo con un
// número de días (o "si"/"ok" para el default de 30), sin escribir el comando completo.
const PEND_FILE = path.join(DATA_DIR, 'pendiente.json');
function leerPendiente() { try { return JSON.parse(fs.readFileSync(PEND_FILE, 'utf8')); } catch { return null; } }
function guardarPendiente(p) { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(PEND_FILE, JSON.stringify(p)); }
function borrarPendiente() { try { fs.unlinkSync(PEND_FILE); } catch {} }

export async function handleAdminReply(sock, msg, text) {
  if (!isMaster() || !msg.key.fromMe) return false;
  const pend = leerPendiente();
  if (!pend || Date.now() - pend.ts > 24 * 3600 * 1000) return false; // vence a las 24h

  const t = text.trim().toLowerCase();
  let dias = null;
  if (/^\d{1,4}$/.test(t)) dias = parseInt(t, 10);
  else if (['si', 'sí', 'ok', 'dale', 'yes'].includes(t)) dias = 30; // default acordado

  if (dias === null) return false; // no es una respuesta de aprobación, se ignora

  const exp = dias === 0 ? 0 : Date.now() + dias * 86400000;

  // Si el pendiente es de un cliente DISTRIBUIDO (tiene su propio código Termux), le mandamos
  // el token firmado. Si es alguien que te escribió directo a VOS, solo se activa en el registro.
  if (!pend.directo) {
    const token = signToken({ t: 'act', n: pend.numero, exp, ts: Date.now() });
    await sock.sendMessage(`${pend.numero}@s.whatsapp.net`, { text: token });
  } else {
    await sock.sendMessage(`${pend.numero}@s.whatsapp.net`, {
      text: `╭─────────────────────────╮\n│ 🎉 *¡ACTIVACIÓN EXITOSA!* │\n╰─────────────────────────╯\n\nYa estás autorizado ✅\n▸ Vence: *${exp ? dia(exp) : 'sin vencimiento'}*\n\n👉 Escribe *.menu* para empezar.`,
    });
  }

  const registro = leerRegistroExterno();
  registro[pend.numero] = { estado: 'activo', vence: exp || null, diasOtorgados: dias, ultimaAccion: new Date().toISOString() };
  guardarRegistroExterno(registro);
  borrarPendiente();

  const vence = exp ? dia(exp) : 'sin vencimiento';
  await sock.sendMessage(msg.key.remoteJid, {
    text: `✅ Aprobado *${pend.numero}* por *${dias} días* (vence: ${vence}).`,
  }, { quoted: msg });
  return true;
}

let leerRegistroExterno = () => ({});
let guardarRegistroExterno = () => {};
export function conectarRegistro(leer, guardar) { leerRegistroExterno = leer; guardarRegistroExterno = guardar; }

export function pendienteDe(numero) {
  const p = leerPendiente();
  if (p && p.numero === numero) return p;
  return null;
}

// Avisa si alguien intenta usar un comando sin estar autorizado (con límite para no spamear).
const ultimoAviso = new Map();
export async function avisoNoAutorizado(sock, msg, idMostrado, motivo = { motivo: 'sin_licencia' }) {
  const jid = msg.key.remoteJid;
  const ahora = Date.now();
  if (ahora - (ultimoAviso.get(jid) || 0) < 15000) return;
  ultimoAviso.set(jid, ahora);
  await sock.sendMessage(jid, { text: textoEstado(motivo, idMostrado) }, { quoted: msg });
}

// Cuando alguien escribe DIRECTO al bot maestro (no es un bot distribuido): registra el
// pedido y avisa al admin, igual que onConnectionOpen pero para este otro caso.
export async function registrarPendienteDirecto(sock, numero, nombre) {
  const registro = leerRegistroExterno();
  const yaExiste = registro[numero];
  if (yaExiste && ultimoAviso.get(`solicitud:${numero}`) && Date.now() - ultimoAviso.get(`solicitud:${numero}`) < 12 * 3600 * 1000) return;
  ultimoAviso.set(`solicitud:${numero}`, Date.now());

  if (!yaExiste) {
    registro[numero] = { estado: 'pendiente', vence: null, ultimaAccion: new Date().toISOString() };
    guardarRegistroExterno(registro);
  }
  guardarPendiente({ numero, directo: true, ts: Date.now() });

  if (MASTER_NUMBER) {
    await sock.sendMessage(`${MASTER_NUMBER}@s.whatsapp.net`, {
      text: `╭─────────────────────────╮\n│  📩 *SOLICITUD DE ACCESO*  │\n╰─────────────────────────╯\n\n▸ Número: *${numero}*\n▸ Nombre: ${nombre || '—'}\n▸ Te escribió directo al bot\n\n👉 *Responde con los días* (ej. \`60\`) o escribe \`si\` para 30 días.\n\n▸ O usa el comando directo:\n\`.licencia ${numero} 60\``,
    });
  }
}

// Recibe el código firmado que manda el administrador (activación o revocación) — solo aplica
// a bots DISTRIBUIDOS (Termux de un cliente), nunca al bot maestro.
export async function handleLicenseToken(sock, msg, text) {
  const m = text.match(/LIC1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
  if (!m) return false;
  if (msg.key.fromMe) return true; // es el propio admin enviando, no procesar como cliente
  if (isMaster()) return true; // el bot maestro nunca procesa tokens para sí mismo

  const pl = verificar(m[0]);
  if (!pl) return true;

  ownNumber = ownNumber || String(sock.user?.id || '').split(':')[0].split('@')[0];
  if (pl.n !== ownNumber) return true; // firma válida pero para otro número, se ignora

  const lic = leer();
  const previo = verificar(lic.token);
  if (previo && pl.ts <= previo.ts) return true; // código viejo, evita reutilizar uno anterior

  lic.token = m[0];
  guardar(lic);

  const propio = `${ownNumber}@s.whatsapp.net`;
  const master = MASTER_NUMBER ? `${MASTER_NUMBER}@s.whatsapp.net` : null;
  try {
    if (pl.t === 'act') {
      const vence = pl.exp ? dia(pl.exp) : 'Sin vencimiento';
      await sock.sendMessage(propio, {
        text: `╭─────────────────────────╮\n│ 🎉 *¡ACTIVACIÓN EXITOSA!* │\n╰─────────────────────────╯\n\nYa estás autorizado ✅\n▸ Vence: *${vence}*\n\n👉 Escribe *.menu* para empezar.`,
      });
      if (master) await sock.sendMessage(master, { text: `✅ *${ownNumber}* activó su licencia (vence: ${vence}).` });
    } else if (pl.t === 'rev') {
      await sock.sendMessage(propio, { text: `╭─────────────────────────╮\n│  🚫 *ACCESO SUSPENDIDO*  │\n╰─────────────────────────╯\n\nTu licencia fue cancelada por el administrador.` });
      if (master) await sock.sendMessage(master, { text: `⛔ *${ownNumber}* quedó suspendido.` });
    }
  } catch {}
  return true;
}
