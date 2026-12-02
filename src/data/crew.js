/* Crew: the helpers on a caterer's events, with their own login. Pure rules; the store applies them. */
export const VIS = { team: 'Everyone on this event', head: 'Head chef and owner only', person: 'One person' };
export const rosterIds = d => (d.staff || []).map(x => x.id);
export const heads = team => (team || []).filter(m => m.head === true);
/* who may read a message: viewer = { id: member id or 'owner', head } */
export const canSeeMsg = (m, v, d) => {
  if (v.id === 'owner' || m.from.id === v.id) return true;
  if (m.vis === 'team') return rosterIds(d).includes(v.id);
  if (m.vis === 'head') return !!v.head;
  if (m.vis === 'person') return m.to === v.id;
  return false;
};
export const quotaOf = (d, id) => ((d.quota || {})[id]) || { target: 0, done: 0 };
export const quotaTotals = d => Object.values(d.quota || {}).reduce((t, q) => ({ target: t.target + (q.target || 0), done: t.done + (q.done || 0) }), { target: 0, done: 0 });
export const phoneOk = p => /^\+?[\d][\d\s-]{6,17}$/.test(String(p || '').trim());
export const telHref = p => 'tel:' + String(p).replace(/[^\d+]/g, '');
export const MSG_MAX = 400;
