import { isMaster, signToken } from './license.js';
import { leerRegistro, guardarRegistro } from './licencia.js';

export default {
  name: 'revocar',
  aliases: ['suspender'],
  category: 'admin',
  description: 'Suspende el bot de un cliente',
  async execute({ sock, msg, args }) {
    const jid = msg.key.remoteJid;
    if (!isMaster()) {
      return sock.sendMessage(jid, { text: '⚠️ Este bot no tiene la llave maestra (no puede firmar revocaciones).' }, { quoted: msg });
    }

    const num = (args[0] || '').replace(/\D/g, '');
    if (num.length < 8) {
      return sock.sendMessage(jid, { text: '⚠️ Uso: *.revocar <número>*' }, { quoted: msg });
    }

    const token = signToken({ t: 'rev', n: num, ts: Date.now() });
    await sock.sendMessage(`${num}@s.whatsapp.net`, { text: token });

    const registro = leerRegistro();
    registro[num] = { ...(registro[num] || {}), estado: 'revocado', ultimaAccion: new Date().toISOString() };
    guardarRegistro(registro);

    await sock.sendMessage(jid, {
      text: `╭─────────────────────────╮\n│  ⛔ *LICENCIA REVOCADA*  │\n╰─────────────────────────╯\n\n▸ Cliente: *${num}*`,
    }, { quoted: msg });
  },
};
