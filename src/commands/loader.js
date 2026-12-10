import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleAdminReply, handleLicenseToken, estado as estadoLicencia, avisoNoAutorizado, isMaster, registrarPendienteDirecto } from './license.js';
import { clienteActivo } from './licencia.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const commands = new Map();

export async function loadCommands() {
  const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && f !== 'loader.js' && f !== 'menugrupo.js');
  for (const file of files) {
    try {
      const mod = await import(`./${file}`);
      const cmd = mod.default;
      if (cmd && cmd.name) {
        commands.set(cmd.name, cmd);
        if (cmd.aliases) for (const alias of cmd.aliases) commands.set(alias, cmd);
      }
    } catch (err) { console.error(`[LOADER] Error en ${file}:`, err.message); }
  }
}

export async function handleMessage(sock, msg) {
  const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
  const sender = (msg.key.participant || msg.key.remoteJid).split('@')[0].split(':')[0];
  const admins = (process.env.ADMIN_NUMBERS || '').split(',');
  const isAdmin = msg.key.fromMe || admins.includes(sender);

  // 🔐 Intercepta el código de licencia firmado que manda el administrador (no empieza con ".")
  if (await handleLicenseToken(sock, msg, text)) return;

  // 🔐 Intercepta la respuesta rápida del admin (solo un número, o "si") a un pedido pendiente
  if (await handleAdminReply(sock, msg, text)) return;

  if (!text.startsWith('.')) return;

  const args = text.slice(1).trim().split(/\s+/);
  const cmdName = args.shift().toLowerCase();
  const cmd = commands.get(cmdName);

  if (!cmd) return;

  // 🛑 Si el comando es de admin y no lo eres, bloquearlo.
  if (cmd.category === 'admin' && !isAdmin) {
      return sock.sendMessage(msg.key.remoteJid, { text: '⛔ *ACCESO DENEGADO*\nNo tienes permisos de administrador para usar este comando.' }, { quoted: msg });
  }

  // 🔒 GATE DE LICENCIA
  if (!isAdmin) {
    if (isMaster()) {
      // Este es TU bot principal: cada número que te escribe necesita que lo apruebes.
      if (!clienteActivo(sender)) {
        await registrarPendienteDirecto(sock, sender, msg.pushName);
        await avisoNoAutorizado(sock, msg, sender, { motivo: 'sin_licencia' });
        return;
      }
    } else {
      // Bot distribuido (Termux de un cliente): revisa su propio token firmado.
      const e = estadoLicencia();
      if (!e.ok) {
        await avisoNoAutorizado(sock, msg, sender, e);
        return;
      }
    }
  }

  // 🟢 Si es un comando normal y tienes acceso, se ejecuta.
  try { await cmd.execute({ sock, msg, args, commands, sender, isAdmin }); }
  catch (err) { console.error(`[LOADER] Error en ${cmdName}:`, err); }
}
