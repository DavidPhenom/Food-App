import { clamp } from '../core/format';
import { ALLERGENS } from '../data/seed';

/* ---------- match score: nutrition and allergens against the user's goals ---------- */
export function matchDish(d, user, extraGoals = []) {
  if (!d || !d.ready) return null;
  const goals = [...new Set([...(user.goals || []), ...extraGoals])].filter(g => g !== 'No preference');
  const hp = goals.includes('High protein'), lc = goals.includes('Low carb'), bal = goals.includes('Balanced');
  const conflicts = (d.al || []).filter(a => (user.allergens || []).includes(a));
  const pV = clamp(d.protein / 35), cV = d.carbs <= 15 ? 1 : d.carbs <= 30 ? .65 : d.carbs <= 45 ? .35 : .1;
  const bV = (d.kcal >= 350 && d.kcal <= 750 ? 1 : .55) * (d.fiber >= 5 ? 1 : .85);
  let w = 0, a = 0; const add = (wt, v) => { w += wt; a += wt * v; };
  if (hp || !goals.length) add(hp ? 4 : 1, pV);
  if (lc || !goals.length) add(lc ? 3 : 1, cV);
  if (bal) add(3, bV);
  let score = w ? Math.round(20 + 80 * (a / w)) : 60;
  if (conflicts.length) score = Math.min(score, 38);
  const st = v => v >= .7 ? 1 : v >= .4 ? .5 : 0;
  const parts = [
    { k: 'protein', label: 'Protein', value: d.protein + 'g', note: hp ? 'Your goal is high protein (25g or more)' : 'Per serving', st: st(pV) },
    { k: 'carbs', label: 'Net carbs', value: d.carbs + 'g', note: lc ? 'Your goal is low carb' : 'Per serving', st: st(cV) },
    { k: 'allergens', label: 'Your allergens', value: conflicts.length ? 'Contains ' + conflicts.join(', ').toLowerCase() : 'Clear', note: (user.allergens || []).length ? 'You listed ' + user.allergens.join(', ').toLowerCase() : 'None listed', st: conflicts.length ? 0 : 1 },
  ];
  return { score, parts, conflicts };
}

/* ---------- natural-language search ---------- */
const STOP = new Set('a an the and or for to of in on at with without no not under over below above than less more high low protein carb carbs lunch dinner breakfast meal food something near me post gym light kids kid family please want need some any good best nice my i im free fresh cheap quick fast'.split(' '));
const AL_WORDS = { shellfish: 'Shellfish', crayfish: 'Shellfish', dairy: 'Dairy', milk: 'Dairy', gluten: 'Gluten', wheat: 'Gluten', nut: 'Nuts', nuts: 'Nuts', peanut: 'Nuts', peanuts: 'Nuts', soy: 'Soy', egg: 'Eggs', eggs: 'Eggs', fish: 'Fish', sesame: 'Sesame' };

export function parseQuery(q) {
  const s = ' ' + String(q || '').toLowerCase().replace(/[₦,]/g, m => m === '₦' ? ' ₦' : '') + ' ';
  const chips = [], f = { goals: [], exclude: [], tags: [], terms: [], max: null };
  if (/high[- ]protein|protein/.test(s)) { f.goals.push('High protein'); chips.push('High protein'); }
  if (/low[- ]carb|keto|no carbs?/.test(s)) { f.goals.push('Low carb'); chips.push('Low carb'); }
  const pm = s.match(/(?:under|below|less than|max|within|budget)\s*₦?\s*([\d.]+)\s*(k|thousand)?/);
  if (pm) { let v = parseFloat(pm[1]); if (pm[2] || v < 100) v *= 1000; f.max = Math.round(v); chips.push('Under ₦' + f.max.toLocaleString('en-NG')); }
  const ex = new Set();
  for (const m of s.matchAll(/\b(?:no|without|free of|avoid)\s+(shellfish|crayfish|dairy|milk|gluten|wheat|nuts?|peanuts?|soy|eggs?|fish|sesame)\b/g)) ex.add(AL_WORDS[m[1]]);
  for (const m of s.matchAll(/\b(shellfish|dairy|gluten|nut|peanut|soy|egg|fish|sesame)[- ]free\b/g)) ex.add(AL_WORDS[m[1]]);
  ex.forEach(a => { f.exclude.push(a); chips.push('No ' + a.toLowerCase()); });
  if (/\bvegan\b/.test(s)) { f.tags.push('Vegan'); chips.push('Vegan'); }
  else if (/vegetarian|plant[- ]based|plant/.test(s)) { f.tags.push('Vegetarian', 'Plant-based', 'Vegan'); chips.push('Vegetarian'); }
  const words = s.replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w) && !AL_WORDS[w] && !/^(vegan|vegetarian|plant|based|free|keto|under|snack|drink|drinks)$/.test(w));
  f.terms = [...new Set(words)];
  if (/\bsnacks?\b/.test(s)) { f.cat = 'Snacks'; chips.push('Snacks'); }
  if (/\bdrinks?\b/.test(s)) { f.cat = 'Drinks'; chips.push('Drinks'); }
  f.terms.slice(0, 3).forEach(t => chips.push('“' + t + '”'));
  return { f, chips };
}

export function searchDishes(menu, q, user) {
  const { f, chips } = parseQuery(q);
  const pool = menu.filter(d => d.on && d.ready);
  const textHit = d => !f.terms.length || f.terms.some(t => (d.name + ' ' + d.desc + ' ' + d.cat + ' ' + d.tags.join(' ')).toLowerCase().includes(t));
  let list = pool.filter(d => (f.max == null || d.price <= f.max) && !f.exclude.some(a => d.al.includes(a)) && (!f.tags.length || d.tags.some(t => f.tags.includes(t))) && (!f.cat || d.cat === f.cat));
  const withText = list.filter(textHit);
  const relaxed = f.terms.length > 0 && withText.length === 0;
  if (!relaxed) list = withText;
  const res = list.map(d => ({ dish: d, m: matchDish(d, user, f.goals) })).sort((a, b) => (a.m.conflicts.length ? 1 : 0) - (b.m.conflicts.length ? 1 : 0) || b.m.score - a.m.score);
  return { chips, results: res, relaxed, hiddenNoNutrition: menu.filter(d => d.on && !d.ready).length };
}

/* ---------- how well a chef's kitchen fits the customer's allergies ---------- */
export function chefFit(chef, user, mode) {
  const al = user.allergens || [];
  const m = mode || (chef.modes.includes('online') ? 'online' : 'onsite');
  if (!al.length) return { level: 'ok', label: 'No allergies on your profile', items: [] };
  const items = al.map(a => {
    if (chef.kitchen.freeFrom.includes(a)) return { a, st: 1, text: `Dedicated ${a.toLowerCase()}-free kitchen` };
    if (m === 'onsite') return { a, st: .5, text: 'Cooks in your kitchen from your pantry, with strict controls' };
    if (chef.kitchen.handles.includes(a)) return { a, st: 0, text: `Handles ${a.toLowerCase()} in the same kitchen. Needs extra controls` };
    return { a, st: .5, text: `${a} not listed. Ask the chef to confirm` };
  });
  const min = Math.min(...items.map(i => i.st));
  const level = min === 1 ? 'great' : min >= .5 ? 'ok' : 'careful';
  const label = level === 'great' ? `Safe fit: ${al.map(a => a.toLowerCase()).join(', ')}-free kitchen` : level === 'ok' ? 'Possible with controls' : `Handles ${items.filter(i => i.st === 0).map(i => i.a.toLowerCase()).join(', ')}. Extra controls needed`;
  return { level, label, items };
}

export const CHEF_ORDER = { great: 0, ok: 1, careful: 2 };
export { ALLERGENS };
