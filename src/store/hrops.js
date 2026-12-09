import { S, set } from './core';
import { admLog } from './selectors';
import { DENY, allow } from './gov';
import { A } from './actions';
import * as HR from '../data/hr';
import * as HO from '../data/hrops';

/* HR operations kept inside the HR record (hr.ops), so they travel with the rest of HR to the live server. */
const boss = () => allow('hr');
const id = p => p + '-' + Math.floor(10000 + Math.random() * 89999);
const put = (fn, action, target, detail) => set(s => { const h = HR.hrOf(s), o = HO.opsOf(s); const n = { ...s, hr: { ...h, ops: fn(o) } }; return action ? admLog(n, action, target, detail || '') : n; });
const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const iAm = key => HR.selfKey(S) === key;
export function install_hrops() {
  A.hrops = {
    cfg: () => HO.opsOf(S).cfg,
    setCfg: c => { if (!boss()) return DENY; const k = { maxWeekHours: [1, 100], minRest: [0, 24], maxStreak: [1, 14], opsPerShift: [1, 500], grievAckDays: [1, 60], dpDays: [1, 120], varyPct: [1, 100] }, n = {};
      for (const f of Object.keys(k)) { const v = Number(c[f]); if (!(v >= k[f][0] && v <= k[f][1])) return { error: 'Use a number from ' + k[f][0] + ' to ' + k[f][1] + ' for ' + f + '.' }; n[f] = v; }
      put(o => ({ ...o, cfg: n }), 'hr.ops.settings', 'limits', JSON.stringify(n)); return { ok: true }; },
    /* roster */
    setShift: (key, day, code) => { if (!boss()) return DENY; if (!HO.SHIFT_CODES.includes(code) && code !== '') return { error: 'Unknown shift.' }; const p = HO.rosterable(S).find(x => x.key === key); if (!p) return { error: 'That person is not on the roster list.' }; if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: 'Pick a day.' };
      const w = HO.monday(day); if ((HO.opsOf(S).roster[w] || {}).__locked) return { error: 'That week is published. Unpublish it to change it.' };
      put(o => ({ ...o, roster: { ...o.roster, [w]: { ...(o.roster[w] || {}), [key]: { ...((o.roster[w] || {})[key] || {}), [day]: code } } } })); return { ok: true }; },
    copyWeek: (from, to) => { if (!boss()) return DENY; const f = HO.opsOf(S).roster[from]; if (!f) return { error: 'Nothing to copy: that week is empty.' }; if ((HO.opsOf(S).roster[to] || {}).__locked) return { error: 'That week is published.' };
      const out = {}; Object.keys(f).filter(k => k !== '__locked').forEach(k => { out[k] = {}; Object.keys(f[k]).forEach(d => { out[k][HO.addDay(to, HO.weekDays(from).indexOf(d))] = f[k][d]; }); });
      put(o => ({ ...o, roster: { ...o.roster, [to]: out } }), 'hr.roster.copy', to, 'copied from ' + from); return { ok: true }; },
    publish: (w, on) => { if (!boss()) return DENY; if (on) { const hi = HO.conflicts(S, w).filter(x => x.sev === 'high'); if (hi.length) return { error: hi.length + ' conflict(s) with leave or suspension must be fixed before publishing.' }; }
      put(o => ({ ...o, roster: { ...o.roster, [w]: { ...(o.roster[w] || {}), __locked: on ? Date.now() : 0 } } }), on ? 'hr.roster.publish' : 'hr.roster.unpublish', w); return { ok: true }; },
    requestSwap: (from, day, to, note) => { if (!(boss() || iAm(from))) return { error: 'You can only ask to swap your own shift.' }; const sw = { id: id('SW'), from, to, day, note: clip(note, 200), status: 'pending', at: Date.now(), by: S.session.email }, why = HO.swapProblem(S, sw); if (why) return { error: why };
      put(o => ({ ...o, swaps: [sw, ...o.swaps] }), 'hr.swap.request', day, from + ' to ' + to); return { ok: true, id: sw.id }; },
    decideSwap: (sid, ok) => { if (!boss()) return DENY; const sw = HO.opsOf(S).swaps.find(x => x.id === sid); if (!sw || sw.status !== 'pending') return { error: 'That swap is not waiting.' };
      if (ok) { const why = HO.swapProblem(S, sw); if (why) return { error: why }; const w = HO.monday(sw.day), code = HO.cellOf(HO.opsOf(S), sw.from, sw.day);
        put(o => ({ ...o, roster: { ...o.roster, [w]: { ...(o.roster[w] || {}), [sw.from]: { ...((o.roster[w] || {})[sw.from] || {}), [sw.day]: 'O' }, [sw.to]: { ...((o.roster[w] || {})[sw.to] || {}), [sw.day]: code } } }, swaps: o.swaps.map(x => (x.id === sid ? { ...x, status: 'approved', decidedBy: S.session.email, decidedAt: Date.now() } : x)) }), 'hr.swap.approve', sw.day, sw.from + ' to ' + sw.to); return { ok: true }; }
      put(o => ({ ...o, swaps: o.swaps.map(x => (x.id === sid ? { ...x, status: 'declined', decidedBy: S.session.email, decidedAt: Date.now() } : x)) }), 'hr.swap.decline', sw.day, ''); return { ok: true }; },
    /* tips and service charge */
    addPool: p => { if (!boss()) return DENY; if (!/^\d{4}-\d{2}$/.test(p.period || '')) return { error: 'Pick the month.' }; const amount = Math.round(Number(p.amount)); if (!(amount > 0)) return { error: 'Enter the amount collected.' }; if (!['equal', 'hours'].includes(p.rule)) return { error: 'Pick how to share it.' };
      const pool = { id: id('TP'), period: p.period, org: clip(p.org, 40), label: clip(p.label, 80) || 'Tips and service charge', amount, rule: p.rule, status: 'draft', by: S.session.email, at: Date.now() }; if (!HO.poolShares(S, pool).length) return { error: 'Nobody has closed clock-ins in that month, so there is nobody to share it with.' };
      put(o => ({ ...o, tips: [pool, ...o.tips] }), 'hr.pool.add', pool.period, pool.label + ' ₦' + amount); return { ok: true }; },
    approvePool: pid => { if (!boss()) return DENY; const p = HO.opsOf(S).tips.find(x => x.id === pid); if (!p || p.status !== 'draft') return { error: 'Only a draft pool can be approved.' }; if (p.by === S.session.email && S.admin && S.admin.dual) return { error: 'You prepared this pool. A different admin must approve it.' };
      const shares = HO.poolShares(S, p); put(o => ({ ...o, tips: o.tips.map(x => (x.id === pid ? { ...x, status: 'approved', shares, approvedBy: S.session.email, approvedAt: Date.now() } : x)) }), 'hr.pool.approve', p.period, '₦' + p.amount + ' among ' + shares.length); return { ok: true }; },
    removePool: pid => { if (!boss()) return DENY; const p = HO.opsOf(S).tips.find(x => x.id === pid); if (!p) return { error: 'Not found.' }; if (p.status !== 'draft') return { error: 'An approved pool cannot be deleted.' }; put(o => ({ ...o, tips: o.tips.filter(x => x.id !== pid) }), 'hr.pool.remove', p.period); return { ok: true }; },
    /* statutory remittances */
    addRemit: r => { if (!boss()) return DENY; const name = clip(r.name, 80); if (!name) return { error: 'Name what is paid, for example pension.' }; const day = Math.round(Number(r.dueDay)); if (!(day >= 1 && day <= 31)) return { error: 'Due day of the next month must be 1 to 31.' };
      put(o => ({ ...o, remit: [...o.remit, { id: id('RM'), name, authority: clip(r.authority, 80), dueDay: day, paid: {} }] }), 'hr.remit.add', name, 'due day ' + day); return { ok: true }; },
    payRemit: (rid, period, ref, amount) => { if (!(allow('payouts') || boss())) return DENY; const r = HO.opsOf(S).remit.find(x => x.id === rid); if (!r) return { error: 'Not found.' }; if (!/^\d{4}-\d{2}$/.test(period)) return { error: 'Pick the month.' }; if (!clip(ref, 60)) return { error: 'Enter the payment reference.' }; const amt = Math.round(Number(amount)); if (!(amt >= 0)) return { error: 'Enter the amount paid.' };
      put(o => ({ ...o, remit: o.remit.map(x => (x.id === rid ? { ...x, paid: { ...x.paid, [period]: { ref: clip(ref, 60), amount: amt, at: Date.now(), by: S.session.email } } } : x)) }), 'hr.remit.paid', r.name, period + ' ' + clip(ref, 60)); return { ok: true }; },
    removeRemit: rid => { if (!boss()) return DENY; put(o => ({ ...o, remit: o.remit.filter(x => x.id !== rid) }), 'hr.remit.remove', rid); return { ok: true }; },
    /* grievances and incidents */
    addGriev: g => { if (!(boss() || HR.selfKey(S))) return DENY; const summary = clip(g.summary, 600); if (summary.length < 5) return { error: 'Say what happened.' }; if (!['grievance', 'incident', 'harassment', 'safety', 'other'].includes(g.type)) return { error: 'Pick a type.' };
      const rec = { id: id('GV'), type: g.type, summary, subject: clip(g.subject, 60), confidential: g.confidential !== false, raisedBy: clip(g.raisedBy, 80) || S.session.email, at: Date.now(), status: 'open', owner: '', notes: [] };
      put(o => ({ ...o, griev: [rec, ...o.griev] }), 'hr.griev.add', rec.id, rec.type); return { ok: true, id: rec.id }; },
    ackGriev: (gid, owner) => { if (!boss()) return DENY; const g = HO.opsOf(S).griev.find(x => x.id === gid); if (!g) return { error: 'Not found.' }; put(o => ({ ...o, griev: o.griev.map(x => (x.id === gid ? { ...x, ackAt: Date.now(), owner: clip(owner, 80) || S.session.email, status: 'investigating' } : x)) }), 'hr.griev.ack', gid); return { ok: true }; },
    noteGriev: (gid, text) => { if (!boss()) return DENY; if (clip(text, 800).length < 2) return { error: 'Write the note.' }; put(o => ({ ...o, griev: o.griev.map(x => (x.id === gid ? { ...x, notes: [...x.notes, { at: Date.now(), by: S.session.email, text: clip(text, 800) }] } : x)) }), 'hr.griev.note', gid); return { ok: true }; },
    closeGriev: (gid, outcome) => { if (!boss()) return DENY; const g = HO.opsOf(S).griev.find(x => x.id === gid); if (!g) return { error: 'Not found.' }; if (clip(outcome, 600).length < 5) return { error: 'Record the outcome.' }; if (!g.ackAt) return { error: 'Acknowledge it first.' };
      put(o => ({ ...o, griev: o.griev.map(x => (x.id === gid ? { ...x, status: 'resolved', outcome: clip(outcome, 600), closedAt: Date.now(), closedBy: S.session.email } : x)) }), 'hr.griev.close', gid); return { ok: true }; },
    /* personal data register */
    setRow: (row) => { if (!boss()) return DENY; const r = { id: row.id || id('DP'), data: clip(row.data, 160), purpose: clip(row.purpose, 160), basis: clip(row.basis, 160), keepMonths: row.keepMonths === '' || row.keepMonths == null ? null : Math.round(Number(row.keepMonths)), who: clip(row.who, 80) }; if (!r.data || !r.purpose) return { error: 'Say what data and why it is held.' }; if (r.keepMonths != null && !(r.keepMonths >= 0 && r.keepMonths <= 600)) return { error: 'Keep time must be in months, 0 to 600.' };
      put(o => ({ ...o, dp: { ...o.dp, rows: o.dp.rows.some(x => x.id === r.id) ? o.dp.rows.map(x => (x.id === r.id ? r : x)) : [...o.dp.rows, r] } }), 'hr.data.row', r.data.slice(0, 40)); return { ok: true }; },
    removeRow: rid => { if (!boss()) return DENY; put(o => ({ ...o, dp: { ...o.dp, rows: o.dp.rows.filter(x => x.id !== rid) } }), 'hr.data.row.remove', rid); return { ok: true }; },
    addReq: r => { if (!boss()) return DENY; if (!['access', 'correction', 'erasure'].includes(r.kind)) return { error: 'Pick the kind of request.' }; const who = clip(r.who, 80); if (!who) return { error: 'Who made the request?' };
      put(o => ({ ...o, dp: { ...o.dp, reqs: [{ id: id('DQ'), kind: r.kind, who, note: clip(r.note, 300), at: Date.now(), status: 'open' }, ...o.dp.reqs] } }), 'hr.data.request', who, r.kind); return { ok: true }; },
    doneReq: (rid, note) => { if (!boss()) return DENY; if (clip(note, 300).length < 3) return { error: 'Say what was done.' }; put(o => ({ ...o, dp: { ...o.dp, reqs: o.dp.reqs.map(x => (x.id === rid ? { ...x, status: 'done', doneAt: Date.now(), doneBy: S.session.email, outcome: clip(note, 300) } : x)) } }), 'hr.data.request.done', rid); return { ok: true }; },
  };
}
