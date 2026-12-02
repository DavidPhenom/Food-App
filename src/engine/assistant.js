import { searchDishes } from './match';
import { RESTAURANTS } from '../data/seed';

/* A small rule-based assistant. It runs fully on-device: no model call, no data leaves the phone.
   It answers from the menu, the customer's profile, promos and orders. */
export const MODES = [['food', 'Find food'], ['nutrition', 'Nutrition'], ['orders', 'Orders and help']];
export const STARTERS = { food: ['High protein lunch, no shellfish', 'Something light under ₦6,000', 'Vegetarian dinner'], nutrition: ['How much protein is in egusi?', 'What fits my goals today?', 'What do you know about me?'], orders: ['Where is my order?', 'Any promo codes?', 'Start a group order'] };
const ids = list => list.map(x => x.dish.id);
const money = n => '₦' + (r => r.toLocaleString('en-NG', { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 }))(+Number(n).toFixed(2));

export function ask(raw, s, mode = 'food') {
  const t = String(raw || '').trim().toLowerCase(), u = s.user, R = (text, dishes = [], actions = []) => ({ text, dishes, actions });
  if (!t) return R('Tell me what you feel like eating, or ask about your order.');
  if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(t)) return R(`Hi ${u.name.split(' ')[0]}! I can find dishes that fit your goals${(u.allergens || []).length ? ' and skip ' + u.allergens.join(', ').toLowerCase() : ''}, answer nutrition questions, or help with an order.`);
  if (/what do you know|know about me|my profile|my allergies|my goals/.test(t)) {
    const p = u.prefs || {};
    return R(['Here is what I use:', `• Goals: ${(u.goals || []).join(', ') || 'none set'}`, `• Allergens: ${(u.allergens || []).join(', ') || 'none set'}`, p.spice ? `• Spice: ${p.spice}` : null, p.household ? `• Household: ${p.household}` : null, p.budget ? `• Budget: ${p.budget}` : null, 'Edit any of this in Profile.'].filter(Boolean).join('\n'), [], [['Open profile', { go: 'profile' }]]);
  }
  if (/group|split.*bill|with friends|share.*order/.test(t)) return R('Start a group order, invite friends with a code, then choose how the bill is split.', [], [['Start group order', { group: true }]]);
  if (/promo|discount|coupon|code|offer/.test(t)) { const p = (s.admin.promos || []).filter(x => x.on); return R(p.length ? 'Active codes:\n' + p.map(x => `• ${x.code}${x.pct ? ` · ${x.pct}% off` : ''}${x.min ? ` (min ${money(x.min)})` : ''}`).join('\n') : 'No promo codes are active right now.', [], p.slice(0, 2).map(x => ['Use ' + x.code, { promo: x.code }])); }
  if (/where.*order|track|my order|status|eta|how long/.test(t)) { const o = s.orders.filter(x => x.mine).sort((a, b) => b.t0 - a.t0)[0]; if (!o) return R('You have no orders yet. Want me to find something?'); return R(`Order ${o.id} is ${({ new: 'waiting for the restaurant to accept', prep: 'being prepared', ready: 'ready for pickup', pickedup: 'on the way', delivered: 'delivered', declined: 'declined', cancelled: 'cancelled' })[o.status] || o.status}.`, [], [['Open tracking', { go: 'tracking', params: { order: o.id } }]]); }
  if (/order again|reorder|usual|last order/.test(t)) { const o = s.orders.filter(x => x.mine && x.status === 'delivered').sort((a, b) => b.t0 - a.t0)[0]; return o ? R(`Your last order: ${o.items.map(i => i.name).join(', ')}.`, [], [['Add it to cart', { reorder: o.id }]]) : R('You have no delivered orders to repeat yet.'); }
  if (/help|support|refund|problem|complain/.test(t)) return R('For a problem with an order, open it and use Report an issue. For anything else, Help has answers and a way to reach us.', [], [['Open Help', { go: 'help' }]]);
  const rs = RESTAURANTS.find(r => t.includes(r.short.toLowerCase()) || t.includes(r.name.toLowerCase()));
  if (rs && /menu|open|from|at|order/.test(t)) return R(`${rs.name}: ${rs.cuisine}, ${rs.time} min delivery.`, [], [['Open ' + rs.short, { go: 'restaurant', params: { id: rs.id } }]]);
  const GENERIC = ['protein', 'power', 'bowl', 'rice', 'soup', 'with', 'grilled', 'fried', 'zesty', 'and', 'light', 'spicy', 'low', 'high'];
  const words = d => d.name.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 3 && !GENERIC.includes(w));
  const named = s.menu.find(d => d.on && (t.includes(d.name.toLowerCase()) || words(d).some(w => new RegExp('\\b' + w + '\\b').test(t))));
  if ((mode === 'nutrition' || /protein|calorie|kcal|carb|fat|macro|nutrition|healthy/.test(t)) && named) {
    return named.ready ? R(`${named.name}: ${named.kcal} kcal · ${named.protein}g protein · ${named.carbs}g carbs · ${named.fat}g fat · ${named.fiber ?? '–'}g fibre.${named.al.length ? ' Contains ' + named.al.join(', ').toLowerCase() + '.' : ' No listed allergens.'}`, [named.id]) : R(`${named.name} has no nutrition info yet, so I will not guess numbers.`, [named.id]);
  }
  if (mode === 'nutrition' && /fit|goal|today|recommend|best/.test(t)) { const r = searchDishes(s.menu, (u.goals || [])[0] || 'high protein', u); return R(`Best fits for ${(u.goals || ['your goals']).join(' and ').toLowerCase()}:`, ids(r.results).slice(0, 3)); }
  const r = searchDishes(s.menu, raw, u), top = r.results.slice(0, 3);
  if (!top.length) return R('I could not find a match. Try loosening a filter, like the price or an exclusion.');
  return R(`${r.relaxed ? 'No exact match, so these are the closest' : 'Here are my picks'}${r.chips.length ? ' for ' + r.chips.join(', ').toLowerCase() : ''}:`, ids(top), []);
}
