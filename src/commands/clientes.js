import { isMaster } from './license.js';
import { leerRegistro } from './licencia.js';

export default {
  name: 'clientes',
  aliases: ['listaclientes', 'vips'],
  category: 'admin',
  description: 'Lista los clientes que has autorizado',
  async execute({ sock, msg }) {
    const jid = msg.key.remoteJid;
    if (!isMaster()) {
      return sock.sendMessage(jid, { text: '⚠️ Este bot no tiene la llave maestra.' }, { quoted: msg });
    }

    const registro = leerRegistro();
    const nums = Object.keys(registro);
    if (!nums.length) {
      return sock.sendMessage(jid, { text: '📋 Todavía no has autorizado a ningún cliente.' }, { quoted: msg });
    }

    let texto = '╭─────────────────────────╮\n│   📋 *TUS CLIENTES*       │\n╰─────────────────────────╯\n\n';
    for (const num of nums) {
      const c = registro[num];
      const estadoIcono = c.estado === 'activo' ? '✅' : '⛔';
      const vence = c.vence ? new Date(c.vence).toISOString().slice(0, 10) : 'sin vencimiento';
      texto += `${estadoIcono} *${num}*\n   Estado: ${c.estado}\n   Vence: ${vence}\n\n`;
    }
    texto += `Total: ${nums.length}`;

    await sock.sendMessage(jid, { text: texto.trim() }, { quoted: msg });
  },
};
