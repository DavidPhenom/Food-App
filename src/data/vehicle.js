/* Which vehicle a delivery needs, and which riders may see and take it.
   A kitchen or chef names the SMALLEST vehicle that can carry the food. A rider on that vehicle or a bigger one can take the job; a rider on a
   smaller one never sees it and is never offered it. The server enforces this; the screens only show it. Pure functions, shared by server and app. */
export const NEEDS = ['Any', 'Motorbike', 'Tricycle', 'Car'];
const RANK = { Any: 0, Bicycle: 1, Motorbike: 2, Tricycle: 3, Car: 4 };
export const NEED_TEXT = { Any: 'Any rider, even on a bicycle', Motorbike: 'Motorbike, tricycle or car', Tricycle: 'Tricycle or car', Car: 'Car only' };
/* how many portions or items each size can usually carry safely; the kitchen can always choose differently */
export const LIMITS = { Any: 4, Motorbike: 12, Tricycle: 30 };
export const isNeed = v => NEEDS.includes(v);
/* a rider who has not said what they ride is treated as a motorbike rider, as the rate card does */
export const rankOf = v => (RANK[v] != null && v !== 'Any' ? RANK[v] : 2);
export const needOf = o => (o && isNeed(o.vehicleNeed) ? o.vehicleNeed : 'Any');
export const canCarry = (vehicle, need) => (isNeed(need) ? rankOf(vehicle) >= RANK[need] : true);
/* the limits an admin may change: how many items each size usually carries. Always whole numbers, rising, within 1 to 200 */
export const checkLimits = l => { const a = Math.floor(Number(l && l.Any)), m = Math.floor(Number(l && l.Motorbike)), t = Math.floor(Number(l && l.Tricycle)); if (![a, m, t].every(n => n >= 1 && n <= 200)) return { error: 'Each limit must be a whole number from 1 to 200.' }; if (!(a < m && m < t)) return { error: 'Each bigger vehicle must carry more than the one before it.' }; return { limits: { Any: a, Motorbike: m, Tricycle: t } }; };
export const limitsOf = cfg => { const r = checkLimits(cfg && cfg.vehLimits); return r.limits || LIMITS; };
export const suggestNeed = (units, lim = LIMITS) => { const n = Math.max(0, Math.floor(Number(units) || 0)); return n <= lim.Any ? 'Any' : n <= lim.Motorbike ? 'Motorbike' : n <= lim.Tricycle ? 'Tricycle' : 'Car'; };
export const unitsOf = items => (items || []).reduce((t, i) => t + Math.max(1, Math.floor(Number(i && i.q) || 1)), 0);
/* the plain reason a rider cannot take it, or '' */
export const whyNot = (vehicle, need) => (canCarry(vehicle, need) ? '' : `This order needs ${NEED_TEXT[need].toLowerCase()}.`);
