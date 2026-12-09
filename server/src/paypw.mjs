import { hashPassword, checkPassword } from './auth.mjs';
import { bad, conflict } from './util.mjs';
/* PAYMENT PASSWORD. Optional, separate from the login password. When set, every payment or withdrawal from that account must carry it,
   so someone who has only the login (a shared tablet, a manager's session) cannot spend or move money. 5 wrong tries lock payments for 10 minutes. */
const MAX = 5, LOCK = 10 * 60e3;
const me = (d, actor) => d.users.find(u => u.id === actor.sub);
export const isSet = (d, actor) => !!(me(d, actor) || {}).payPw;
/* returns null when allowed, or the sentence to show; never throws so the failure counter is saved */
export function verify(d, actor, pw, now) {
  const u = me(d, actor); if (!u || !u.payPw) return null;
  if (u.payLock && now < u.payLock) return 'Too many wrong payment passwords. Try again in ' + Math.ceil((u.payLock - now) / 60000) + ' minutes.';
  if (!pw || !checkPassword(String(pw), u.payPw)) { u.payFails = (u.payFails || 0) + 1; if (u.payFails >= MAX) { u.payLock = now + LOCK; u.payFails = 0; return 'Wrong payment password. Payments are locked for 10 minutes.'; } return 'Wrong payment password (' + (MAX - u.payFails) + ' tries left).'; }
  u.payFails = 0; return null;
}
const rules = (u, next) => { if (typeof next !== 'string' || next.length < 6 || next.length > 100) throw bad('Use a payment password of at least 6 characters.'); if (checkPassword(next, u.pw)) throw bad('The payment password must be different from your login password.'); };
export function set(d, actor, b, now) {
  const u = me(d, actor); if (!u) throw bad('No such account.');
  if (!checkPassword(String(b.loginPassword || ''), u.pw)) throw bad('Your login password is not right.'); rules(u, b.next);
  if (u.payPw) { const m = verify(d, actor, b.current, now); if (m) return { error: m }; }
  u.payPw = hashPassword(b.next); u.payFails = 0; u.payLock = 0; return { set: true };
}
export function remove(d, actor, b, now) {
  const u = me(d, actor); if (!u || !u.payPw) throw conflict('No payment password is set.');
  const m = verify(d, actor, b.current, now); if (m) return { error: m }; delete u.payPw; return { set: false };
}
/* Forgot it: prove who you are with the login password and choose a new payment password (or none). Wrong login passwords count towards the same lock,. No waiting period is added. */
export function reset(d, actor, b, now) {
  const u = me(d, actor); if (!u || !u.payPw) throw conflict('No payment password is set.');
  if (u.rstLock && now < u.rstLock) return { error: 'Too many wrong tries. Try again in ' + Math.ceil((u.rstLock - now) / 60000) + ' minutes.' };
  if (!checkPassword(String(b.loginPassword || ''), u.pw)) { u.rstFails = (u.rstFails || 0) + 1; if (u.rstFails >= MAX) { u.rstLock = now + LOCK; u.rstFails = 0; return { error: 'Wrong login password. Resetting is locked for 10 minutes.' }; } return { error: 'Your login password is not right.' }; }
  if (b.next === undefined || b.next === null || b.next === '') { delete u.payPw; u.payFails = 0; u.payLock = 0; u.rstFails = 0; u.rstLock = 0; return { set: false }; }
  rules(u, b.next); u.payPw = hashPassword(b.next); u.payFails = 0; u.payLock = 0; u.rstFails = 0; u.rstLock = 0; return { set: true };
}
