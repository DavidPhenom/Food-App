/* Delivery zones: where FoodVerse delivers and what the delivery fee is there. Starts empty: you decide your zones. */
export const defZones = () => ({ n: 0, list: [] });
export const zonesOf = s => s.zones || defZones();
export const STATUS = { active: 'Active', paused: 'Paused' };
/* how many orders went to each zone, matched on the drop-off area text */
export const ordersIn = (s, z) => { const a = z.areas.map(x => x.toLowerCase()).filter(Boolean); return (s.orders || []).filter(o => o.kind !== 'chef' && a.some(x => String(o.dropArea || o.drop || '').toLowerCase().includes(x))).length; };
export const feeOf = (s, z) => (z.fee == null ? (s.admin.cfg.deliveryFee || 0) : z.fee);
export const overlaps = (Z, areas, exceptId) => areas.filter(a => Z.list.some(z => z.id !== exceptId && z.areas.some(x => x.toLowerCase() === a.toLowerCase())));

/* extra rules on a zone: boundary notes, postcodes, how far we go, minimum order, peak surcharge, places we will not deliver to */
export const RULES = [['boundary', 'Boundary description (streets or landmarks)', 'area'], ['postcodes', 'Postcodes, separated by commas'], ['maxKm', 'Furthest delivery distance (km)', 'number'], ['minOrder', 'Minimum food order in this zone (₦)', 'number'], ['peakFrom', 'Peak surcharge starts (time)', 'time'], ['peakTo', 'Peak surcharge ends (time)', 'time'], ['peakFee', 'Peak surcharge (₦)', 'number'], ['restricted', 'Places we will not deliver to, separated by commas', 'area']];
export const zoneFor = (s, text) => { const t = String(text || '').toLowerCase(); return t ? zonesOf(s).list.find(z => z.areas.some(a => a && t.includes(a.toLowerCase()))) : null; };
export const blockedPlace = (z, text) => { const t = String(text || '').toLowerCase(); return String((z.rules && z.rules.restricted) || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean).find(x => t.includes(x)) || null; };
