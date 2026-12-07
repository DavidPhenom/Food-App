import { sha256 } from '../core/sha256.js';

/* Attendance register and daily work badge. Pure, shared by the app and the server.

   REGISTER. Every clock-in, break start, break end and clock-out is appended as one entry the moment it happens.
   Each entry carries the hash of the entry before it, so changing or deleting an old entry breaks every hash after it
   and verify() says where. Nothing edits or removes an entry. A correction is a new "amend" entry that points at the
   one it corrects; the original stays and is shown beside it. On the server this is the record of truth. A copy kept
   only on a phone is tamper-evident, not tamper-proof, because whoever holds the phone can rewrite the whole chain.

   BADGE. When a person is enrolled, a secret seed is made for them. Each day their badge code is derived from that seed,
   their key and the date, so it is different for every person and every day, and it can only be made by whoever holds the
   seed. The person's phone shows the code; a manager at the workplace types or scans it. Only a code that matches the
   enrolled seed for today passes. */

export const TYPES = { in: 'Clocked in', bs: 'Break started', be: 'Break ended', out: 'Clocked out', amend: 'Corrected by HR' };
export const GENESIS = '0'.repeat(16);
const body = e => [e.n, e.key, e.type, e.at, e.att || '', e.ref || '', e.by || '', e.note || '', e.geo ? e.geo.d + ':' + (e.geo.code ? 1 : 0) : '', e.badge ? 1 : 0, e.data ? JSON.stringify(e.data) : ''].join('|');
export const hashOf = (prev, e) => sha256(prev + '#' + body(e)).slice(0, 16);
/* make the next entry; `list` is the whole register so far (newest last) */
export const next = (list, e) => { const prev = list.length ? list[list.length - 1].h : GENESIS, n = list.length ? list[list.length - 1].n + 1 : 1, x = { ...e, n }; return { ...x, p: prev, h: hashOf(prev, x) }; };
/* { ok: true } or { ok: false, at: n of the first broken entry, why } */
export const verify = list => { let prev = GENESIS, n = 0; for (const e of list) { if (e.n !== n + 1) return { ok: false, at: e.n, why: 'An entry is missing before number ' + e.n + '.' }; if (e.p !== prev || e.h !== hashOf(prev, e)) return { ok: false, at: e.n, why: 'Entry ' + e.n + ' was changed after it was written.' }; prev = e.h; n = e.n; } return { ok: true, count: list.length }; };
export const mineOf = (list, key) => list.filter(e => e.key === key);
export const dayOf = ts => { const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const monthsOf = list => [...new Set(list.map(e => dayOf(e.at).slice(0, 7)))].sort().reverse();

/* ---- badge ---- */
const A32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newSeed = () => { let s = ''; const g = typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto.getRandomValues(new Uint8Array(16)) : Array.from({ length: 16 }, () => Math.floor(Math.random() * 256)); for (const b of g) s += b.toString(16).padStart(2, '0'); return s; };
export const badgeFor = (seed, key, day) => { if (!seed) return ''; const h = sha256(seed + '|' + key + '|' + day + '|' + seed); let out = ''; for (let i = 0; i < 8; i++) out += A32[parseInt(h.slice(i * 2, i * 2 + 2), 16) % 32]; return out.slice(0, 4) + '-' + out.slice(4); };
export const cleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[IO01]/g, m => ({ I: '1', O: '0' }[m] || m));
export const sameCode = (a, b) => { const x = String(a || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), y = String(b || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return x.length === 8 && x === y; };
/* how long a desk check stays valid for the worker's clock-in */
export const DESK_MS = 10 * 60 * 1000;
/* the clock-in box shows today's stamps until this long after clocking out */
export const SHOW_AFTER_OUT_MS = 6 * 3600 * 1000;
