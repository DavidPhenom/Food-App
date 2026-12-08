/* One case record that support, dispatch, operations, finance, trust and food safety all work on.
   The complaint is recorded once. Each department gets a step with its own owner and outcome. */
export const DEPTS = {
  support: { label: 'Customer support', does: 'Receives and records the complaint', perm: 'cases' },
  dispatch: { label: 'Dispatch', does: 'Checks the courier’s location and handover', perm: 'cases' },
  ops: { label: 'Operations', does: 'Finds out why the delivery or order failed', perm: 'cases' },
  finance: { label: 'Finance', does: 'Handles any eligible refund', perm: 'cases' },
  trust: { label: 'Trust and safety', does: 'Looks at suspected fraud or misconduct', perm: 'cases' },
  foodsafety: { label: 'Food safety', does: 'Investigates a food safety concern', perm: 'cases' },
};
export const KINDS = { missing: 'Order did not arrive', wrong: 'Missing or wrong items', quality: 'Food quality', safety: 'Food safety or allergy', courier: 'Courier conduct', payment: 'Payment or refund', fraud: 'Suspected fraud', other: 'Other' };
/* which departments a kind of case normally involves: a starting suggestion, editable per case */
export const SUGGEST = { missing: ['dispatch', 'ops', 'finance'], wrong: ['ops', 'finance'], quality: ['ops'], safety: ['foodsafety', 'ops'], courier: ['dispatch', 'trust'], payment: ['finance'], fraud: ['trust'], other: [] };
export const defCases = () => ({ n: 0, list: [] });
export const casesOf = s => s.cases || defCases();
export const openSteps = c => c.steps.filter(x => x.status !== 'done');
export const ageH = (c, now = Date.now()) => Math.round((now - c.opened) / 36e5);

/* Fifteen complaint categories (a case also keeps its working kind above), a priority, and a customer satisfaction score recorded after closing. */
export const CATEGORIES = { late: 'Late delivery', notarrived: 'Order did not arrive', missing: 'Missing items', wrongitem: 'Wrong items', quality: 'Food quality', temperature: 'Food arrived cold', safety: 'Food safety concern', allergy: 'Allergy problem', packaging: 'Damaged packaging', courier: 'Courier behaviour', restaurant: 'Restaurant behaviour', payment: 'Payment problem', refund: 'Refund request', app: 'App problem', other: 'Something else' };
export const PRIORITY = { low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent' };
export const firstResponseMin = c => (c.firstResponse ? Math.max(0, Math.round((c.firstResponse - c.opened) / 60000)) : null);
export const satisfaction = list => { const r = list.filter(c => c.csat && c.csat.score); return { n: r.length, avg: r.length ? Math.round(r.reduce((t, c) => t + c.csat.score, 0) / r.length * 10) / 10 : null }; };

/* ---- parties, contact log and one timeline for every step anyone took ---- */
export const CHANNELS = { inapp: 'In the app', phone: 'Phone call', sms: 'SMS', whatsapp: 'WhatsApp', email: 'Email' };
export const OUTCOMES = { reached: 'Spoke to them', no_answer: 'No answer', busy: 'Line busy', voicemail: 'Left a voicemail', wrong: 'Wrong number', refused: 'Would not talk' };
export const PARTY_ROLES = { customer: 'Customer', chef: 'Chef', courier: 'Courier', restaurant: 'Restaurant', caterer: 'Caterer', other: 'Other' };
/* the role names the in-app message system uses */
export const APP_ROLE = { customer: 'customer', chef: 'chef', courier: 'courier', restaurant: 'restaurant', caterer: 'caterer' };
const idsIn = t => String(t || '').match(/\b(?:FV-[A-Z]?\d+(?:-\d+)?|HC-\d+|CT-\d+)\b/gi) || [];
/* Finds the orders and bookings named in free text and lists the people on them, so nobody retypes who was involved. */
export function partiesFrom(s, text) {
  const links = [], parties = [], add = (role, name, ref, phone) => { if (name && !parties.some(p => p.role === role && p.name === name)) parties.push({ role, name: String(name), ref: ref || '', phone: phone || '' }); };
  const seen = new Set(), tryOrder = o => { if (!o || seen.has('o' + o.id)) return; seen.add('o' + o.id); links.push({ module: 'orders', ref: o.id });
    if (o.kind !== 'chef') add('customer', o.cust || (s.user && s.user.name), o.id, s.user && s.user.phone); const rest = (s.restaurants || []).find(r => r.id === o.rest); if (o.kind !== 'chef' && o.rest) add('restaurant', (rest && rest.name) || o.restName || o.rest, o.rest);
    if (o.courier && (o.courier.name || o.courier.id)) add('courier', o.courier.name || o.courier.id, o.courier.id, o.courier.phone); };
  for (const id of idsIn(text)) { const k = id.toLowerCase(), o = (s.orders || []).find(x => String(x.id).toLowerCase() === k), b = (s.bookings || []).find(x => String(x.id).toLowerCase() === k);
    if (o) tryOrder(o);
    if (b && !seen.has('b' + b.id)) { seen.add('b' + b.id); links.push({ module: 'bookings', ref: b.id }); add('customer', b.alias || (s.user && s.user.name), b.id, s.user && s.user.phone);
      const ch = (s.chefs || []).find(c => c.id === b.chefId); if (ch) add('chef', ch.name, ch.id); const ca = (s.caterers || []).find(c => c.id === b.catererId); if (ca) add('caterer', ca.name, ca.id); if (b.orderId) tryOrder((s.orders || []).find(x => x.id === b.orderId)); } }
  return { links, parties };
}
/* One list, oldest first, of everything done on a case: by staff, by the people involved, and by the linked order or booking. */
export function timelineOf(s, c) {
  const ev = [], push = (at, who, kind, text, x) => { if (at) ev.push({ at, who: who || '', kind, text: String(text || ''), ...(x || {}) }); };
  push(c.opened, c.by, 'system', 'Case opened: ' + c.summary);
  (c.log || []).forEach(x => push(x.at, x.by, x.kind, x.text || '', { dir: x.dir, party: x.party, channel: x.channel, outcome: x.outcome, mins: x.mins, key: x.id, files: x.files }));
  (c.notes || []).forEach(n => push(n.at, n.by, 'note', n.text, { dir: 'internal' }));
  (c.steps || []).forEach(x => { if (x.at) push(x.at, x.owner, 'step', ((DEPTS[x.dept] || {}).label || x.dept) + ' finished: ' + x.note); });
  if (c.closed) push(c.closed.at, c.closed.by, 'system', 'Case closed: ' + c.closed.reason);
  (((s.admin || {}).msgs) || []).filter(m => m.ref === c.id).forEach(m => push(m.ts, m.dir === 'in' ? (m.label || m.role) : m.by, 'message', m.text, { dir: m.dir, party: m.role, channel: 'inapp', key: m.id }));
  for (const l of c.links || []) {
    const o = l.module === 'orders' && (s.orders || []).find(x => x.id === l.ref), b = l.module === 'bookings' && (s.bookings || []).find(x => x.id === l.ref);
    if (o) { (o.log || []).forEach(e => push(e.ts || e.at, 'order ' + o.id + (e.by ? ' · ' + e.by : ''), 'order', e.what || e.text));
      [['t0', 'Order placed'], ['tReady', 'Meal ready'], ['tPick', 'Picked up by the courier'], ['tArrive', 'Courier arrived'], ['tDone', 'Delivered']].forEach(([k, t]) => { if (o[k] && !(o.log || []).length) push(o[k], 'order ' + o.id, 'order', t); }); }
    if (b) (b.ledger || []).filter(e => !['CHECK', 'MESSAGE'].includes(e.type)).forEach(e => push(e.ts, (e.actor || '') + ' · booking ' + b.id, 'order', String(e.type).replace(/_/g, ' ').toLowerCase()));
  }
  return ev.sort((a, b) => a.at - b.at);
}
/* per person: when we last tried them, how, and whether they have been heard from */
export function contactState(s, c) {
  const tl = timelineOf(s, c);
  return (c.parties || []).map(p => { const mine = tl.filter(e => e.party === p.role || (e.party && e.party === p.name)), out = mine.filter(e => e.dir === 'out' || e.kind === 'call'), inn = mine.filter(e => e.dir === 'in' || (e.kind === 'call' && e.outcome === 'reached'));
    return { ...p, tries: out.length, lastTry: out.length ? out[out.length - 1].at : null, lastHeard: inn.length ? inn[inn.length - 1].at : null, heard: inn.length > 0 }; });
}
