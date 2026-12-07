import { downloadMediaMessage } from '@whiskeysockets/baileys';
import fs from 'fs';
import { messageCache, viewOnceCache } from '../state.js';

export async function handleAntidelete(sock, msg) {
  try {
    if (!msg.message) return;

    if (msg.message.protocolMessage && msg.message.protocolMessage.type === 0) {
      let config = { antidelete: true, antideleteModo: 'publico' };
      try { config = JSON.parse(fs.readFileSync('./src/config.json', 'utf8')); } catch (e) {}
      if (config.antidelete === false) return;

      const modoPrivado = config.antideleteModo === 'privado';
      const ownNumber = String(sock.user?.id || '').split(':')[0].split('@')[0];
      // Público: aviso en el mismo chat donde se borró. Privado: solo a ti, por tu propio chat.
      const destino = modoPrivado ? `${ownNumber}@s.whatsapp.net` : msg.key.remoteJid;

      const deletedId = msg.message.protocolMessage.key.id;
      let original = messageCache.get(deletedId);
      let isViewOnce = false;
      let caption = '';

      if (!original && viewOnceCache.has(deletedId)) {
        const voData = viewOnceCache.get(deletedId);
        original = {
          message: { [voData.type]: {} },
          mediaBuffer: voData.buffer,
          pushName: msg.key.fromMe ? 'Tú mismo (Admin)' : 'Alguien',
          key: msg.key
        };
        caption = voData.caption || '';
        isViewOnce = true;
      }

      if (original) {
        const sender = original.key.participant || original.key.remoteJid;
        const pushName = original.pushName || (msg.key.fromMe ? 'Tú mismo (Admin)' : 'Alguien');

        // En modo privado agregamos de qué chat vino y el número de quien borró, en texto plano
        // (mencionar/"@" a alguien solo funciona dentro del chat original, no tiene sentido en tu DM).
        const senderNum = String(sender || '').split('@')[0];
        const origenTexto = modoPrivado ? `\n💬 Chat: ${msg.key.remoteJid.split('@')[0]}` : '';
        const quienTexto = modoPrivado ? `${pushName} (${senderNum})` : pushName;

        const header = `🚨 *MENSAJE BORRADO ${isViewOnce ? '(VER UNA VEZ)' : ''}*\n👤 De: *${quienTexto}*${origenTexto}\n\n`;

        await sock.sendMessage(destino, { text: header, mentions: modoPrivado ? [] : [sender] });

        const type2 = Object.keys(original.message)[0];

        if (original.mediaBuffer) {
          const footer = caption ? `\n📝 *Texto:* ${caption}` : '';
          if (type2 === 'imageMessage') await sock.sendMessage(destino, { image: original.mediaBuffer, caption: footer || undefined });
          else if (type2 === 'videoMessage') await sock.sendMessage(destino, { video: original.mediaBuffer, caption: footer || undefined });
          else if (type2 === 'audioMessage') await sock.sendMessage(destino, { audio: original.mediaBuffer, mimetype: 'audio/mp4', ptt: true });
          else if (type2 === 'stickerMessage') await sock.sendMessage(destino, { sticker: original.mediaBuffer });
        } else {
          const text = original.message.conversation || original.message.extendedTextMessage?.text || '';
          if (text) await sock.sendMessage(destino, { text: `📝 *Texto:*\n${text}` });
        }
      }
      return;
    }

    const cacheItem = { ...msg, mediaBuffer: null };
    const type = Object.keys(msg.message).find(k => !['messageContextInfo', 'senderKeyDistributionMessage'].includes(k));
    const mediaTypes = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage'];

    if (mediaTypes.includes(type)) {
      try {
        const buffer = await downloadMediaMessage(msg, 'buffer', {}, { logger: console });
        cacheItem.mediaBuffer = buffer;
      } catch (e) {}
    }

    messageCache.set(msg.key.id, cacheItem);
    if (messageCache.size > 30) messageCache.delete(messageCache.keys().next().value);

  } catch (e) {}
}
