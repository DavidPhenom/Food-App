/* BVN and NIN checks through Dojah. The number is sent to Dojah and is never stored here: only the last 4 digits, the result and the time are kept (Nigeria's NDPR).
   BVN uses the "validate" call (does this BVN belong to these names); NIN uses the lookup call and the server compares the names itself.
   Several Dojah accounts can be listed (DOJAH_APP_ID, DOJAH_SECRET, then _2, _3). */
export function idFromEnv(env = process.env, fetchImpl = globalThis.fetch, now = () => Date.now()) {
  const accts = ['', '_2', '_3', '_4', '_5', '_6', '_7', '_8', '_9', '_10'].map(x => ['DOJAH_APP_ID' + x, 'DOJAH_SECRET' + x]).map(([a, s]) => ({ app: env[a], secret: env[s] })).filter(x => x.app && x.secret);
  if (!accts.length) return null; const rest = new Map(), base = env.DOJAH_BASE_URL || 'https://api.dojah.io';
  async function get(path, qs) {
    let last = 'no account answered';
    for (let i = 0; i < accts.length; i++) { if ((rest.get(i) || 0) > now()) continue;
      try { const r = await fetchImpl(base + path + '?' + new URLSearchParams(qs), { headers: { Authorization: accts[i].secret, AppId: accts[i].app }, signal: AbortSignal.timeout(25000) });
        if ([401, 402, 403, 429].includes(r.status) || r.status >= 500) { rest.set(i, now() + 3600e3); last = 'account ' + (i + 1) + ' answered ' + r.status; continue; }
        const j = await r.json().catch(() => ({})); if (r.status === 404 || r.status === 400) return { notFound: true, body: j }; if (!r.ok) { last = 'status ' + r.status; continue; } return { ok: true, body: j };
      } catch (e) { rest.set(i, now() + 5 * 60e3); last = String(e.message || e).slice(0, 80); } }
    return { error: 'The identity service did not answer (' + last + ').' };
  }
  return {
    name: 'dojah', count: accts.length, status: () => accts.map((_, i) => ({ account: i + 1, resting: (rest.get(i) || 0) > now() })),
    /* returns { found, names:{first,last}|null, nameStatus } ; `match` is decided by the caller for NIN, by Dojah for BVN */
    async bvn(number, first, last) { const r = await get('/api/v1/kyc/bvn', { bvn: number, first_name: first, last_name: last }); if (r.error) return r; if (r.notFound) return { found: false };
      const e = (r.body || {}).entity || {}; const f = e.first_name || {}, l = e.last_name || {}; return { found: !!(e.bvn && e.bvn.status !== false), firstOk: f.status === true, lastOk: l.status === true, confidence: Math.min(f.confidence_value ?? 0, l.confidence_value ?? 0) }; },
    async nin(number) { const r = await get('/api/v1/kyc/nin', { nin: number }); if (r.error) return r; if (r.notFound) return { found: false }; const e = (r.body || {}).entity || {}; return { found: !!(e.first_name || e.last_name), first: e.first_name || '', last: e.last_name || '', middle: e.middle_name || '' }; },
  };
}
