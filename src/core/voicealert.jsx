import { useEffect, useRef } from 'react';
import { useStore, A, getState } from '../store';
import { accessOf } from './access';
import { speakText } from './voiceengine';
import { spellOut } from './voicecmd';
import { playAlert, prefsOf } from './attention';
import { playClip, hasClip, stopClip } from './voiceclips';
import { toast } from './toast';

/* Alerts. Each kind of thing that needs a person has a category: a tone, a recorded voice line (female or male), and on request the details.
   Every alert comes from a notification the app already makes (or, for the kitchen, from the order itself), so there is one source of truth.
   sev: urgent alerts repeat until the person taps; normal ones sound once; quiet ones are only a soft chime. */
export const CATS = [
  { id: 'order_new', group: 'Orders', label: 'New order', sev: 'urgent', who: ['restaurant'], re: /^New order/i, clip: 'order_new', clipD: 'order_new_d' },
  { id: 'job_new', group: 'Deliveries', label: 'New delivery request', sev: 'urgent', who: ['courier'], re: /New delivery (offer|request)|Chef delivery request/i, clip: 'job_new', clipD: 'job_new_d' },
  { id: 'order_accepted', group: 'Orders', label: 'Order accepted', sev: 'normal', who: ['customer'], re: /(Order|Chef|Caterer) accepted/i, clip: 'order_accepted', clipD: 'order_accepted_d' },
  { id: 'food_ready', group: 'Orders', label: 'Food ready', sev: 'normal', who: ['customer', 'courier'], re: /(Your order is ready|Order ready for pickup)/i, clip: 'food_ready', clipD: 'food_ready_d' },
  { id: 'courier_assigned', group: 'Deliveries', label: 'Courier assigned', sev: 'normal', who: ['customer'], re: /Courier assigned/i, clip: 'courier_assigned', clipD: 'courier_assigned_d' },
  { id: 'on_the_way', group: 'Deliveries', label: 'On the way', sev: 'normal', who: ['customer'], re: /(On the way|Your meal is on the way)/i, clip: 'on_the_way', clipD: 'on_the_way' },
  { id: 'courier_arrived', group: 'Deliveries', label: 'Courier arrived at your door', sev: 'urgent', who: ['customer'], re: /(rider|courier) has arrived/i, clip: 'courier_arrived', clipD: 'courier_arrived' },
  { id: 'courier_kitchen', group: 'Deliveries', label: 'Courier arrived at the kitchen', sev: 'urgent', who: ['restaurant'], re: /Courier at the kitchen/i, clip: 'courier_kitchen', clipD: 'courier_kitchen' },
  { id: 'delivered', group: 'Deliveries', label: 'Delivered', sev: 'normal', who: ['customer'], re: /(Order delivered|chef meal has arrived|Enjoy your bag)/i, clip: 'delivered', clipD: 'delivered_d' },
  { id: 'problem', group: 'Problems', label: 'Order problem', sev: 'urgent', who: ['customer', 'restaurant', 'courier', 'chef', 'caterer'], re: /declined|cancelled|canceled|could not be completed|out of stock|not collected|No response|Issue reported|Drop address changed|failed/i, clip: 'problem', clipD: 'problem_d' },
  { id: 'money', group: 'Money', label: 'Money', sev: 'quiet', who: ['customer', 'restaurant', 'courier', 'chef', 'caterer'], re: /refund|credit|payout|payment|paid|wallet/i, clip: 'money', clipD: 'money_d' },
  { id: 'message', group: 'Messages', label: 'Message', sev: 'normal', who: ['customer', 'restaurant', 'courier', 'chef', 'caterer'], re: /message|replied|reply|asking about/i, clip: 'message', clipD: 'message_d' },
  { id: 'shift', group: 'Shifts', label: 'Shift', sev: 'quiet', who: ['courier'], re: /^Shift/i, clip: 'shift', clipD: 'shift_d' },
  { id: 'general', group: 'Other', label: 'Everything else', sev: 'quiet', who: ['customer', 'restaurant', 'courier', 'chef', 'caterer', 'partner'], re: /./, clip: 'general', clipD: 'general_d' },
];
export const categorize = (n, role) => CATS.find(c => c.id !== 'general' && c.who.includes(role) && c.re.test(String(n.title || ''))) || CATS[CATS.length - 1];
/* make a notification body easy to hear: money as words, order numbers one character at a time */
export const hearable = t => String(t || '').replace(/₦\s?([\d,]+(\.\d+)?)/g, (_, n) => n.replace(/,/g, '') + ' naira').replace(/\b(FV|BK|CT|EV)-\d+\b/g, m => spellOut(m)).replace(/\s+/g, ' ').trim();
const BUSINESS = ['restaurant', 'courier', 'chef', 'caterer'];
export const VDEF = { on: null, voice: 'female', detail: 'brief', off: [], vol: 1 };
/* voice alerts are on by default for businesses (a missed order costs money) and for screen-reader users; customers choose */
export const valertsOf = (s, acc, role) => { const v = { ...VDEF, ...((s.ui && s.ui.valerts) || {}) }; if (v.on == null) v.on = !!(acc && acc.sr) || BUSINESS.includes(role || (s.session && s.session.role)); return v; };
export const wantsVoice = (c, v) => v.on && !v.off.includes(c.id);
/* the line for one clip key, played from the recording */
export const sampleOf = (c, v) => (v.detail === 'detailed' && hasClip(v.voice, c.clipD) ? c.clipD : c.clip);
export const setValerts = patch => A.ui({ valerts: { ...VDEF, ...((getState().ui || {}).valerts || {}), ...patch } });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const heard = new Set(), mounted = Date.now(), pending = new Map();
let chain = Promise.resolve();
/* chime, buzz, then the recorded line, then (descriptive only) the details in the phone's voice; one at a time so alerts never talk over each other */
async function sound(ev, role, again) {
  const s = getState(), p = prefsOf(s, role), v = valertsOf(s, accessOf(s), role), c = ev.cat;
  if (p.sound !== false) playAlert(c.sev === 'urgent' ? 'danger' : 'warn', p.tone || undefined);
  try { if (navigator.vibrate) navigator.vibrate(c.sev === 'urgent' ? [220, 90, 220, 90, 320] : [120]); } catch (e) { /* not on this device */ }
  if (c.sev === 'quiet' && !v.detail) return;
  if (!wantsVoice(c, v)) return;
  await sleep(p.sound !== false ? 750 : 0);
  const ok = await playClip(v.voice, sampleOf(c, v), v.vol);
  if (!ok) await new Promise(r => { speakText(v.detail === 'detailed' ? c.label : c.label, accessOf(s).rate, v.voice); setTimeout(r, 1200); });   // no recording could play: the phone's voice says the label
  if (v.detail === 'detailed' && ev.body && !again) { await sleep(150); speakText(hearable(ev.body), accessOf(s).rate, v.voice); }
}
export const raise = (ev, role) => { chain = chain.then(() => sound(ev, role, false)).catch(() => {}); };
if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => { pending.clear(); stopClip(); }, { passive: true });   // a tap means "I have seen it"
/* the kitchen's own events, read from orders: the courier is at the door of the kitchen */
export const kitchenEvents = (s, rid) => (s.orders || []).filter(o => o.rest === rid && o.courier && o.tArrive && o.cstep === 1 && ['prep', 'ready'].includes(o.status))
  .map(o => ({ id: 'k:' + o.id + ':' + o.tArrive, ts: o.tArrive, title: 'Courier at the kitchen', body: `${o.courier.name} is here to collect ${o.id}.` }));

export function AlertCenter({ role }) {
  const s = useStore(), list = (s.notifs && s.notifs[role]) || [], rid = (s.rest && s.rest.id) || 'royal';
  const evs = [...list.filter(n => !n.read), ...(role === 'restaurant' ? kitchenEvents(s, rid) : [])].filter(n => n.ts >= mounted - 1500 && !heard.has(n.id));
  const sig = evs.map(n => n.id).join('|');
  useEffect(() => {
    evs.forEach(n => {
      heard.add(n.id); const cat = categorize(n, role), ev = { ...n, cat };
      toast(n.title + (n.body ? ': ' + String(n.body).slice(0, 60) : ''), cat.sev === 'urgent' ? 'error' : 'ok');
      raise(ev, role); if (cat.sev === 'urgent') pending.set(n.id, { ev, left: 4 });
    });
  }, [sig]);   // eslint-disable-line
  useEffect(() => {   // urgent alerts repeat every 25 seconds, up to four times, until the person taps or reads it
    const t = setInterval(() => { const cur = (getState().notifs[role] || []); pending.forEach((x, id) => { const n = cur.find(m => m.id === id); if ((n && n.read) || x.left <= 0) { pending.delete(id); return; } x.left--; raise(x.ev, role); }); }, 25000);
    return () => clearInterval(t);
  }, [role]);
  return null;
}
