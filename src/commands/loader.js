import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { obtenerNumeroReal } from '../utils.js';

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
  const sender = obtenerNumeroReal(msg.key);
  const admins = (process.env.ADMIN_NUMBERS || '').split(',');
  const isAdmin = msg.key.fromMe || admins.includes(sender);

  if (!text.startsWith('.')) return;

  const args = text.slice(1).trim().split(/\s+/);
  const cmdName = args.shift().toLowerCase();
  const cmd = commands.get(cmdName);
  if (!cmd) return;

  // Si es comando de admin y no es admin, lo bloqueamos
  if (cmd.category === 'admin' && !isAdmin) {
      return sock.sendMessage(msg.key.remoteJid, { text: '⛔ *ACCESO DENEGADO*' }, { quoted: msg });
  }

  // Si el bot está apagado para este chat, no responde
  let blocked = [];
  try { blocked = JSON.parse(fs.readFileSync('./data/blocked_chats.json')); } catch(e) {}
  if (blocked.includes(msg.key.remoteJid) && !text.includes('.chat on')) return;

  try { await cmd.execute({ sock, msg, args, commands, isAdmin }); } catch (err) { console.error(err); }
}
