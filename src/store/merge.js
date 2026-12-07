import { S, set } from './core';
import { admLog } from './selectors';
import { DENY, allow } from './gov';
import { A } from './actions';
import { srvOn, tokenOf, req } from './server';
import * as DP from '../data/dupes';

/* Merging two accounts of one customer. One admin proposes with a reason; a different admin approves; the old account is closed and its orders, wallet and points move to the one kept.
   On the live server the server does the move; in the local demo only orders and consent are relabelled. */
const live = () => srvOn() && !!tokenOf('admin');
const people = s => (s.accounts || []).filter(a => a.role === 'customer' && !a.mergedInto).map(a => ({ id: a.email, name: a.name, email: a.email, phone: a.phone || '' }));
const cache = (patch) => set(s => ({ ...s, admin: { ...s.admin, mergeCache: { ...(s.admin.mergeCache || {}), ...patch } } }));
export function install_merge() {
  A.merge = {
    load: async () => { if (live()) { try { const r = await req('GET', '/admin/duplicates', null, 'admin'); cache({ groups: r.groups, merges: r.merges, live: true }); } catch (e) { return { error: e.message }; } return { ok: true }; } cache({ live: false }); return { ok: true }; },
    groups: () => (live() && S.admin.mergeCache && S.admin.mergeCache.live ? S.admin.mergeCache.groups || [] : DP.groups(people(S))),
    list: () => (live() && S.admin.mergeCache && S.admin.mergeCache.live ? S.admin.mergeCache.merges || [] : S.admin.merges || []),
    propose: async (primary, secondary, reason) => {
      if (!allow('resolve') && !allow('*')) return DENY; if (String(reason || '').trim().length < 8) return { error: 'Say why these are the same person (at least 8 characters).' };
      if (live()) { try { await req('POST', '/admin/merges', { primary, secondary, reason: String(reason).trim() }, 'admin'); await A.merge.load(); return { ok: true }; } catch (e) { return { error: e.message }; } }
      const a = (S.accounts || []).find(x => x.email === primary), b = (S.accounts || []).find(x => x.email === secondary), e = DP.mergeCheck(a && { id: a.email, mergedInto: a.mergedInto }, b && { id: b.email, mergedInto: b.mergedInto }, S.admin.merges || []); if (e) return { error: e };
      const m = { id: 'MG-' + ((S.admin.merges || []).length + 1), primary, secondary, names: [a.name, b.name], reason: String(reason).trim(), by: S.session.email, at: Date.now(), status: 'pending' };
      set(s => admLog({ ...s, admin: { ...s.admin, merges: [m, ...(s.admin.merges || [])] } }, 'merge.propose', primary + ' <- ' + secondary, m.reason)); return { ok: true };
    },
    approve: async id => {
      if (!allow('*')) return DENY; const m = A.merge.list().find(x => x.id === id); if (!m || m.status !== 'pending') return { error: 'No waiting merge with that ID.' }; if (m.by === S.session.email) return { error: 'A different admin must approve a merge you proposed.' };
      if (live()) { try { await req('POST', `/admin/merges/${id}/approve`, {}, 'admin'); await A.merge.load(); return { ok: true }; } catch (e) { return { error: e.message }; } }
      const a = (S.accounts || []).find(x => x.email === m.primary), b = (S.accounts || []).find(x => x.email === m.secondary); if (!a || !b) return { error: 'Account not found.' };
      set(s => admLog({ ...s, orders: s.orders.map(o => (o.cust === b.name ? { ...o, cust: a.name, mergedFrom: b.email } : o)), accounts: s.accounts.map(x => (x.email === b.email ? { ...x, mergedInto: a.email, revoked: true, disabled: true } : x)), consents: (() => { const c = { ...(s.consents || {}) }; if (c[b.name] && !c[a.name]) c[a.name] = c[b.name]; delete c[b.name]; return c; })(), admin: { ...s.admin, merges: (s.admin.merges || []).map(x => (x.id === id ? { ...x, status: 'done', decidedBy: s.session.email, decidedAt: Date.now() } : x)) } }, 'merge.approve', m.primary + ' <- ' + m.secondary, id)); return { ok: true };
    },
    reject: async (id, why) => {
      if (!allow('resolve') && !allow('*')) return DENY; if (String(why || '').trim().length < 4) return { error: 'Say why.' };
      if (live()) { try { await req('POST', `/admin/merges/${id}/reject`, { why: String(why).trim() }, 'admin'); await A.merge.load(); return { ok: true }; } catch (e) { return { error: e.message }; } }
      set(s => admLog({ ...s, admin: { ...s.admin, merges: (s.admin.merges || []).map(x => (x.id === id && x.status === 'pending' ? { ...x, status: 'rejected', decidedBy: s.session.email, why: String(why).trim() } : x)) } }, 'merge.reject', id, String(why).trim())); return { ok: true };
    },
  };
}
