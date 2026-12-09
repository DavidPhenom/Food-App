/* Road route between two points. If ROUTING_URL points at an OSRM-compatible service, the road distance and time come from it.
   If it is not set, or does not answer in time, the answer is a labelled estimate (straight line x 1.3 for roads, 22 km/h) and never claims to be a route. */
const R = 6371, rad = x => x * Math.PI / 180;
export const straightKm = (a, b) => { const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng), h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
export const estimate = (a, b) => { const km = +(straightKm(a, b) * 1.3).toFixed(1); return { km, mins: Math.max(1, Math.round(km / 22 * 60 + 2)), source: 'estimate' }; };
let fetchImpl = (...x) => fetch(...x); export const useFetch = f => { fetchImpl = f; };
const cache = new Map();
export async function roadRoute(a, b, { url = process.env.ROUTING_URL, timeoutMs = 2500 } = {}) {
  const ok = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180; if (!ok(a) || !ok(b)) return null;
  if (!url) return estimate(a, b);
  const key = [a.lat, a.lng, b.lat, b.lng].map(v => v.toFixed(3)).join(','), hit = cache.get(key); if (hit && Date.now() - hit.at < 300000) return hit.v;
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeoutMs);
    const r = await fetchImpl(`${url.replace(/\/$/, '')}/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false`, { signal: ctl.signal }); clearTimeout(t);
    const j = await r.json(), rt = j && j.routes && j.routes[0]; if (!r.ok || !rt || !(rt.distance >= 0)) throw new Error('no route');
    const v = { km: +(rt.distance / 1000).toFixed(1), mins: Math.max(1, Math.round(rt.duration / 60 + 2)), source: 'road' }; cache.set(key, { at: Date.now(), v }); if (cache.size > 500) cache.clear(); return v;
  } catch (e) { return { ...estimate(a, b), note: 'The routing service did not answer, so this is an estimate.' }; }
}
