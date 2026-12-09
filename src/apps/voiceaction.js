/* What happens when the person speaks a command, from any customer screen. It only reads things out or moves around; it never pays, and it never changes an order. */
import { A, getState, myOrders, activeOrder, cartTotals, dishOf, restOf, etaOf } from '../store';
import { voiceIntent } from '../core/voicecmd';
import { say, repeatLast, pick, accessOf } from '../core/access';
import { stopSpeaking } from '../core/voiceengine';
import { ORDER_STATUS } from './foodkit';

const sayNaira = n => `${Number(n || 0).toLocaleString('en-NG')} naira`;
export function doVoice(text, nav, { setSearch } = {}) {
  const s = getState(), v = voiceIntent(text);
  if (v.type === 'none') return say('I did not catch that. Say help to hear what you can ask.');
  if (v.type === 'stop') { stopSpeaking(); return say('Stopped.'); }
  if (v.type === 'repeat') return repeatLast();
  if (v.type === 'help') return say('You can say: find, then a food. My usual. How much is my order. Where is my order. My last order. Cart. Go back. Repeat that. Stop.');
  if (s.session.role !== 'customer') return say('Voice commands for orders work when you are signed in as a customer.');
  if (v.type === 'usual') { const last = myOrders(s)[0]; if (!last) return say('You have no past orders yet.'); A.reorder(last.id); say('Your last order was added to the cart. Review it before paying.'); return nav.reset('cart'); }
  if (v.type === 'cart') return nav.reset('cart');
  if (v.type === 'back') return nav.canBack ? nav.back() : nav.reset('home');
  if (v.type === 'total') {
    const lines = s.cart.lines.filter(l => dishOf(s, l.id)); if (!lines.length) return say('Your cart is empty.');
    const t = cartTotals(s, undefined, false); return say(`Your cart has ${lines.reduce((n, l) => n + (l.q || l.qty || 1), 0)} items from ${(restOf(s.cart.rest) || {}).name || 'the restaurant'}. About ${sayNaira(t.total)}, with delivery. Nothing is charged until you pay.`);
  }
  if (v.type === 'where') {
    const o = activeOrder(s); if (!o) return say('You have no order on the way right now.');
    const st = (ORDER_STATUS[o.status] || [o.status])[0], e = etaOf(o); nav.reset('tracking', { order: o.id });
    const eta = e ? ` About ${e} minutes.` : ''; return say(pick(accessOf(s), `${st}.${eta}`, `Your order from ${restOf(o.rest).name}: ${st}.${eta}`, `Your order from ${restOf(o.rest).name}: ${st}.${eta} It is ${(o.items || []).map(i => `${i.q} ${i.name}`).join(', ') || 'being handled'}. Total ${sayNaira(o.total)}.`));
  }
  if (v.type === 'last') {
    const o = myOrders(s)[0]; if (!o) return say('You have no past orders yet.');
    const items = (o.items || []).map(i => `${i.q} ${i.name}`).join(', ');
    return say(pick(accessOf(s), `${items || 'No items'}. ${sayNaira(o.total)}.`, `Your last order was from ${restOf(o.rest).name}${items ? ': ' + items : ''}. Total ${sayNaira(o.total)}. Say my usual to order it again.`));
  }
  if (v.type === 'search') { nav.reset('search'); if (setSearch) setSearch(v.q); A.ui({ query: v.q }); return say(`Searching for ${v.q}.`); }
  return undefined;
}
