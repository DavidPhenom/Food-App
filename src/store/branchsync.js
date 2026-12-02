import * as OP from '../data/opsrec';
import { S, set } from './core';
import { A } from './actions';
import { srvOn, tokenOf, req, extraSync } from './server';

/* Branch records on the live server. The restaurant's own branch changes are sent to the server (a new one waits for
   FoodVerse); the server copy decides the status, so a pause or approval on one device shows on every device. */
const live = role => srvOn() && !!tokenOf(role);
const rid = () => (S.rest && S.rest.id) || 'royal';
const getOps = () => A.ops;
const pull = async role => {
  if (!live(role) || !(S.srv && S.srv.on)) return; const id = rid();
  const r = await req('GET', '/branches?rest=' + encodeURIComponent(id), null, role); const sv = (r && r.branches) || []; if (!sv.length) return;
  set(s => { const O = OP.opsOf(s), rec = OP.restRec(s, id); let list = rec.branches.slice();
    for (const b of sv) { const i = list.findIndex(x => x.srvId === b.id || (!x.srvId && x.name === b.name)); const up = { srvId: b.id, name: b.name, addr: b.addr, ...(b.lat != null ? { lat: String(b.lat), lng: String(b.lng) } : {}), status: b.status, statusWhy: b.why || '' };
      if (i >= 0) list[i] = { ...list[i], ...up }; else list.push({ id: OP.branchId(id, list.length + 1), ...up, by: b.by, at: b.at }); }
    return { ...s, restOps: { n: O.n, rest: { ...O.rest, [id]: { ...rec, branches: list } }, dish: O.dish } }; });
};
export function install_branchsync() {
  extraSync.push(pull);
  const o = A.ops; if (!o) return;
  const save = o.saveOwnBranch; o.saveOwnBranch = (bid, patch) => {
    const r = save(bid, patch); if (r && r.error) return r; if (!live('restaurant')) return r;
    const rec = OP.restRec(S, rid()), b = bid ? rec.branches.find(x => x.id === bid) : rec.branches[rec.branches.length - 1];
    if (b && !b.srvId) { Promise.resolve(req('POST', '/branches', { name: b.name, addr: b.addr, lat: b.lat ? Number(b.lat) : null, lng: b.lng ? Number(b.lng) : null, phone: b.phone }, 'restaurant')).then(x => { if (x && x.branch) set(s => { const O = OP.opsOf(s), rc = OP.restRec(s, rid()); return { ...s, restOps: { n: O.n, rest: { ...O.rest, [rid()]: { ...rc, branches: rc.branches.map(y => (y.id === b.id ? { ...y, srvId: x.branch.id } : y)) } }, dish: O.dish } }; }); }).catch(() => {});
    }
    return r; };
  const st = o.setBranchStatus; o.setBranchStatus = (restId, id, status, reason) => {
    const r = st(restId, id, status, reason); if (r && r.error) return r; const role = S.session.role === 'restaurant' ? 'restaurant' : 'admin';
    if (live(role)) { const b = OP.branchesOf(S, restId).find(x => x.id === id); if (b && b.srvId) Promise.resolve(req('POST', '/branches/' + b.srvId + '/status', { status, reason: reason || '' }, role)).catch(() => {}); }
    return r; };
}
