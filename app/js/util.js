// Small runtime-neutral helpers (browser and Node >= 20).
export const uid = (prefix = '') => `${prefix}${Date.now().toString(36)}${crypto.getRandomValues(new Uint32Array(2)).reduce((s, n) => s + n.toString(36), '')}`;
export const nowIso = () => new Date().toISOString();

export async function sha256Hex(data) {
  const buf = data instanceof ArrayBuffer ? data : ArrayBuffer.isView(data) ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : await data.arrayBuffer();
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const slug = (s) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Recording file name convention (kit/05): AAAA-MM-GG_cognome-nome_sNN_pNN[_qDOMANDA].ext (_q only when the answer belongs to a question)
export function recordingFileName({ date, personName, sessionNumber, part = 1, ext = 'm4a', questionId = '' }) {
  const parts = String(personName || 'sconosciuto').trim().split(/\s+/);
  const who = parts.length > 1 ? `${parts.slice(-1)[0]} ${parts.slice(0, -1).join(' ')}` : parts[0];
  const pad = (n) => String(n).padStart(2, '0');
  return `${date}_${slug(who)}_s${pad(sessionNumber || 1)}_p${pad(part)}${questionId ? `_q${slug(questionId).slice(0, 24)}` : ''}.${ext}`;
}

export const extFromMime = (mime = '') => (/mp4|m4a|aac/.test(mime) ? 'm4a' : /webm/.test(mime) ? 'webm' : /ogg/.test(mime) ? 'ogg' : /wav/.test(mime) ? 'wav' : /mpeg|mp3/.test(mime) ? 'mp3' : 'bin');
