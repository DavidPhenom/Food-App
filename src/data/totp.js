/* Authenticator-app codes (RFC 6238: HMAC-SHA1, 30 second steps, 6 digits), written without outside libraries so it can run synchronously in the browser. */
const A32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const toBase32 = bytes => { let bits = '', out = ''; for (const b of bytes) bits += b.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) out += A32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; return out; };
export const fromBase32 = s => { let bits = ''; for (const c of String(s).replace(/[\s=]/g, '').toUpperCase()) { const i = A32.indexOf(c); if (i < 0) return null; bits += i.toString(2).padStart(5, '0'); } const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return out; };
const rol = (n, b) => (n << b) | (n >>> (32 - b));
export function sha1(bytes) {
  const msg = [...bytes, 0x80]; while (msg.length % 64 !== 56) msg.push(0); const bl = bytes.length * 8; for (let i = 7; i >= 0; i--) msg.push(i >= 4 ? 0 : (bl >>> (i * 8)) & 255);
  let h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0;
  for (let o = 0; o < msg.length; o += 64) { const w = []; for (let i = 0; i < 16; i++) w[i] = (msg[o + i * 4] << 24) | (msg[o + i * 4 + 1] << 16) | (msg[o + i * 4 + 2] << 8) | msg[o + i * 4 + 3]; for (let i = 16; i < 80; i++) w[i] = rol(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let a = h0, b = h1, c = h2, d = h3, e = h4; for (let i = 0; i < 80; i++) { let f, k; if (i < 20) { f = (b & c) | (~b & d); k = 0x5A827999; } else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; } else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; } else { f = b ^ c ^ d; k = 0xCA62C1D6; } const t = (rol(a, 5) + f + e + k + w[i]) | 0; e = d; d = c; c = rol(b, 30); b = a; a = t; }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0; }
  const out = []; for (const h of [h0, h1, h2, h3, h4]) for (let i = 3; i >= 0; i--) out.push((h >>> (i * 8)) & 255); return out;
}
export function hmacSha1(key, msg) { let k = key.length > 64 ? sha1(key) : key.slice(); while (k.length < 64) k.push(0); return sha1([...k.map(x => x ^ 0x5c), ...sha1([...k.map(x => x ^ 0x36), ...msg])]); }
export const hotp = (secret, counter, digits = 6) => { const key = fromBase32(secret); if (!key || !key.length) return ''; const msg = []; for (let i = 7; i >= 0; i--) msg.push(i >= 4 ? 0 : (counter >>> (i * 8)) & 255); const h = hmacSha1(key, msg), o = h[19] & 15, n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]; return String(n % 10 ** digits).padStart(digits, '0'); };
export const step = (now = Date.now()) => Math.floor(now / 30000);
/* the step that matched, or -1. One step either side allowed for clock drift. */
export const check = (secret, code, now = Date.now()) => { const c = String(code || '').replace(/\s/g, ''); if (!/^\d{6}$/.test(c)) return -1; for (const d of [0, -1, 1]) if (hotp(secret, step(now) + d) === c) return step(now) + d; return -1; };
export const newSecret = () => { const b = new Uint8Array(20); try { (globalThis.crypto || window.crypto).getRandomValues(b); } catch (e) { for (let i = 0; i < 20; i++) b[i] = Math.floor(Math.random() * 256); } return toBase32([...b]); };
export const uri = (email, secret) => 'otpauth://totp/' + encodeURIComponent('FoodVerse:' + email) + '?secret=' + secret + '&issuer=FoodVerse&digits=6&period=30';
export const group = s => String(s).replace(/(.{4})/g, '$1 ').trim();
