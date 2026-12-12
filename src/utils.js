export function obtenerNumeroReal(msgKey) {
    if (msgKey.senderPn) return msgKey.senderPn.split('@')[0].split(':')[0];
    const posibles = [msgKey.participantAlt, msgKey.remoteJidAlt, msgKey.participant, msgKey.remoteJid];
    for (const jid of posibles) {
        if (jid && jid.includes('@s.whatsapp.net')) return jid.split('@')[0].split(':')[0];
    }
    const fallback = msgKey.participant || msgKey.remoteJid;
    const num = fallback.split('@')[0].split(':')[0];
    if (num.length > 13) return "Oculto";
    return num;
}
