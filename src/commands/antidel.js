import fs from 'fs';
export default {
  name: 'antidelete',
  aliases: ['antidel', 'anti'],
  category: 'admin',
  async execute({ sock, msg, args, isAdmin }) {
    if (!isAdmin) return;
    const jid = msg.key.remoteJid;
    const action = args[0]?.toLowerCase();

    let config = { antidelete: true, chat: true, antideleteModo: 'publico' };
    try { config = JSON.parse(fs.readFileSync('./src/config.json', 'utf8')); } catch(e) {}

    if (action === 'on' || action === 'off') {
      config.antidelete = (action === 'on');
      fs.writeFileSync('./src/config.json', JSON.stringify(config));
      return sock.sendMessage(jid, { text: `✅ Antidelete: *${action === 'on' ? 'ENCENDIDO 🟢' : 'APAGADO 🔴'}*` }, { quoted: msg });
    }

    if (action === 'privado' || action === 'publico') {
      config.antideleteModo = action;
      fs.writeFileSync('./src/config.json', JSON.stringify(config));
      const detalle = action === 'privado'
        ? 'Los avisos te llegarán *solo a ti*, por tu propio chat.'
        : 'Los avisos se mostrarán *en el mismo chat* donde se borró.';
      return sock.sendMessage(jid, { text: `✅ Modo antidelete: *${action.toUpperCase()}*\n${detalle}` }, { quoted: msg });
    }

    return sock.sendMessage(jid, {
      text: '⚠️ Uso:\n*.antidelete on* / *off* — prender o apagar\n*.antidelete privado* / *publico* — dónde se avisa'
    }, { quoted: msg });
  }
};
