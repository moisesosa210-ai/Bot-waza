import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isMaster, signToken, conectarRegistro } from './license.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REGISTRO = path.join(__dirname, '..', '..', 'data', 'clientes.json');

function leerRegistro() { try { return JSON.parse(fs.readFileSync(REGISTRO, 'utf8')); } catch { return {}; } }
function guardarRegistro(o) {
  fs.mkdirSync(path.dirname(REGISTRO), { recursive: true });
  fs.writeFileSync(REGISTRO, JSON.stringify(o, null, 2));
}
export { leerRegistro, guardarRegistro };
conectarRegistro(leerRegistro, guardarRegistro);

export default {
  name: 'licencia',
  aliases: ['lic', 'autorizar'],
  category: 'admin',
  description: 'Activa la licencia del bot de un cliente',
  async execute({ sock, msg, args }) {
    const jid = msg.key.remoteJid;
    if (!isMaster()) {
      return sock.sendMessage(jid, { text: '⚠️ Este bot no tiene la llave maestra (no puede firmar licencias).' }, { quoted: msg });
    }

    const num = (args[0] || '').replace(/\D/g, '');
    const dias = args[1] === undefined ? 30 : parseInt(args[1], 10);
    if (num.length < 8 || isNaN(dias) || dias < 0) {
      return sock.sendMessage(jid, { text: '⚠️ Uso: *.licencia <número> [días]*\nEjemplo: .licencia 50588888888 30\n_(0 = sin vencimiento, por defecto 30)_' }, { quoted: msg });
    }

    const exp = dias === 0 ? 0 : Date.now() + dias * 86400000;
    const token = signToken({ t: 'act', n: num, exp, ts: Date.now() });
    await sock.sendMessage(`${num}@s.whatsapp.net`, { text: token });

    const vence = exp ? new Date(exp).toISOString().slice(0, 10) : 'sin vencimiento';

    const registro = leerRegistro();
    registro[num] = { estado: 'activo', vence: exp || null, diasOtorgados: dias, ultimaAccion: new Date().toISOString() };
    guardarRegistro(registro);

    await sock.sendMessage(jid, {
      text: `╭─────────────────────────╮\n│  ✅ *LICENCIA ENVIADA*   │\n╰─────────────────────────╯\n\n▸ Cliente: *${num}*\n▸ Vence: *${vence}*`,
    }, { quoted: msg });
  },
};
