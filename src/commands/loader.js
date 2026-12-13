import fs from 'fs'; 
import path from 'path'; 
import { fileURLToPath } from 'url';
import { handleAdminReply, handleLicenseToken, estado as estadoLicencia, isMaster } from './license.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const commands = new Map();

export async function loadCommands() {
  const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && f !== 'loader.js');
  for (const file of files) {
    try {
      const mod = await import(`./${file}`);
      if (mod.default && mod.default.name) {
        commands.set(mod.default.name, mod.default);
        if (mod.default.aliases) {
          mod.default.aliases.forEach(a => commands.set(a, mod.default));
        }
      }
    } catch (err) {
      console.error(`[Loader] Error cargando ${file}:`, err.message);
    }
  }
}

export async function handleMessage(sock, msg) {
  if (!msg.message) return;
  const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
  const sender = msg.key.participant || msg.key.remoteJid;
  const senderNum = sender ? sender.split('@')[0].split(':')[0] : '';
  const admins = (process.env.ADMIN_NUMBERS || '').split(',').map(n => n.trim());
  let isAdmin = msg.key.fromMe || admins.includes(senderNum);

  if (await handleLicenseToken(sock, msg, text)) return;
  if (await handleAdminReply(sock, msg, text)) return;
  if (!text.startsWith('.')) return;

  const args = text.slice(1).trim().split(/\s+/);
  const cmdName = args.shift().toLowerCase();
  const cmd = commands.get(cmdName);
  if (!cmd) return;

  if (cmd.category === 'admin' && !isAdmin) {
    return sock.sendMessage(msg.key.remoteJid, { text: '⛔ *ACCESO DENEGADO*' }, { quoted: msg });
  }
  if (!isAdmin && !isMaster()) { 
    const e = estadoLicencia(); 
    if (!e.ok) return;
  }

  try { 
    await cmd.execute({ sock, msg, args, commands, isAdmin }); 
  } catch (err) { 
    console.error(`[Error en comando ${cmdName}]:`, err);
    await sock.sendMessage(msg.key.remoteJid, { text: '❌ Ocurrió un error interno.' }, { quoted: msg });
  }
}
