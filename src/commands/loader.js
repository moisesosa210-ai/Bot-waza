import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { handleAdminReply, handleLicenseToken, estado as estadoLicencia, avisoNoAutorizado, isMaster } from './license.js';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const commands = new Map();
export async function loadCommands() {
  const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && f !== 'loader.js' && f !== 'menugrupo.js');
  for (const file of files) {
    try {
      const mod = await import(`./${file}`);
      if (mod.default && mod.default.name) {
        commands.set(mod.default.name, mod.default);
        if (mod.default.aliases) mod.default.aliases.forEach(a => commands.set(a, mod.default));
      }
    } catch (err) {}
  }
}
export async function handleMessage(sock, msg) {
  const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
  const jids = [msg.key.remoteJid, msg.key.remoteJidAlt, msg.key.participant, msg.key.participantAlt, msg.key.senderPn].filter(Boolean);
  const admins = (process.env.ADMIN_NUMBERS || '').split(',');
  let isAdmin = msg.key.fromMe; 
  for (const jid of jids) { if (admins.includes(jid.split('@')[0].split(':')[0])) { isAdmin = true; break; } }
  
  if (await handleLicenseToken(sock, msg, text)) return;
  if (await handleAdminReply(sock, msg, text)) return;
  if (!text.startsWith('.')) return;
  
  const args = text.slice(1).trim().split(/\s+/);
  const cmdName = args.shift().toLowerCase();
  const cmd = commands.get(cmdName);
  if (!cmd) return;
  
  if (cmd.category === 'admin' && !isAdmin) return sock.sendMessage(msg.key.remoteJid, { text: '⛔ *ACCESO DENEGADO*' }, { quoted: msg });
  if (!isAdmin && !isMaster()) { const e = estadoLicencia(); if (!e.ok) return; }
  
  try { await cmd.execute({ sock, msg, args, commands, isAdmin }); } 
  catch (err) { setTimeout(() => cmd.execute({ sock, msg, args, commands, isAdmin }).catch(()=>{}), 1500); }
}
