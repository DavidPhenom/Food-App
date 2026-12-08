/* What a spoken sentence means in the app. Pure text in, plain answer out (tested without a browser). */
const FILLER = /^(please\s+)?(can you\s+|could you\s+)?(search for|search|find me|find|show me|show|look for|i want|i would like|get me)\s+/;
export function voiceIntent(raw) {
  const t = String(raw || '').toLowerCase().replace(/[₦,]/g, '').replace(/[.!?]+$/, '').trim();
  if (!t) return { type: 'none' };
  if (/\b(my usual|order (my )?usual|reorder|order again|same as last( time)?|same again)\b/.test(t)) return { type: 'usual' };
  if (/^(please )?(repeat( that)?|say( that)? again|what did you say)$/.test(t)) return { type: 'repeat' };
  if (/^(please )?(stop|stop talking|be quiet|quiet|pause|cancel)$/.test(t)) return { type: 'stop' };
  if (/^(please )?(help|what can i (say|ask)|commands)$/.test(t)) return { type: 'help' };
  if (/\b(how much|what('s| is)|read)\b.*\b(my (order|cart|basket|total)|the total)\b|\bmy (cart|order) total\b/.test(t)) return { type: 'total' };
  if (/\b(where('s| is)|track|status of|how far)\b.*\b(order|food|rider|delivery)\b|\bmy order status\b/.test(t)) return { type: 'where' };
  if (/\b(my last order|previous order|what did i order|what was my last)\b/.test(t)) return { type: 'last' };
  if (/^(please )?(go to |open |show )?(my )?(cart|basket)$/.test(t)) return { type: 'cart' };
  if (/^(please )?(go )?back$/.test(t)) return { type: 'back' };
  const q = t.replace(FILLER, '').trim();
  return { type: 'search', q: !q || q === 'me' ? t : q };
}
/* "HC-1042" is read one character at a time, so a screen reader does not say "one thousand and forty-two" */
export const spellOut = v => String(v == null ? '' : v).replace(/#/g, '').split('').map(c => (c === '-' ? 'dash' : c === ' ' ? '' : c)).filter(Boolean).join(' ');
