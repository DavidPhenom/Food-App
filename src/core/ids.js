/* Unique IDs.
   User ID: derived from what the person gave us at registration (role + email + phone + name), so the same details always give the same ID
   and it can be re-derived to check an account. Shown in full to admins only.
   Transaction ID: timestamp to the second + kind + the two parties' user IDs + the running number for that pair + a fingerprint of the source.
   People see only the short code, which is a hash of the full ID; the admin console decodes a code back to the full ID by lookup. */
import { sha256 } from './sha256';
const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; /* Crockford base32: no I, L, O, U */
export const b32 = (hex, n) => { let out = '', acc = 0, bits = 0; for (let i = 0; i < hex.length && out.length < n; i++) { acc = (acc << 4) | parseInt(hex[i], 16); bits += 4; while (bits >= 5 && out.length < n) { bits -= 5; out += ALPHA[(acc >> bits) & 31]; } acc &= (1 << bits) - 1; } return out; };
const L = { customer: 'C', restaurant: 'R', courier: 'D', chef: 'H', caterer: 'T', admin: 'A', supplier: 'S', creator: 'K', franchise: 'F' };
export const userBasis = p => [p.type || p.role || '', (p.email || '').trim().toLowerCase(), String(p.phone || '').replace(/\D/g, ''), (p.name || '').trim().toLowerCase(), p.email ? '' : (p.key || '')].join('|');
export const userId = p => { const h = sha256(userBasis(p)), body = b32(h, 8); return `FV-${L[p.type || p.role] || 'U'}-${body.slice(0, 4)}-${body.slice(4)}`; };
export const txStamp = ts => { const d = new Date(ts), p = n => String(n).padStart(2, '0'); return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`; };
export const txFull = ({ ts, kind, a, b, n, src }) => `TXN|${txStamp(ts)}|${String(kind).toUpperCase()}|${a || '-'}>${b || '-'}|#${String(n || 1).padStart(2, '0')}|${b32(sha256(String(src)), 4)}`;
export const txCode = full => { const c = b32(sha256(full), 10); return `FV-${c.slice(0, 5)}-${c.slice(5)}`; };
export const norm = v => String(v || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
export const parseTx = full => { const m = String(full).split('|'); return m[0] === 'TXN' && m.length === 6 ? { at: m[1], kind: m[2], from: m[3].split('>')[0], to: m[3].split('>')[1], n: m[4], fp: m[5] } : null; };
