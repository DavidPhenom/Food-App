// @ts-nocheck  (shared with the browser build; object shapes are built up step by step, so the server type gate skips this file)
/* Distances and time windows. Straight-line distance from two GPS points (haversine); it is an estimate, not road routing. */
export const rad = d => d * Math.PI / 180;
export const km = (a, b) => { if (!a || !b) return null; const la1 = Number(a.lat), lo1 = Number(a.lng), la2 = Number(b.lat), lo2 = Number(b.lng); if (![la1, lo1, la2, lo2].every(isFinite)) return null; const h = Math.sin(rad(la2 - la1) / 2) ** 2 + Math.cos(rad(la1)) * Math.cos(rad(la2)) * Math.sin(rad(lo2 - lo1) / 2) ** 2; return +(2 * 6371 * Math.asin(Math.sqrt(h))).toFixed(2); };
export const hhmm = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
/* inside a window like 17:00 to 20:00; a window that crosses midnight (22:00 to 02:00) also works */
export const inWindow = (from, to, d = new Date()) => { if (!from || !to) return false; const n = hhmm(d); return from <= to ? n >= from && n < to : n >= from || n < to; };
export const gpsOk = (la, lo) => isFinite(la) && isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180 && !(la === 0 && lo === 0);
export const mapLink = p => p ? 'https://www.openstreetmap.org/?mlat=' + p.lat + '&mlon=' + p.lng + '#map=17/' + p.lat + '/' + p.lng : '';

/* How far a reported position can be believed. A phone can fake its GPS and this runs where we cannot see the phone, so these are warning signs, never proof.
   noacc: no accuracy figure, or an exact 0-1 m one. round: coordinates typed by hand (no real decimals). stale: reading is old or from the future.
   jump: moved faster than a road vehicle could since the last report. frozen: the same point, to the metre, again and again while on shift. */
export const FLAG_TEXT = { noacc: 'no believable accuracy figure', round: 'coordinates look typed in', stale: 'reading is old or from the future', jump: 'moved impossibly fast', frozen: 'same exact point repeated' };
export const trust = (pos, o = {}) => {
  const now = o.now || Date.now(), f = [], acc = Number(pos && pos.acc), la = Number(pos && pos.lat), lo = Number(pos && pos.lng), r3 = x => Math.abs(x * 1000 - Math.round(x * 1000)) < 1e-7;
  if (!(acc >= 1)) f.push('noacc');
  if (r3(la) && r3(lo)) f.push('round');
  if (pos && pos.ts) { const age = now - Number(pos.ts); if (age > 120000 || age < -30000) f.push('stale'); }
  const p = o.prev; if (p && p.ts && now - p.ts >= 0 && now - p.ts < 3600e3) { const dk = km(p, { lat: la, lng: lo }), h = Math.max(1000, now - p.ts) / 3600e3; if (dk > 0.3 && dk / h > 180) f.push('jump'); if (dk === 0 && Number(p.acc) === acc && (p.same || 0) >= 9) f.push('frozen'); }
  return f;
};
export const flagLine = f => (f || []).map(x => FLAG_TEXT[x] || x).join(', ');

/* On-site code. A code that changes every minute and is shown only on a screen at the restaurant, so a person must see the screen to sign in.
   It makes a faked GPS point not enough on its own. It does not stop someone photographing the screen and sending the code to a friend. */
export const siteCodeLocal = (seed, now = Date.now()) => { let h = 2166136261; const t = String(seed) + ':' + Math.floor(now / 60000); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return String(h % 1e6).padStart(6, '0'); };
export const siteCodeOkLocal = (seed, code, now = Date.now()) => String(code || '').trim().length === 6 && [0, 1].some(k => siteCodeLocal(seed, now - k * 60000) === String(code).trim());

/* ---------- where an address is ----------
   A customer can have food sent to someone else, so the address typed (or pasted) is the one that is charged for. The best point is an exact one:
   the phone's position when standing there, or a map link or coordinates pasted from a map app. Without one, the area named in the address gives a
   guide point so the price still follows the address; it is marked as an area guess until an exact point is set. */
export const AREAS = [
  ['victoria island', 6.4281, 3.4219], ['lekki phase 1', 6.4474, 3.4723], ['lekki phase one', 6.4474, 3.4723], ['lekki', 6.4474, 3.4723], ['ikoyi', 6.4549, 3.4246], ['banana island', 6.4610, 3.4380], ['oniru', 6.4280, 3.4540],
  ['chevron', 6.4410, 3.5340], ['osapa', 6.4440, 3.5030], ['ajah', 6.4698, 3.5852], ['sangotedo', 6.4700, 3.6400], ['epe', 6.5841, 3.9833], ['surulere', 6.5000, 3.3500], ['yaba', 6.5095, 3.3711], ['ebute metta', 6.4833, 3.3833],
  ['lagos island', 6.4531, 3.3958], ['obalende', 6.4500, 3.4000], ['marina', 6.4500, 3.3900], ['apapa', 6.4489, 3.3589], ['festac', 6.4667, 3.2833], ['badagry', 6.4150, 2.8810], ['mushin', 6.5333, 3.3500], ['isolo', 6.5333, 3.3167],
  ['oshodi', 6.5549, 3.3489], ['ilupeju', 6.5560, 3.3560], ['anthony', 6.5583, 3.3730], ['maryland', 6.5667, 3.3667], ['gbagada', 6.5527, 3.3866], ['ojota', 6.5833, 3.3833], ['ketu', 6.5920, 3.3870], ['ikeja', 6.6018, 3.3515],
  ['opebi', 6.5970, 3.3560], ['alausa', 6.6070, 3.3570], ['ogba', 6.6300, 3.3380], ['berger', 6.6377, 3.3600], ['ojodu', 6.6430, 3.3650], ['magodo', 6.6217, 3.3897], ['agege', 6.6167, 3.3167], ['ikorodu', 6.6194, 3.5105],
];
/* the longest area name found in the address text, so "Lekki Phase 1" wins over "Lekki" */
export const areaPoint = line => { const t = ' ' + String(line || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ') + ' '; let best = null; for (const [n, la, lo] of AREAS) if (t.includes(' ' + n + ' ') && (!best || n.length > best.n.length)) best = { n, lat: la, lng: lo }; return best ? { lat: best.lat, lng: best.lng, area: best.n.replace(/\b\w/g, c => c.toUpperCase()) } : null; };
/* the point an address is charged from: its own exact point, else the area guess */
export const pointOf = addr => { if (!addr) return null; const la = Number(addr.lat), lo = Number(addr.lng); if (addr.lat !== '' && addr.lat != null && gpsOk(la, lo)) return { lat: la, lng: lo, exact: true }; const a = areaPoint(addr.line); return a ? { lat: a.lat, lng: a.lng, exact: false, area: a.area } : null; };
/* a kitchen's point: its own saved one, else a guide from the area in its description */
export const kitchenPoint = k => { if (!k) return null; const la = Number(k.lat), lo = Number(k.lng); if (k.lat !== '' && k.lat != null && gpsOk(la, lo)) return { lat: la, lng: lo, exact: true }; const a = areaPoint(k.where); return a ? { lat: a.lat, lng: a.lng, exact: false, area: a.n } : null; };
/* coordinates from whatever a map app gives: "6.4474, 3.4723", a Google Maps link (@lat,lng or !3d..!4d.. or ?q=), an OpenStreetMap link (mlat/mlon or #map=z/lat/lon) */
export const parseMapPoint = text => {
  const t = decodeURIComponent(String(text || '').trim()), num = '(-?\\d{1,3}\\.\\d{2,})', pats = [new RegExp('!3d' + num + '!4d' + num), new RegExp('@' + num + ',' + num), new RegExp('[?&](?:q|ll|query|destination)=' + num + '[ ,+]+' + num), new RegExp('mlat=' + num + '&mlon=' + num), new RegExp('#map=\\d+/' + num + '/' + num), new RegExp('^\\s*' + num + '\\s*[,;\\s]\\s*' + num + '\\s*$')];
  for (const r of pats) { const m = t.match(r); if (m && gpsOk(+m[1], +m[2])) return { lat: +(+m[1]).toFixed(5), lng: +(+m[2]).toFixed(5) }; }
  return null;
};
