import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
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

  if (!text.startsWith('.')) return;
  
  const args = text.slice(1).trim().split(/\s+/);
  const cmdName = args.shift().toLowerCase();
  const cmd = commands.get(cmdName);
  
  if (!cmd) return;

  // 🛑 ÚNICA REGLA: Si el comando es de admin y no lo eres, bloquearlo.
  if (cmd.category === 'admin' && !isAdmin) {
      return sock.sendMessage(msg.key.remoteJid, { text: '⛔ *ACCESO DENEGADO*\nNo tienes permisos de administrador para usar este comando.' }, { quoted: msg });
  }

  // 🟢 Si es un comando normal, se ejecuta sin pedir autorización.
  try { await cmd.execute({ sock, msg, args, commands, sender, isAdmin }); } 
  catch (err) { console.error(`[LOADER] Error en ${cmdName}:`, err); }
}
