/* Places from largest to smallest, set by an admin (for example State, District, Area). Restaurants and riders are placed in them, and
   a waiting order can be offered to riders at whatever level the admin chooses: the same Area, widening to the same District, then State, then anywhere.
   This is grouping by place name, not map distance: nothing is measured, so it never pretends to know kilometres. */
export const MAX_LEVELS = 6, MAX_PLACES = 300;
export const defZones = () => ({ levels: ['State', 'District', 'Area'], places: [
  { id: 'Z1', name: 'Lagos', level: 0, parent: null }, { id: 'Z2', name: 'Lagos Island', level: 1, parent: 'Z1' }, { id: 'Z3', name: 'Lagos Mainland', level: 1, parent: 'Z1' },
  { id: 'Z4', name: 'Victoria Island', level: 2, parent: 'Z2' }, { id: 'Z5', name: 'Ikoyi', level: 2, parent: 'Z2' }, { id: 'Z6', name: 'Lekki Phase 1', level: 2, parent: 'Z2' }, { id: 'Z7', name: 'Yaba', level: 2, parent: 'Z3' }, { id: 'Z8', name: 'Ikeja', level: 2, parent: 'Z3' }], rest: {}, rider: {}, n: 8 });
export const zonesOf = s => (s.admin && s.admin.zones) || defZones();
const byId = (Z, id) => Z.places.find(p => p.id === id) || null;
/* root to the place, as ids */
export function path(Z, id) { const out = []; let p = byId(Z, id), g = 0; while (p && g++ < 10) { out.unshift(p.id); p = p.parent ? byId(Z, p.parent) : null; } return out; }
/* how many levels two places share, counted from the largest (0 = nothing in common) */
export function shared(Z, a, b) { if (!a || !b) return 0; const x = path(Z, a), y = path(Z, b); let i = 0; while (i < x.length && i < y.length && x[i] === y[i]) i++; return i; }
export const nameOf = (Z, id) => (byId(Z, id) || {}).name || '';
export const labelOf = (Z, id) => path(Z, id).map(i => nameOf(Z, i)).join(' › ');
/* where a restaurant is: the admin's choice, else the place whose name matches the restaurant's area */
export function restPlace(Z, r) { if (!r) return null; if (Z.rest[r.id] && byId(Z, Z.rest[r.id])) return Z.rest[r.id]; const a = String(r.area || '').trim().toLowerCase(); const hit = a && Z.places.filter(p => p.name.toLowerCase() === a).sort((p, q) => q.level - p.level)[0]; return hit ? hit.id : null; }
export const riderPlace = (Z, name) => (Z.rider[name] && byId(Z, Z.rider[name]) ? Z.rider[name] : null);
/* the choices, smallest grouping first: k = levels that must be shared */
export const choices = Z => [...Z.levels.map((l, i) => ({ k: Z.levels.length - i, label: 'Same ' + Z.levels[Z.levels.length - 1 - i] })), { k: 0, label: 'Anywhere' }];
/* riders eligible at k shared levels, each with how close they are (0 to 1) */
export function eligible(Z, pickup, riders, k) {
  const depth = Z.levels.length;
  return riders.map(r => { const at = riderPlace(Z, r.name), sh = shared(Z, pickup, at); return { ...r, zone: at, shared: sh, near: pickup && at ? sh / Math.max(1, path(Z, pickup).length || depth) : null, where: !pickup ? 'Restaurant has no place set' : !at ? 'No place set' : labelOf(Z, at) }; }).filter(r => (k === 0 ? true : r.shared >= k));
}
/* Auto: the smallest grouping that has at least one rider, widening step by step */
export function autoLevel(Z, pickup, riders) { for (const c of choices(Z)) { if (eligible(Z, pickup, riders, c.k).length) return c.k; } return 0; }
export function checkName(Z, name, parent, self) { const n = String(name || '').trim(); if (n.length < 2 || n.length > 40) return 'Use 2 to 40 characters.'; if (Z.places.some(p => p.id !== self && p.parent === (parent || null) && p.name.toLowerCase() === n.toLowerCase())) return 'That name is already used there.'; return ''; }
