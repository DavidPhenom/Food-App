import { km } from './geo.js';
/* How long a courier would take to reach a restaurant. This is an estimate from straight-line distance, not a route:
   distance x 1.3 for roads, an average of 22 km/h for a motorbike in traffic, and 2 minutes for the courier to accept and set off.
   Couriers already on a delivery are left out. The estimate says nothing about whether a courier will accept the job. */
export const ROAD = 1.3, SPEED = 22, SETUP = 2;
export const minsFor = d => Math.max(1, Math.round((d * ROAD / SPEED) * 60 + SETUP));
export const courierEta = (spot, riders) => {
  const online = (riders || []).length, free = (riders || []).filter(r => !r.busy);
  if (!spot || !Number.isFinite(spot.lat) || !Number.isFinite(spot.lng)) return { online, available: free.length, nearest: null, mins: null, hasSpot: false };
  const ranked = free.filter(r => Number.isFinite(r.lat) && Number.isFinite(r.lng)).map(r => ({ km: +km(spot, r).toFixed(1), mins: 0 })).sort((a, b) => a.km - b.km);
  ranked.forEach(r => { r.mins = minsFor(r.km); });
  return { online, available: free.length, nearest: ranked[0] || null, mins: ranked[0] ? ranked[0].mins : null, hasSpot: true, within5: ranked.filter(r => r.km <= 5).length };
};
export const etaText = e => {
  if (!e) return '';
  if (!e.online) return 'No courier is online right now. A delivery may wait a long time. You could offer pickup instead.';
  if (!e.available) return `${e.online} courier${e.online === 1 ? ' is' : 's are'} online but all are on a delivery. Expect a wait.`;
  if (!e.hasSpot) return `${e.available} courier${e.available === 1 ? '' : 's'} free. Set your restaurant location in Settings to see how long one would take.`;
  if (!e.nearest) return `${e.available} courier${e.available === 1 ? '' : 's'} free, but none has shared a position yet.`;
  return `About ${e.mins} min for the nearest free courier (${e.nearest.km} km away). ${e.available} free, ${e.online} online.`;
};
