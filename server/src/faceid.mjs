/* Selfie liveness and selfie-to-ID face match through Didit's standalone APIs. Several keys can be listed; a key that is out of credit,
   refused or rate-limited rests for an hour and the next one is used. With no key the checks are simply "not run" and a person judges by eye. */
const BASE = 'https://verification.didit.me/v3/';

export function faceFromEnv(env = process.env, fetchImpl = globalThis.fetch, now = () => Date.now()) {
  const keys = ['', '_2', '_3', '_4', '_5', '_6', '_7', '_8', '_9', '_10'].map(x => env['DIDIT_API_KEY' + x]).filter(Boolean);
  if (!keys.length) return null;
  const rest = new Map(); const REST_MS = 3600e3; const thr = Number(env.FV_FACE_THRESHOLD) || 50;
  async function call(path, fields) {
    let last = 'no key answered';
    for (let i = 0; i < keys.length; i++) {
      if ((rest.get(i) || 0) > now()) continue;
      try {
        const fd = new FormData(); for (const [k, v] of Object.entries(fields)) { if (v.buf) fd.append(k, new Blob([v.buf], { type: v.type }), v.name + (/png/.test(v.type) ? '.png' : /webp/.test(v.type) ? '.webp' : '.jpg')); else fd.append(k, String(v)); }
        fd.append('save_api_request', 'false');
        const r = await fetchImpl(BASE + path, { method: 'POST', headers: { 'x-api-key': keys[i] }, body: fd, signal: AbortSignal.timeout(25000) });
        if (r.status === 403 || r.status === 401 || r.status === 429 || r.status >= 500) { rest.set(i, now() + REST_MS); last = 'account ' + (i + 1) + ' answered ' + r.status; continue; }
        const j = await r.json().catch(() => ({})); if (r.status === 400) return { error: 'The photo could not be read for the check.', body: j };
        if (!r.ok) { last = 'status ' + r.status; continue; } return { ok: true, body: j };
      } catch (e) { rest.set(i, now() + 5 * 60e3); last = String(e.message || e).slice(0, 80); }
    }
    return { error: 'The face-check service did not answer (' + last + ').' };
  }
  return {
    name: 'didit', count: keys.length,
    status: () => keys.map((_, i) => ({ account: i + 1, resting: (rest.get(i) || 0) > now() })),
    /* selfie: {buf,type,name}; idImg: same or null (a PDF ID cannot be matched, only the liveness runs) */
    async check(selfie, idImg) {
      const out = { provider: 'didit', at: now(), liveness: null, livenessScore: null, match: null, matchScore: null, warnings: [] };
      const l = await call('passive-liveness/', { user_image: selfie, face_liveness_score_decline_threshold: thr });
      if (l.error) return { ...out, error: l.error }; const lv = (l.body || {}).liveness || {}; out.liveness = lv.status || 'Unknown'; out.livenessScore = lv.score ?? null; out.warnings.push(...(lv.warnings || []).map(w => w.risk).filter(Boolean));
      if (idImg) { const m = await call('face-match/', { user_image: selfie, ref_image: idImg, face_match_score_decline_threshold: thr }); if (m.error) out.error = m.error; else { const fm = (m.body || {}).face_match || {}; out.match = fm.status || 'Unknown'; out.matchScore = fm.score ?? null; out.warnings.push(...(fm.warnings || []).map(w => w.risk || w.short_description || '').filter(Boolean)); } }
      return out;
    },
  };
}
