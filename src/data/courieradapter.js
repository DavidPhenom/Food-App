/* The one set of delivery statuses every courier source maps onto, and the small contract an outside courier company's connector must keep.
   FoodVerse riders and fleet riders already produce these. A connector for an outside company (each has its own contract and API keys, which you must obtain)
   only has to translate that company's events into these, so dispatch, pay, tracing and the customer screens do not change. */
export const STATUSES = ['UNASSIGNED', 'OFFERED', 'ACCEPTED', 'ARRIVED_AT_PICKUP', 'PICKED_UP', 'EN_ROUTE', 'ARRIVED_AT_CUSTOMER', 'DELIVERED'];
export const ENDINGS = ['FAILED', 'CANCELLED'];
export const LABEL = { UNASSIGNED: 'Waiting for a rider', OFFERED: 'Offered to a rider', ACCEPTED: 'Rider on the way to the restaurant', ARRIVED_AT_PICKUP: 'Rider at the restaurant', PICKED_UP: 'Picked up', EN_ROUTE: 'On the way to the customer', ARRIVED_AT_CUSTOMER: 'At the customer’s door', DELIVERED: 'Delivered', FAILED: 'Failed', CANCELLED: 'Cancelled' };
/* the standard status of one of our own orders */
export function statusOf(o) {
  if (!o) return null; if (o.status === 'delivered') return 'DELIVERED'; if (o.status === 'cancelled') return 'CANCELLED'; if (o.failed || o.status === 'failed') return 'FAILED';
  if (!o.courier) return ['prep', 'ready'].includes(o.status) ? (o.offeredTo ? 'OFFERED' : 'UNASSIGNED') : null;
  if (o.status === 'pickedup') return o.cstep >= 3 || o.tNear ? 'ARRIVED_AT_CUSTOMER' : 'EN_ROUTE';
  return o.tArrive ? 'ARRIVED_AT_PICKUP' : 'ACCEPTED';
}
/* what every connector must provide; used to check a connector before it is switched on */
export const CONTRACT = ['quote(order)', 'dispatch(order)', 'cancel(deliveryId)', 'track(deliveryId)', 'handleEvent(payload)'];
export const checkAdapter = a => { const miss = ['name', ...CONTRACT.map(c => c.split('(')[0])].filter(k => (k === 'name' ? !a || typeof a.name !== 'string' : !a || typeof a[k] !== (k === 'name' ? 'string' : 'function'))); return { ok: miss.length === 0, missing: miss }; };
/* an event from an outside company must carry a delivery id, a standard status, a time and, from PICKED_UP onwards, who the rider is */
export function checkEvent(e) {
  const out = []; if (!e || typeof e !== 'object') return ['Not an event.']; if (!e.deliveryId) out.push('Missing deliveryId.'); if (![...STATUSES, ...ENDINGS].includes(e.status)) out.push('Unknown status: ' + e.status + '.'); if (!(e.at > 0)) out.push('Missing time.');
  if (['PICKED_UP', 'EN_ROUTE', 'ARRIVED_AT_CUSTOMER', 'DELIVERED'].includes(e.status) && !(e.rider && e.rider.name && e.rider.phone)) out.push('A rider name and phone are needed from pickup onwards.'); return out;
}
/* each status may only move forward (or end); a late or repeated event is ignored rather than moving an order backwards */
export const canMove = (from, to) => (ENDINGS.includes(to) ? !ENDINGS.includes(from) && from !== 'DELIVERED' : STATUSES.indexOf(to) > STATUSES.indexOf(from));
