import { S, set } from './core';
import { A } from './actions';
import { srvOn, tokenOf, req } from './server';

/* Cooking camera. The chef decides to turn it on; the customer on that booking can watch one still picture that refreshes every few seconds.
   Pictures are kept in memory only: never saved, never in the contract log. In the local demo both sides share this device; on the live server
   the picture goes through the server and stops by itself. */
const frames = new Map();
export const TTL = 30000;
const via = role => srvOn() && !!tokenOf(role);
export function install_cookcam() {
  A.cookcam = {
    get: id => { const f = frames.get(id), on = !!(S.cookCam && S.cookCam[id]); return { on, frame: on && f ? f.frame : null, ts: f ? f.ts : 0 }; },
    setOn: (id, on) => { set(s => ({ ...s, cookCam: { ...(s.cookCam || {}), [id]: !!on } })); if (!on) frames.delete(id); if (via('chef')) Promise.resolve(req('POST', '/contracts/' + id + '/cookcam', on ? { on: true } : { on: false }, 'chef')).catch(() => {}); return { ok: true }; },
    push: (id, frame) => { frames.set(id, { frame, ts: Date.now() }); set(s => ({ ...s, cookCamTick: Date.now() })); if (via('chef')) Promise.resolve(req('POST', '/contracts/' + id + '/cookcam', { on: true, frame }, 'chef')).catch(() => {}); },
    watch: async id => { if (via('customer')) { try { const r = await req('GET', '/contracts/' + id + '/cookcam', null, 'customer'); if (r.on && r.frame) frames.set(id, { frame: r.frame, ts: r.ts || Date.now() }); set(s => ({ ...s, cookCam: { ...(s.cookCam || {}), [id]: !!r.on }, cookCamTick: Date.now() })); } catch (e) { /* offline */ } } return A.cookcam.get(id); },
  };
}
