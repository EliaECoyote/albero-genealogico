// Strumenti condivisi: DOM e crittografia (funziona nel browser e in Node).

export function sel(questo, radice = document) {
  return radice.querySelector(questo);
}

export function crea(tag, attributi = {}, ...figli) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attributi)) {
    if (v == null) continue;
    if (k === 'testo') el.textContent = v;
    else if (k === 'classe') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  for (const f of figli.flat()) {
    if (f == null) continue;
    el.append(f);
  }
  return el;
}

export function creaSvg(tag, attributi = {}, ...figli) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attributi)) {
    if (v == null) continue;
    if (k === 'classe') el.setAttribute('class', v);
    else el.setAttribute(k, v);
  }
  for (const f of figli.flat()) {
    if (f == null) continue;
    el.append(f);
  }
  return el;
}

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function byteInBase64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b = [bytes[i], bytes[i + 1], bytes[i + 2]];
    out += ABC[b[0] >> 2];
    out += ABC[((b[0] & 3) << 4) | ((b[1] ?? 0) >> 4)];
    out += b[1] == null ? '=' : ABC[((b[1] & 15) << 2) | ((b[2] ?? 0) >> 6)];
    out += b[2] == null ? '=' : ABC[b[2] & 63];
  }
  return out;
}

export function base64InByte(testo) {
  const pulito = testo.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = [];
  for (let i = 0; i < pulito.length; i += 4) {
    const n = [0, 1, 2, 3].map(j => ABC.indexOf(pulito[i + j] ?? '='));
    bytes.push((n[0] << 2) | (n[1] >> 4));
    if (n[2] >= 0 && pulito[i + 2] !== '=') bytes.push(((n[1] & 15) << 4) | (n[2] >> 2));
    if (n[3] >= 0 && pulito[i + 3] !== '=') bytes.push(((n[2] & 3) << 6) | n[3]);
  }
  return new Uint8Array(bytes);
}

export function byteInTesto(bytes) {
  return new TextDecoder().decode(bytes);
}

export function testoInByte(testo) {
  return new TextEncoder().encode(testo);
}

const ITERAZIONI = 600000;

export async function chiaveDa(password, sale) {
  const base = await crypto.subtle.importKey('raw', testoInByte(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: sale, iterations: ITERAZIONI, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

// Formato del file cifrato: ALBERO1|salt|iv|ciphertext, tutto in base64.
export async function cifraTesto(testo, password) {
  const sale = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const chiave = await chiaveDa(password, sale);
  const cifrato = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chiave, testoInByte(testo)),
  );
  const parti = [sale, iv, cifrato].map(byteInBase64);
  return ['ALBERO1', ...parti].join('|');
}

export async function decifraTesto(bundle, password) {
  const [marchio, sale64, iv64, dati64] = bundle.trim().split('|');
  if (marchio !== 'ALBERO1') throw new Error('Il file non ha il formato atteso.');
  const chiave = await chiaveDa(password, base64InByte(sale64));
  const chiaro = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64InByte(iv64) },
    chiave,
    base64InByte(dati64),
  );
  return byteInTesto(new Uint8Array(chiaro));
}
