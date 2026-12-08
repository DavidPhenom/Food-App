import { S, set } from './core';
import { admLog } from './selectors';
import { DENY, allow } from './gov';
import { A } from './actions';
import { rulesOf, levelsOf } from '../data/csrm';

/* Automation settings. Each change keeps the settings it replaced, so any change can be rolled back. */
const snap = C => JSON.stringify({ kill: C.kill, rules: C.rules, limits: C.limits, levels: C.levels || null, sla: (S.admin && S.admin.sla) || null });
const put = (fn, action, detail) => set(s => admLog({ ...s, admin: { ...s.admin, csrm: fn(rulesOf(s)) } }, action, 'customer service', detail));
const rec = (C, N, who, what, why) => ({ ...N, n: C.n + 1, history: [{ id: 'CH-' + (C.n + 1), at: Date.now(), by: who, what, why, before: snap(C) }, ...C.history].slice(0, 50) });
export function install_csrm() {
  A.consent = {
    set: (key, on) => { const nm = S.user && S.user.name; if (!nm) return { error: 'Sign in first.' }; if (!['marketing', 'personalise'].includes(key)) return { error: 'Unknown choice.' };
      set(s => { const cur = (s.consents || {})[nm] || { log: [] }, at = Date.now(); return admLog({ ...s, consents: { ...(s.consents || {}), [nm]: { ...cur, [key]: { on: !!on, at }, log: [{ key, on: !!on, at }, ...cur.log].slice(0, 30) } } }, 'consent.' + key, nm, on ? 'opted in' : 'opted out'); }); return { ok: true }; },
  };
  A.csrm = {
    setRule: (key, patch, why) => {
      if (!allow('*')) return DENY; const C = rulesOf(S), r = C.rules[key]; if (!r) return { error: 'Unknown rule.' }; if (!String(why || '').trim()) return { error: 'Say why you are changing this.' };
      const p = { ...patch }; if ('minutes' in p) { p.minutes = Math.round(Number(p.minutes)); if (!(p.minutes >= 5 && p.minutes <= 240)) return { error: 'Minutes must be 5 to 240.' }; } if ('amount' in p) { p.amount = Math.round(Number(p.amount)); if (!(p.amount >= 0 && p.amount <= C.limits.ai)) return { error: 'The amount cannot be above the automation limit of ' + C.limits.ai + '.' }; }
      put(c => rec(c, { ...c, rules: { ...c.rules, [key]: { ...r, ...p } } }, S.session.email, r.label + ': ' + JSON.stringify(p), String(why).trim()), 'csrm.rule', r.label + ' ' + JSON.stringify(p)); return { ok: true };
    },
    setLimits: (lim, why) => {
      if (!allow('*')) return DENY; const C = rulesOf(S), L = { ...C.limits, ...lim }; for (const k of ['agent', 'ai', 'supervisor']) { L[k] = Math.round(Number(L[k])); if (!(L[k] >= 0)) return { error: 'Limits must be numbers, 0 or more.' }; } if (!(L.ai <= L.agent && L.agent <= L.supervisor)) return { error: 'The order must be: automation limit, then agent limit, then supervisor limit.' }; if (!String(why || '').trim()) return { error: 'Say why you are changing the limits.' };
      put(c => rec(c, { ...c, limits: L }, S.session.email, 'Approval limits ' + JSON.stringify(L), String(why).trim()), 'csrm.limits', JSON.stringify(L)); return { ok: true };
    },
    setLevels: (lv, why) => {
      if (!allow('*') && !allow('assign')) return DENY; if (!String(why || '').trim()) return { error: 'Say why you are changing the targets.' };
      const cur = levelsOf(S), nx = {}; for (const k of Object.keys(cur)) { const f = Math.round(Number(lv[k] && lv[k].first != null ? lv[k].first : cur[k].first)), h = Math.round(Number(lv[k] && lv[k].hours != null ? lv[k].hours : cur[k].hours)); if (!(f >= 5 && f <= 4320)) return { error: k + ': first reply must be 5 to 4320 minutes.' }; if (!(h >= 1 && h <= 720)) return { error: k + ': resolution must be 1 to 720 hours.' }; nx[k] = { first: f, hours: h }; }
      if (!(nx.P1.first <= nx.P2.first && nx.P2.first <= nx.P3.first && nx.P3.first <= nx.P4.first)) return { error: 'A higher priority must never wait longer for a first reply than a lower one.' };
      put(c => rec(c, { ...c, levels: nx }, S.session.email, 'Reply targets ' + JSON.stringify(nx), String(why).trim()), 'csrm.levels', JSON.stringify(nx));
      A.desk.setSla({ high: nx.P1.first, medium: nx.P3.first, normal: nx.P4.first }); return { ok: true };
    },
    kill: (on, why) => {
      if (!allow('*') && !allow('cases')) return DENY; if (!String(why || '').trim()) return { error: 'Say why.' }; const C = rulesOf(S); if (!!C.kill === !!on) return { ok: true };
      put(c => rec(c, { ...c, kill: !!on }, S.session.email, on ? 'All automation paused' : 'Automation resumed', String(why).trim()), on ? 'csrm.kill' : 'csrm.resume', String(why).trim()); return { ok: true };
    },
    rollback: id => {
      if (!allow('*')) return DENY; const C = rulesOf(S), h = C.history.find(x => x.id === id); if (!h) return { error: 'Change not found.' }; const b = JSON.parse(h.before), { sla, ...rest } = b;
      put(c => rec(c, { ...c, ...rest }, S.session.email, 'Rolled back ' + h.id + ' (' + h.what + ')', 'Rollback'), 'csrm.rollback', id); if ('sla' in b) set(s => ({ ...s, admin: { ...s.admin, sla } })); return { ok: true };
    },
  };
}
