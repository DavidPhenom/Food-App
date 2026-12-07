import * as HR from '../data/hr';
import * as GEO from '../data/geo';
import * as AR from '../data/attreg';
import { S, set } from './core';
import { admLog, restId } from './selectors';
import { DENY, allow } from './gov';
import { req, srvOn, tokenOf } from './server';
import { A } from './actions';

/* Attendance register, daily badge and corrections. With the server on, the server keeps the register (append-only) and the
   screens show that copy. Without it, a copy is kept on this device: tamper-evident, not tamper-proof. */
const emptyReg = () => ({ list: [], seeds: {}, desk: {}, corr: [] });
const regOf = s => (s.hr && s.hr.reg) || emptyReg();
const putReg = (fn, action, target, detail) => set(s => { const n = { ...s, hr: { ...HR.hrOf(s), reg: fn(regOf(s)) } }; return action ? admLog(n, action, target, detail) : n; });
const live = role => srvOn() && !!tokenOf(role);
const day = () => AR.dayOf(Date.now());
const seedOf = key => { let sd = regOf(S).seeds[key]; if (!sd) { sd = AR.newSeed(); putReg(r => ({ ...r, seeds: { ...r.seeds, [key]: sd } })); } return sd; };
const add = e => putReg(r => ({ ...r, list: [...r.list, AR.next(r.list, { by: S.session.email || '', ...e })] }));
export const registerOf = (s, key) => { const all = s.attReg && srvOn() ? s.attReg.entries : regOf(s).list; return key ? all.filter(e => e.key === key) : all; };
export const corrOf = (s, key) => { const all = s.attReg && srvOn() ? s.attReg.corr : regOf(s).corr; return key ? all.filter(c => c.key === key) : all; };
export const chainOf = s => (s.attReg && srvOn() ? s.attReg.chain : AR.verify(regOf(s).list));
export const sourceOf = s => (s.attReg && srvOn() ? 'server' : 'device');
const teamKeys = () => HR.directory(S).filter(p => p.kind === 'restaurant' && p.org === restId(S));

export function install_attend() {
  const H = A.hr;
  { const f = H.geoRule; H.geoRule = () => { const r = f(); const g = S.rest && S.rest.geo; return r.need ? { ...r, badge: !!(g && g.badge) } : r; }; }
  { const f = H.clockIn; H.clockIn = (pos, code) => {
      const key = HR.selfKey(S), rule = H.geoRule();
      if (rule.need && rule.badge && !srvOn()) { const dk = regOf(S).desk[key]; if (!dk || Date.now() - dk.at > AR.DESK_MS || dk.day !== day()) return { error: 'Show your badge to the manager at work first. They check it, then you can clock in.' }; }
      const r = f(pos, code); if (r && r.ok) { const dk = regOf(S).desk[key], badged = !!(rule.need && rule.badge && dk); if (badged && !srvOn()) putReg(x => { const d = { ...x.desk }; delete d[key]; return { ...x, desk: d }; });
        const a = HR.hrOf(S).att.find(x => x.id === r.id); add({ key, type: 'in', at: a ? a.in : Date.now(), att: r.id, ...(a && a.geo ? { geo: { d: a.geo.d, code: !!a.geo.code } } : {}), ...(badged ? { badge: true } : {}) }); setTimeout(() => A.hr.regLoad(), 700); } return r; }; }
  for (const [name, type] of [['clockOut', 'out'], ['breakStart', 'bs'], ['breakEnd', 'be']]) {
    const f = H[name]; H[name] = (...a) => { const key = HR.selfKey(S), open = key && HR.hrOf(S).att.find(x => x.key === key && !x.out), r = f(...a); if (r && r.ok && open) { add({ key, type, at: r.at, att: open.id }); setTimeout(() => A.hr.regLoad(), 700); } return r; };
  }
  { const f = H.editAtt; H.editAtt = (id, patch) => { const a = HR.hrOf(S).att.find(x => x.id === id), was = a && { in: a.in, out: a.out }, r = f(id, patch); if (r && r.ok && a) { add({ key: a.key, type: 'amend', at: Date.now(), att: id, by: S.session.email || '', note: String(patch.note || '').trim(), data: { in: r.in, out: r.out, from: was } }); setTimeout(() => A.hr.regLoad(), 700); } return r; }; }
  { const f = H.addAtt; if (f) H.addAtt = (...a) => { const before = HR.hrOf(S).att.length, r = f(...a); if (r && r.ok && HR.hrOf(S).att.length > before) { const n = HR.hrOf(S).att[0]; add({ key: n.key, type: 'amend', at: Date.now(), att: n.id, note: 'Added by HR: ' + (n.note || ''), data: { in: n.in, out: n.out } }); setTimeout(() => A.hr.regLoad(), 700); } return r; }; }

  H.register = key => registerOf(S, key); H.corrs = key => corrOf(S, key); H.chain = () => chainOf(S); H.regSource = () => sourceOf(S);
  H.regLoad = async () => {
    const role = S.session.role; if (!live(role)) return;
    try { const r = await req('GET', '/hr/register', null, role); set(s => ({ ...s, attReg: { entries: r.entries || [], chain: r.chain || { ok: true }, corr: r.corr || [], total: r.total } })); } catch (e) { /* offline: the screens fall back to this device */ }
  };
  /* today's badge for the signed-in worker */
  H.badge = () => { const key = HR.selfKey(S); if (!key) return null; if (live(S.session.role)) return S.attBadge && S.attBadge.key === key && S.attBadge.day === day() ? S.attBadge : null; return { key, day: day(), code: AR.badgeFor(seedOf(key), key, day()) }; };
  H.badgeLoad = async () => { const role = S.session.role, key = HR.selfKey(S); if (!key || !live(role)) return; try { const r = await req('GET', '/hr/badge?key=' + encodeURIComponent(key), null, role); set(s => ({ ...s, attBadge: { key, day: r.day, code: r.code } })); } catch (e) { /* ignore */ } };
  /* a manager at work checks a worker's badge */
  H.deskCheck = async (code, pos) => {
    if (S.session.role !== 'restaurant') return DENY;
    if (live('restaurant')) { try { const r = await req('POST', '/hr/badge/check', { code, ...(pos ? { pos } : {}) }, 'restaurant'); return { ok: true, name: r.name, key: r.key }; } catch (e) { return { error: e.message }; } }
    const g = S.rest && S.rest.geo; if (g && g.on) { if (!pos || !GEO.gpsOk(pos.lat, pos.lng)) return { error: 'Share this device\'s location. The check must be made at the restaurant.' }; const dist = GEO.km(pos, g) * 1000; if (dist - Math.min(pos.acc || 0, 50) > g.radius) return { error: 'This device is ' + Math.round(dist) + ' m from the restaurant. Check badges on site.' }; }
    const hit = teamKeys().find(p => AR.sameCode(code, AR.badgeFor(seedOf(p.key), p.key, day())));
    if (!hit) return { error: 'That code does not match any of your team for today.' }; if (hit.email && hit.email === String(S.user.email || S.session.email || '').toLowerCase()) return { error: 'You cannot check your own badge. Ask another manager.' };
    putReg(r => ({ ...r, desk: { ...r.desk, [hit.key]: { at: Date.now(), day: day(), by: S.session.email || '' } } })); return { ok: true, name: hit.name, key: hit.key };
  };
  /* corrections: a worker asks, HR decides. The original entry is never changed. */
  H.corrAsk = async (ref, note, want) => {
    const key = HR.selfKey(S); if (!key) return { error: 'No work record is linked to your account yet.' }; const role = S.session.role;
    if (live(role)) { try { await req('POST', '/hr/corr', { op: 'ask', key, ref, note, ...(want ? { want } : {}) }, role); await H.regLoad(); return { ok: true }; } catch (e) { return { error: e.message }; } }
    const e = regOf(S).list.find(x => x.n === ref && x.key === key); if (!e) return { error: 'Choose one of your own register entries.' }; const t = String(note || '').trim(); if (t.length < 8 || t.length > 400) return { error: 'Say what is wrong (8 to 400 characters).' };
    if (regOf(S).corr.some(c => c.ref === ref && c.key === key && c.status === 'open')) return { error: 'You already asked about that entry.' };
    putReg(r => ({ ...r, corr: [...r.corr, { id: 'CR-' + (1001 + r.corr.length), key, ref, note: t, at: Date.now(), by: S.session.email || '', status: 'open', ...(want ? { want } : {}) }] })); return { ok: true };
  };
  H.corrDecide = async (id, ok, note) => {
    if (!allow('hr')) return DENY; const t = String(note || '').trim(); if (t.length < 8) return { error: 'Say why (at least 8 characters).' };
    if (live('admin')) { try { await req('POST', '/hr/corr', { op: 'decide', id, ok: !!ok, note: t }, 'admin'); await H.regLoad(); return { ok: true }; } catch (e) { return { error: e.message }; } }
    const c = regOf(S).corr.find(x => x.id === id); if (!c || c.status !== 'open') return { error: 'That request is already decided.' }; const ref = regOf(S).list.find(e => e.n === c.ref);
    if (ok && c.want && ref) { const a = HR.hrOf(S).att.find(x => x.id === ref.att); if (a) { if (ref.type === 'in') { if (a.out != null && a.out < c.want) return { error: 'That time is after the clock-out.' }; set(s => ({ ...s, hr: { ...HR.hrOf(s), att: HR.hrOf(s).att.map(x => (x.id === a.id ? { ...x, in: c.want, edited: true, note: t } : x)) } })); } else if (ref.type === 'out') { if (c.want < a.in) return { error: 'That time is before the clock-in.' }; set(s => ({ ...s, hr: { ...HR.hrOf(s), att: HR.hrOf(s).att.map(x => (x.id === a.id ? { ...x, out: c.want, edited: true, note: t } : x)) } })); } } }
    putReg(r => { const list = ok ? [...r.list, AR.next(r.list, { key: c.key, type: 'amend', at: Date.now(), att: ref && ref.att, ref: c.ref, by: S.session.email || '', note: t, data: { id: c.id, from: ref && ref.at, to: c.want || null } })] : r.list; return { ...r, list, corr: r.corr.map(x => (x.id === id ? { ...x, status: ok ? 'approved' : 'declined', by2: S.session.email || '', at2: Date.now(), note2: t } : x)) }; }, 'hr.attendance.' + (ok ? 'approved' : 'declined'), c.key, c.id + ' ' + t); return { ok: true };
  };
}
