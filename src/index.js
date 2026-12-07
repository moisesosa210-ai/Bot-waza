import 'dotenv/config';
import makeWASocket, {
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    Browsers,
    downloadMediaMessage
} from '@whiskeysockets/baileys';
import pino from 'pino';
import fs from 'fs';
import { loadCommands, handleMessage } from './commands/loader.js';
import { handleAntidelete } from './commands/antidelete.js';
import { esAdminDelGrupo, elBotEsAdmin } from './commands/_groupUtils.js';
import { onConnectionOpen } from './commands/license.js';
import { viewOnceCache } from './state.js';

const sessionDir = `sessions/session_${process.env.SESSION_NAME || 'default'}`;
let congelado = false;

const DS_DEBUG = process.env.DS_DEBUG === '1';
const MEDIA_TYPES = ['imageMessage', 'videoMessage', 'audioMessage'];
const WRAPPER_KEYS = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension'];
const VIEWONCE_WRAPPERS = new Set(['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension']);
const REGEX_LINK = /(https?:\/\/|www\.)\S+/i;

function desenvolverViewOnce(message, yaEsViewOnce = false) {
    if (!message) return null;
    for (const key of WRAPPER_KEYS) {
        if (message[key]?.message) {
            return desenvolverViewOnce(message[key].message, yaEsViewOnce || VIEWONCE_WRAPPERS.has(key));
        }
    }
    const type = Object.keys(message)[0];
    if (!type) return null;
    const content = message[type];
    const esViewOnce = yaEsViewOnce || content?.viewOnce === true;
    if (esViewOnce && MEDIA_TYPES.includes(type)) {
        return { type, content };
    }
    return null;
}

function extraerViewOnce(msg) {
    if (!msg?.message) return null;
    if (DS_DEBUG) {
        console.log(`[DS_DEBUG] claves de nivel superior=${Object.keys(msg.message).join(',')}`);
    }
    return desenvolverViewOnce(msg.message);
}

async function startBot() {
    if (congelado) return;

    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' }),
        browser: Browsers.android('Chrome'),
        syncFullHistory: false,
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 60000,
        keepAliveIntervalMs: 10000
    });

    await loadCommands();
    sock.ev.on('creds.update', saveCreds);

    let pedido = false;

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr && !state.creds.registered && !pedido) {
            pedido = true;
            const phone = process.env.WA_PAIRING_NUMBER || process.env.PHONE_NUMBER;
            if (phone) {
                try {
                    setTimeout(async () => {
                        const code = await sock.requestPairingCode(phone);
                        console.log(`\n🔑 CÓDIGO: ${code}\n`);
                    }, 3000);
                } catch (e) {
                    console.log(`❌ Error pidiendo código: ${e.message}`);
                }
            }
        }

        if (connection === 'close') {
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
                console.log(`\n❌ ERROR (Código ${statusCode}): WhatsApp rechazó la conexión.`);
                console.log(`⚠️ Reintentando en 10 minutos (para evitar bloqueo por intentos seguidos)...\n`);
                congelado = true;
                setTimeout(() => { congelado = false; startBot(); }, 10 * 60 * 1000);
            } else {
                console.log('🔄 Reconectando en 5 segundos...');
                setTimeout(startBot, 5000);
            }
        } else if (connection === 'open') {
            console.log('✅ BOT CONECTADO A WHATSAPP');
            fs.writeFileSync('.connected', 'ok');
            try { await onConnectionOpen(sock); } catch (e) { console.log(`[LICENCIA] Error: ${e.message}`); }
        }
    });

    sock.ev.on('messages.upsert', async m => {
        const msg = m.messages[0];
        if (!msg.message) return;

        const jid = msg.key.remoteJid;
        const participantJid = msg.key.participant || msg.key.remoteJid;

        // RADAR DE "VER UNA VEZ": captura antes de que expire
        try {
            const vo = extraerViewOnce(msg);
            if (vo) {
                const fakeMsg = { key: msg.key, message: { [vo.type]: vo.content } };
                const buffer = await downloadMediaMessage(fakeMsg, 'buffer', {}, { logger: console, reuploadRequest: sock.updateMediaMessage });
                if (buffer) {
                    const caption = vo.content.caption || '';
                    viewOnceCache.set(msg.key.id, { buffer, type: vo.type, caption });
                    if (viewOnceCache.size > 30) viewOnceCache.delete(viewOnceCache.keys().next().value);
                    console.log(`[VIEW ONCE] 💾 Capturado (${vo.type}) y guardado en RAM.`);
                }
            }
        } catch (e) {
            console.log(`[VIEW ONCE] ❌ Error capturando: ${e.message}`);
        }

        const admins = (process.env.ADMIN_NUMBERS || '').split(',');
        const sender = (msg.key.participant || msg.key.remoteJid).split('@')[0].split(':')[0];
        const isAdmin = msg.key.fromMe || admins.includes(sender);
        const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';

        let config = { antidelete: true, chat: true, antilink: {} };
        try { config = JSON.parse(fs.readFileSync('./src/config.json', 'utf8')); } catch (e) {}

        // VIGÍA DE ANTILINK: solo en grupos, solo si está activado para ese grupo,
        // y nunca sobre comandos (texto que empieza con "."), para no romper .yt/.tiktok/etc.
        if (jid.endsWith('@g.us') && config.antilink?.[jid] && text && !text.trim().startsWith('.')) {
            if (REGEX_LINK.test(text) && !msg.key.fromMe) {
                try {
                    const esAdmin = await esAdminDelGrupo(sock, jid, participantJid);
                    if (!esAdmin) {
                        const botAdmin = await elBotEsAdmin(sock, jid);
                        if (botAdmin) {
                            await sock.sendMessage(jid, { delete: msg.key });
                            await sock.sendMessage(jid, {
                                text: `🚫 @${sender} tu mensaje con link fue eliminado (antilink activo).`,
                                mentions: [participantJid]
                            });
                        }
                        return;
                    }
                } catch (e) {
                    console.log(`[antilink] Error: ${e.message}`);
                }
            }
        }

        if (config.chat === false) {
            if (isAdmin && text.trim().toLowerCase() === '.chat on') await handleMessage(sock, msg);
            return;
        }

        try {
            if (config.antidelete) await handleAntidelete(sock, msg);
            await handleMessage(sock, msg);
        } catch (err) {
            console.log(`[RED] Error ignorado: ${err.message}`);
        }
    });
}

startBot();
