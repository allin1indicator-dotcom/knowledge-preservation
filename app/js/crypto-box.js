// Passphrase encryption for exported archives: PBKDF2-SHA256 (310k) + AES-256-GCM.
// Format: "KPA1" | salt(16) | iv(12) | ciphertext+tag
const MAGIC = new TextEncoder().encode('KPA1');
const ITER = 310000;

async function key(pass, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptBytes(bytes, pass) {
  if (!pass || pass.length < 8) throw new Error('passphrase di almeno 8 caratteri');
  const salt = crypto.getRandomValues(new Uint8Array(16)); const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt), bytes));
  const out = new Uint8Array(4 + 16 + 12 + ct.length);
  out.set(MAGIC, 0); out.set(salt, 4); out.set(iv, 20); out.set(ct, 32);
  return out;
}

export const isEncrypted = (b) => b.length > 32 && MAGIC.every((x, i) => b[i] === x);

export async function decryptBytes(bytes, pass) {
  if (!isEncrypted(bytes)) throw new Error('file non cifrato');
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(20, 32) }, await key(pass, bytes.slice(4, 20)), bytes.slice(32)));
  } catch { throw new Error('passphrase errata o file danneggiato'); }
}
