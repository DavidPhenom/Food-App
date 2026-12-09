/* Optional road distance from any OSRM-compatible service (set FV_ROUTE_URL, e.g. your own OSRM or a hosted one). With none set, or when it
   fails or is slow, callers fall back to straight-line distance times the rate card's road factor, so a booking never waits on it. */
export function makeRouter({ url = process.env.FV_ROUTE_URL || '', fetchImpl = fetch, timeoutMs = 2500 } = {}) {
  const base = String(url || '').replace(/\/+$/, ''), cache = new Map(), ok = p => p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
  const stats = { calls: 0, hits: 0, fails: 0 };
  return {
    on: !!base, stats,
    /* road km between two points, or null (not configured, bad point, no route, timeout, any error) */
    async km(a, b) {
      if (!base || !ok(a) || !ok(b)) return null; const key = [a.lat, a.lng, b.lat, b.lng].map(x => Number(x).toFixed(4)).join(','); if (cache.has(key)) { stats.hits++; return cache.get(key); }
      stats.calls++; const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeoutMs);
      try { const r = await fetchImpl(`${base}/route/v1/driving/${Number(a.lng)},${Number(a.lat)};${Number(b.lng)},${Number(b.lat)}?overview=false`, { signal: ac.signal }); if (!r.ok) throw new Error('http ' + r.status);
        const j = await r.json(), m = j && j.code === 'Ok' && j.routes && j.routes[0] && Number(j.routes[0].distance); if (!Number.isFinite(m) || m < 0 || m > 500000) throw new Error('no route');
        const km = Math.round(m / 100) / 10; if (cache.size > 800) cache.clear(); cache.set(key, km); return km; } catch { stats.fails++; return null; } finally { clearTimeout(t); }
    },
  };
}
