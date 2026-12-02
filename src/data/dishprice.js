/* A guide price for a dish the chef has not priced. When a customer types a dish that is not on the chef's list, the plan shows
   an estimate straight away so the total moves with the choice; the chef confirms the real price when they accept, or counters it.
   The figure is an extra (or a saving) per portion on top of the chef's standard rate. It is a rule of thumb from the main
   ingredient named in the dish, not a quote. */
export const TIERS = [
  { extra: 1800, words: ['lobster', 'prawn', 'shrimp', 'crab', 'crayfish pepper', 'oysters', 'steak', 'ribeye', 'salmon', 'lamb', 'duck', 'snail', 'tilapia grilled whole'] },
  { extra: 1200, words: ['turkey', 'goat', 'ram', 'catfish', 'croaker', 'titus', 'asun', 'peppered meat', 'suya', 'barbecue', 'bbq', 'grilled', 'roast', 'ofada', 'party', 'seafood', 'oxtail', 'kpomo', 'ponmo'] },
  { extra: 600, words: ['beef', 'chicken', 'fish', 'egusi', 'ogbono', 'afang', 'edikang', 'banga', 'oha', 'nsala', 'jollof', 'fried rice', 'pasta', 'noodles', 'pepper soup', 'stew', 'efo', 'okra', 'tuwo', 'amala', 'eba', 'pounded yam', 'ewedu', 'gbegiri'] },
  { extra: 0, words: ['rice', 'soup', 'sauce', 'curry', 'plantain', 'yam', 'potato', 'spaghetti', 'salad', 'sandwich', 'wrap'] },
  { extra: -400, words: ['moi moi', 'moimoi', 'akara', 'beans', 'ewa', 'agoyin', 'pap', 'ogi', 'akamu', 'custard', 'oatmeal', 'porridge', 'boiled', 'plain', 'bread', 'toast', 'egg', 'omelette', 'fruit', 'smoothie', 'garri', 'gari', 'yoghurt', 'yogurt', 'coleslaw'] },
];
/* extra naira per portion; the highest tier that matches wins, so "grilled fish and prawns" is priced by the prawns */
export function estimateExtra(name) {
  const n = ' ' + String(name || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  for (const t of TIERS) if (t.words.some(w => n.includes(' ' + w + ' ') || n.includes(' ' + w))) return t.extra;
  return 300;
}

/* The guide for ONE chef: a dish that shares its main word with a dish the chef has already priced takes the chef's price, and
   otherwise the rule-of-thumb figure is scaled by how this chef's own prices compare with the rule of thumb (a chef who charges
   more for everything is guessed higher, one who charges less is guessed lower). Still a guide: the chef confirms or counters it. */
const STOP = new Set(['with', 'and', 'the', 'plus', 'extra', 'fried', 'rice', 'soup', 'sauce', 'stew']);
const words = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length >= 4 && !STOP.has(w));
export function estimateForChef(rates, name) {
  const keys = Object.keys(rates || {}).filter(k => Number.isFinite(+rates[k])), w = words(name);
  const close = keys.find(k => words(k).some(x => w.includes(x)));
  if (close) return Math.round(+rates[close]);
  const base = estimateExtra(name); if (!keys.length || base <= 0) return base;
  const est = keys.reduce((t, k) => t + Math.max(0, estimateExtra(k)), 0), got = keys.reduce((t, k) => t + Math.max(0, +rates[k]), 0);
  if (est <= 0) return base;
  const f = Math.min(2, Math.max(.5, got / est));
  return Math.round(base * f / 50) * 50;
}
