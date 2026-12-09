import { r2, kobo } from './money.js';
import { ALLERGENS } from './seed.js';

/* Last Call: a restaurant sells food it has already made and will not sell tomorrow, as a bag at a lower price, collected
   in a short window the same day. The rules are written here so the store and both screens agree. Nothing in them is a
   legal or food-safety limit: the restaurant states what is in the bag and when it was made, and the customer decides. */
export const CANCEL_BEFORE_MIN = 30;    /* a customer may cancel for a full refund until this long before pickup opens */
export const MIN_WINDOW_MIN = 30;
export const MAX_BAGS = 20;
export const MAX_PER_CLAIM = 3;
export const MIN_PRICE = 100;
export const KINDS = { surprise: 'Surprise bag', named: 'Named dishes' };
export const UNKNOWN = 'Cannot rule anything out';       /* a mixed kitchen that cannot promise what is in the bag */
export const ALLERGEN_CHOICES = [...ALLERGENS, UNKNOWN];

export const empty = () => ({ bags: [], claims: [], log: [] });
export const dayEnd = ts => { const d = new Date(ts); d.setHours(23, 59, 59, 999); return d.getTime(); };
export const hhmm = ts => { const d = new Date(ts); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
/* "18:30" on the same day as `base` */
export const at = (base, t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim()); if (!m || +m[1] > 23 || +m[2] > 59) return NaN; const d = new Date(base); d.setHours(+m[1], +m[2], 0, 0); return d.getTime(); };

/* what a restaurant types -> a clean bag, or the first thing wrong, in plain words */
export function checkBag(v, now = Date.now()) {
  const title = String(v.title || '').trim().replace(/\s+/g, ' ');
  if (title.length < 3 || title.length > 60) return { error: 'Give the bag a name of 3 to 60 characters.' };
  const kind = v.kind === 'named' ? 'named' : 'surprise';
  const what = String(v.what || '').trim();
  if (what.length < 5 || what.length > 300) return { error: kind === 'named' ? 'List the dishes in the bag (5 to 300 characters).' : 'Say what kind of food the bag usually holds (5 to 300 characters).' };
  const qty = Number(v.qty); if (!Number.isInteger(qty) || qty < 1 || qty > MAX_BAGS) return { error: 'How many bags: a whole number from 1 to ' + MAX_BAGS + '.' };
  const price = Number(v.price), value = Number(v.value);
  if (!(value > 0) || kobo(value) !== Math.round(kobo(value))) return { error: 'Enter what the food would usually cost.' };
  if (!(price >= MIN_PRICE)) return { error: 'The bag price must be at least ₦' + MIN_PRICE + '.' };
  if (!(price < value)) return { error: 'The bag price must be lower than the usual price, otherwise it is not a saving.' };
  const from = at(now, v.from), to = at(now, v.to);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return { error: 'Enter the pickup times as hours and minutes, for example 18:30.' };
  if (to <= now) return { error: 'The pickup window must end later today.' };
  if (to - from < MIN_WINDOW_MIN * 60000) return { error: 'The pickup window must be at least ' + MIN_WINDOW_MIN + ' minutes long.' };
  const made = String(v.made || '').trim(); if (made.length < 3 || made.length > 60) return { error: 'Say when the food was made, for example "cooked today from 12:00".' };
  const allergens = [...new Set((v.allergens || []).filter(a => ALLERGEN_CHOICES.includes(a)))];
  if (v.allergensDone !== true) return { error: 'Confirm the allergen list. Tick every allergen the bag may contain, or "' + UNKNOWN + '".' };
  return { bag: { title, kind, what, qty, left: qty, price: r2(price), value: r2(value), from, to, made, allergens, allergensDone: true } };
}

/* where a bag stands right now */
export const phase = (b, now = Date.now()) => b.status === 'closed' ? 'closed' : now >= b.to ? 'ended' : b.left <= 0 ? 'soldout' : now < b.from ? 'soon' : 'open';
export const PHASE = { soon: 'Opens soon', open: 'Open now', soldout: 'Sold out', ended: 'Ended', closed: 'Closed by the restaurant' };
export const savePct = b => Math.round((1 - b.price / b.value) * 100);
/* the allergens that stop THIS customer: anything they listed that the bag may contain, or any listing at all when the restaurant cannot rule anything out */
export const clash = (b, user) => { const mine = (user && user.allergens) || []; if (!mine.length) return []; if (b.allergens.includes(UNKNOWN)) return [UNKNOWN]; return mine.filter(a => b.allergens.includes(a)); };

export function checkClaim(b, qty, user, wallet, now = Date.now()) {
  if (!b) return { error: 'This bag is not available.' };
  const ph = phase(b, now); if (ph === 'soldout') return { error: 'Sold out.' }; if (ph === 'ended' || ph === 'closed') return { error: 'This bag is no longer on sale.' };
  qty = Number(qty); if (!Number.isInteger(qty) || qty < 1 || qty > MAX_PER_CLAIM) return { error: 'You can reserve 1 to ' + MAX_PER_CLAIM + ' bags at a time.' };
  if (qty > b.left) return { error: 'Only ' + b.left + ' left.' };
  const c = clash(b, user); if (c.length) return { error: c[0] === UNKNOWN ? 'This kitchen cannot rule out any allergen in the bag, and you have allergies on your profile, so it is blocked for you.' : 'This bag may contain ' + c.join(', ') + ', which are on your allergy list. It is blocked for you.', blocked: c };
  const total = r2(b.price * qty); if (kobo(wallet) < kobo(total)) return { error: 'Your wallet has ₦' + Number(wallet || 0).toLocaleString('en-NG') + ' and this costs ₦' + total.toLocaleString('en-NG') + '. Add money to your wallet first.', short: r2(total - wallet) };
  return { total, qty };
}
export const canCancel = (c, b, now = Date.now()) => c.status === 'reserved' && now <= b.from - CANCEL_BEFORE_MIN * 60000;
export const newCode = used => { for (let i = 0; i < 200; i++) { const c = String(Math.floor(1000 + Math.random() * 9000)); if (!used.includes(c)) return c; } return String(Date.now()).slice(-6); };
