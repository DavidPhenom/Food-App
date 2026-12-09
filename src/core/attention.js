/* Things that need a partner's attention: document deadlines, complaints, sanctions and warnings.
   Pure functions plus a small sound helper. Nothing here changes data. */
export const DEFAULT_PREFS = { sound: true, docs: true, complaints: true, sanctions: true, soundDays: 7 };
export const prefsOf = (s, role) => ({ ...DEFAULT_PREFS, tone: DEFAULT_TONE[role], ...((s.alertPrefs || {})[role] || {}) });
const DAY = 864e5;
export const daysLeft = exp => (exp ? Math.ceil((new Date(exp + 'T23:59:59').getTime() - Date.now()) / DAY) : null);
export const WARN_DAYS = 30;   // colour turns to "attention" this many days before expiry

/* The real state of a document, worked out from its date, so a stale label can never hide an expiry. */
export function docState(d) {
  if (d.status === 'missing') return 'missing';
  const n = daysLeft(d.exp);
  if (n !== null && n < 0) return 'expired';
  if (d.status === 'review') return 'review';
  if (n !== null && n <= WARN_DAYS) return 'expiring';
  return d.status === 'expired' ? 'expired' : d.status === 'expiring' && n === null ? 'expiring' : d.status;
}
export const docsOf = (s, role) => (role === 'restaurant' ? s.rest.docs : role === 'courier' ? s.courier.docs : role === 'chef' ? s.chefAcct.docs : []) || [];
export const ROUTES = { restaurant: { attention: 'attention', docs: 'rdocs' }, courier: { attention: 'kattention', docs: 'kdocs' }, chef: { attention: 'cattention', docs: 'cdocs' } };
const CONSEQUENCE = { restaurant: 'Your listing can be paused.', courier: 'Delivery requests pause.', chef: 'New bookings pause.' };
const stars = o => (o.rating == null ? null : typeof o.rating === 'number' ? o.rating : o.rating.stars);

export function attentionFor(s, role) {
  const out = [], now = Date.now();
  docsOf(s, role).forEach(d => {
    const st = docState(d), n = daysLeft(d.exp);
    if (st === 'expired') out.push({ key: `doc:${d.id}:expired`, cat: 'docs', sev: 'danger', icon: 'file', title: `${d.name} has expired`, sub: `${n !== null ? Math.abs(n) + ' day' + (Math.abs(n) === 1 ? '' : 's') + ' ago. ' : ''}${CONSEQUENCE[role]} Renew now.`, sound: true, go: 'docs', cta: 'Renew' });
    else if (st === 'missing') out.push({ key: `doc:${d.id}:missing`, cat: 'docs', sev: 'danger', icon: 'file', title: `${d.name} is missing`, sub: 'Upload it to stay verified.', sound: true, go: 'docs', cta: 'Upload' });
    else if (st === 'expiring') out.push({ key: `doc:${d.id}:expiring`, cat: 'docs', sev: 'warn', icon: 'clock', title: `${d.name} expires ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`}`, sub: 'Renew before it lapses.', n, go: 'docs', cta: 'Renew' });
  });
  const keys = role === 'restaurant' ? ['rest:royal', 'cat:royal'] : role === 'chef' ? ['chef:amaka'] : [];
  const sus = s.admin.suspended || {};
  Object.entries(sus).filter(([k, e]) => (keys.includes(k) || k === 'acct:' + s.session.email || (role === 'courier' && k.startsWith('courier:'))) && (!e.until || e.until > now)).forEach(([k, e]) => out.push({ key: `sus:${k}`, cat: 'sanctions', sev: 'danger', icon: 'shield', title: 'Your account is restricted', sub: `${e.reason || 'Suspended by FoodVerse'}${e.until ? ' · until ' + new Date(e.until).toLocaleDateString('en-NG') : ''}. Contact support to appeal.`, sound: true, go: 'help', cta: 'Appeal' }));
  (s.notifs[role] || []).filter(n => n.title === 'A notice from FoodVerse' && now - (n.ts || 0) < 14 * DAY).slice(0, 3).forEach(n => out.push({ key: `warn:${n.id || n.ts}`, cat: 'sanctions', sev: 'warn', icon: 'alert', title: 'Warning from FoodVerse', sub: n.body, go: 'help', cta: 'Details' }));
  if (role === 'restaurant') {
    (s.caterings || []).filter(b => b.catererId === 'royal' && b.status === 'disputed').forEach(b => out.push({ key: `cmp:${b.id}`, cat: 'complaints', sev: 'danger', icon: 'flag', title: `Dispute on catering ${b.id}`, sub: `"${(b.dispute || {}).reason || 'Customer reported an issue'}". Funds are frozen. Add evidence photos and reply.`, sound: true, go: 'rcbooking', params: { catering: b.id }, cta: 'Respond' }));
    s.orders.filter(o => o.rest === 'royal' && o.mine && stars(o) != null && stars(o) <= 2 && now - (o.t0 || 0) < 14 * DAY).forEach(o => out.push({ key: `cmp:${o.id}`, cat: 'complaints', sev: 'warn', icon: 'flag', title: `Low rating on ${o.id}`, sub: `${stars(o)} star${stars(o) === 1 ? '' : 's'} from ${o.cust}. Reply in chat if you can help.`, go: 'rorder', params: { order: o.id }, cta: 'Open' }));
  }
  if (role === 'chef') s.bookings.filter(b => b.chefId === 'amaka' && b.status === 'disputed').forEach(b => out.push({ key: `cmp:${b.id}`, cat: 'complaints', sev: 'danger', icon: 'flag', title: `Dispute on booking ${b.id}`, sub: `"${(b.dispute || {}).reason || 'Customer reported an issue'}". Funds are frozen. Add evidence photos and reply.`, sound: true, go: 'cjob', params: { booking: b.id }, cta: 'Respond' }));
  return out.sort((a, b) => (a.sev === b.sev ? 0 : a.sev === 'danger' ? -1 : 1));
}

/* ---- sound ---- */
let ctx = null, unlocked = false;
export function unlockAudio() {
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); unlocked = ctx.state === 'running' || unlocked; } catch (e) { /* no audio */ }
  return unlocked;
}
export const audioReady = () => unlocked && !!ctx && ctx.state === 'running';
/* Ten distinct tones, so the app does not sound like another app on the same phone. [frequency Hz, start s, length s] with a waveform. */
export const TONES = [
  { id: 'chime', name: 'Chime', wave: 'sine', n: [[988, 0, .22], [1319, .2, .35]] },
  { id: 'bell', name: 'Bell', wave: 'sine', n: [[1568, 0, .5], [1175, .3, .6]] },
  { id: 'marimba', name: 'Marimba', wave: 'triangle', n: [[523, 0, .16], [659, .14, .16], [784, .28, .3]] },
  { id: 'pulse', name: 'Pulse', wave: 'square', g: .1, n: [[440, 0, .1], [440, .18, .1], [440, .36, .1]] },
  { id: 'rise', name: 'Rising', wave: 'sine', n: [[392, 0, .16], [523, .16, .16], [659, .32, .16], [880, .48, .3]] },
  { id: 'drop', name: 'Falling', wave: 'sine', n: [[880, 0, .16], [659, .16, .16], [523, .32, .3]] },
  { id: 'pingpong', name: 'Ping pong', wave: 'sine', n: [[880, 0, .12], [1175, .16, .12], [880, .32, .12], [1175, .48, .2]] },
  { id: 'digital', name: 'Digital', wave: 'sawtooth', g: .07, n: [[1200, 0, .07], [900, .1, .07], [1200, .2, .07], [900, .3, .07]] },
  { id: 'harp', name: 'Harp', wave: 'triangle', n: [[392, 0, .3], [494, .1, .3], [587, .2, .3], [784, .3, .5]] },
  { id: 'siren', name: 'Soft siren', wave: 'sine', n: [[600, 0, .3], [800, .3, .3], [600, .6, .3], [800, .9, .3]] },
];
export const DEFAULT_TONE = { restaurant: 'marimba', courier: 'pulse', chef: 'harp', customer: 'chime' };
export const toneOf = (id, role) => TONES.find(x => x.id === id) || TONES.find(x => x.id === DEFAULT_TONE[role]) || TONES[0];
/* urgent items play the chosen tone twice, a little louder, so urgent is audible without needing another sound */
export function playAlert(sev = 'warn', toneId) {
  if (!audioReady() && !unlockAudio()) return false;
  const tone = toneOf(toneId), t0 = ctx.currentTime + .02, reps = sev === 'danger' ? 2 : 1, len = Math.max(...tone.n.map(([, a, d]) => a + d)) + .25, peak = (tone.g || .22) * (sev === 'danger' ? 1.25 : 1);
  for (let r = 0; r < reps; r++) tone.n.forEach(([f, st, d]) => { const o = ctx.createOscillator(), g = ctx.createGain(), at = t0 + r * len + st; o.type = tone.wave; o.frequency.value = f; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + .02); g.gain.exponentialRampToValueAtTime(0.0001, at + d); o.start(at); o.stop(at + d + .05); });
  return true;
}
if (typeof window !== 'undefined') ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, () => unlockAudio(), { once: true, passive: true }));
