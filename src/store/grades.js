import { S, set } from './core';
import { admLog, pushN } from './selectors';
import { DENY, allow } from './gov';
import { A } from './actions';
import { DEF_DAYS } from '../data/grades';

/* Strikes and probation. Both are recorded by a person with a reason, are visible to the provider, and are signed in the admin log.
   Grades are worked out from data; only these two are decisions, so only these two are stored. */
const ROLE = (type, key) => (type === 'restaurant' ? 'restaurant:' + String(key).slice(5) : type === 'chef' ? 'chef' : type === 'courier' ? 'courier' : 'partner');
const txt = v => String(v || '').trim();
const note = (s, who, title, body) => (who ? pushN(s, who, { title, body, icon: 'alert', noReply: true }) : s);
export function install_grades() {
  A.grade = {
    strike: ({ key, type, name, reason }) => {
      if (!allow('warn')) return DENY; if (!key || !txt(reason)) return { error: 'Write the reason for the strike.' };
      const id = 'STK-' + (((S.admin.strikes || []).length) + 1).toString().padStart(4, '0');
      set(s => admLog(note({ ...s, admin: { ...s.admin, strikes: [{ id, key, type, name, reason: txt(reason), at: Date.now(), by: s.session.email }, ...(s.admin.strikes || [])] } }, ROLE(type, key), 'A strike was recorded', txt(reason)), 'grade.strike', name, txt(reason)));
      return { ok: true, id };
    },
    voidStrike: (id, why) => {
      if (!allow('warn')) return DENY; const x = (S.admin.strikes || []).find(t => t.id === id); if (!x) return { error: 'No such strike.' }; if (!txt(why)) return { error: 'Write why the strike is withdrawn.' }; if (x.by === S.session.email && (S.accounts || []).filter(a => a.role === 'admin' && !a.revoked).length > 1) return { error: 'A different admin must withdraw a strike you recorded.' };
      set(s => admLog({ ...s, admin: { ...s.admin, strikes: s.admin.strikes.map(t => (t.id === id ? { ...t, void: true, voidBy: s.session.email, voidWhy: txt(why), voidAt: Date.now() } : t)) } }, 'grade.strike.void', x.name, txt(why)));
      return { ok: true };
    },
    place: ({ key, type, name, reason, days = DEF_DAYS, conditions }) => {
      if (!allow('warn')) return DENY; if (!key) return { error: 'Choose who.' }; if (!txt(reason)) return { error: 'Write why they are being placed on probation.' }; const d = Math.round(Number(days)); if (!(d >= 7 && d <= 180)) return { error: 'Probation lasts 7 to 180 days.' };
      const cur = (S.admin.probation || {})[key]; if (cur && cur.on) return { error: 'Already on probation.' };
      const list = String(conditions || '').split('\n').map(txt).filter(Boolean), at = Date.now(), pr = { on: true, since: at, review: at + d * 864e5, reason: txt(reason), conditions: list, by: S.session.email, type, name, log: [...((cur && cur.log) || []), { at, by: S.session.email, act: 'Placed on probation for ' + d + ' days', note: txt(reason) }] };
      set(s => admLog(note({ ...s, admin: { ...s.admin, probation: { ...(s.admin.probation || {}), [key]: pr } } }, ROLE(type, key), 'You are on probation', txt(reason) + (list.length ? ' To come off probation: ' + list.join('; ') + '.' : '') + ' Review on ' + new Date(pr.review).toLocaleDateString('en-NG') + '. You can keep working during probation.'), 'grade.probation.place', name, txt(reason)));
      return { ok: true };
    },
    extend: (key, days, why) => {
      if (!allow('warn')) return DENY; const cur = (S.admin.probation || {})[key]; if (!cur || !cur.on) return { error: 'Not on probation.' }; const d = Math.round(Number(days)); if (!(d >= 7 && d <= 180)) return { error: 'Extend by 7 to 180 days.' }; if (!txt(why)) return { error: 'Write why it is extended.' };
      set(s => admLog(note({ ...s, admin: { ...s.admin, probation: { ...s.admin.probation, [key]: { ...cur, review: Math.max(cur.review, Date.now()) + d * 864e5, log: [...cur.log, { at: Date.now(), by: s.session.email, act: 'Extended by ' + d + ' days', note: txt(why) }] } } } }, ROLE(cur.type, key), 'Your probation was extended', txt(why)), 'grade.probation.extend', cur.name, txt(why)));
      return { ok: true };
    },
    lift: (key, why) => {
      if (!allow('warn')) return DENY; const cur = (S.admin.probation || {})[key]; if (!cur || !cur.on) return { error: 'Not on probation.' }; if (!txt(why)) return { error: 'Write why probation is lifted.' };
      set(s => admLog(note({ ...s, admin: { ...s.admin, probation: { ...s.admin.probation, [key]: { ...cur, on: false, liftedAt: Date.now(), log: [...cur.log, { at: Date.now(), by: s.session.email, act: 'Probation lifted', note: txt(why) }] } } } }, ROLE(cur.type, key), 'Probation lifted', txt(why)), 'grade.probation.lift', cur.name, txt(why)));
      return { ok: true };
    },
  };
}
