/* Phone codes by SMS through Termii. Several accounts can be listed; one that is refused or out of credit rests an hour and the next is used.
   Nigerian OTPs should go on Termii's "dnd" route (ask Termii to activate it), because the "generic" route does not reach numbers on Do-Not-Disturb. */
export function smsFromEnv(env = process.env, fetchImpl = globalThis.fetch, now = () => Date.now()) {
  const accts = ['', '_2', '_3', '_4', '_5', '_6', '_7', '_8', '_9', '_10'].map(x => [x ? 'TERMII_API_KEY' + x : 'TERMII_API_KEY', x ? 'TERMII_SENDER' + x : 'TERMII_SENDER']).map(([k, s]) => ({ key: env[k], from: env[s] || env.TERMII_SENDER || 'FoodVerse' })).filter(a => a.key);
  if (!accts.length) return null; const rest = new Map(), base = env.TERMII_BASE_URL || 'https://api.ng.termii.com', channel = env.TERMII_CHANNEL || 'dnd';
  return {
    name: 'termii', count: accts.length, status: () => accts.map((_, i) => ({ account: i + 1, resting: (rest.get(i) || 0) > now() })),
    async send(to, text) {
      const num = String(to).replace(/[^\d]/g, '').replace(/^0/, '234'); let last = 'no account answered';
      for (let i = 0; i < accts.length; i++) { if ((rest.get(i) || 0) > now()) continue;
        try { const r = await fetchImpl(base + '/api/sms/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ api_key: accts[i].key, to: num, from: accts[i].from, sms: text, type: 'plain', channel }), signal: AbortSignal.timeout(20000) });
          const j = await r.json().catch(() => ({})); if (r.ok && (j.code === 'ok' || j.message_id)) return { sent: true, id: j.message_id || '' };
          rest.set(i, now() + (r.status === 400 ? 60e3 : 3600e3)); last = 'account ' + (i + 1) + ': ' + String(j.message || r.status).slice(0, 80); } catch (e) { rest.set(i, now() + 5 * 60e3); last = String(e.message || e).slice(0, 80); } }
      return { sent: false, error: last };
    },
  };
}
