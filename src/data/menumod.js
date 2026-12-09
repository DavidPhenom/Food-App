/* Menu and catalogue moderation. Anyone allowed can flag a dish; taking it off sale is quick and logged; putting it back
   needs a different person when one exists. Signals are prompts only. The price factor is a starting value. */
export const REASONS = { allergen: 'Allergen information missing or wrong', misleading: 'Misleading description or photo', prohibited: 'Item should not be sold', price: 'Price looks wrong', quality: 'Repeated quality complaints', other: 'Other' };
export const STATUS = { open: 'Open', down: 'Taken off sale', restored: 'Back on sale', dismissed: 'Dismissed' };
export const TONE = { open: 'amber', down: 'red', restored: 'ok', dismissed: 'grey' };
export const defMenuMod = () => ({ n: 0, items: [], photos: {}, cfg: { priceFactor: 3, priceStepPct: 50 } });   // 3 times and 50 percent are starting values
export const menuModOf = s => s.menumod || defMenuMod();
const median = a => { const b = [...a].sort((x, y) => x - y); return b.length ? (b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2) : 0; };
export const signals = s => {
  const M = menuModOf(s), out = [], f = M.cfg.priceFactor, has = id => M.items.some(i => i.dish === id && i.status === 'open'), dishes = (s.menu || []).filter(d => d.on !== false);
  dishes.forEach(d => { if (has(d.id)) return; if (String(d.desc || '').trim().length < 20) out.push({ id: d.id + ':desc', dish: d, reason: 'misleading', why: 'The description is missing or very short.' });
    if (f > 0) { const peers = dishes.filter(x => x.rest === d.rest && x.id !== d.id).map(x => x.price).filter(p => p > 0), m = median(peers); if (peers.length >= 3 && m && (d.price > m * f || d.price < m / f)) out.push({ id: d.id + ':price', dish: d, reason: 'price', why: 'The price (' + d.price + ') is far from this restaurant’s usual (' + Math.round(m) + ').' }); } });
  return out;
};
export const photoOf = (M, id) => (M.photos || {})[id] || null;
export const history = (s, id) => (s.priceHist || {})[id] || [];
