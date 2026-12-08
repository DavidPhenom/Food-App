import { useSyncExternalStore } from 'react';
import { srvOn, tokenOf, req } from '../store/server';

/* Voice calls between the people on an order. With the live server on, audio goes straight between the two phones (WebRTC) and the server only passes the
   set-up messages. Without it (the local demo, where every role is on one screen) the call is a labelled simulation: nothing is heard. */
const init = { phase: 'idle', call: null, to: null, label: '', role: null, order: null, muted: false, secs: 0, error: '', demo: false, reason: '' };
let st = { ...init }, subs = new Set(), pc = null, local = null, timer = null, poll = null, seen = new Set(), sentIce = 0, audioEl = null, ice = null, startedAt = 0, ring = null;
const set = p => { st = { ...st, ...p }; subs.forEach(f => f()); };
export const useCall = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => st);
export const setAudioEl = el => { audioEl = el; };
const live = role => srvOn() && !!tokenOf(role);
export const canCallLive = live;
const beep = () => { try { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = new C(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 520; g.gain.value = 0.04; o.connect(g); g.connect(c.destination); o.start(); setTimeout(() => { o.stop(); c.close(); }, 350); } catch (e) { /* no sound */ } try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch (e) { /* no vibration */ } };
const startRing = () => { stopRing(); beep(); ring = setInterval(beep, 2500); };
const stopRing = () => { if (ring) clearInterval(ring); ring = null; };
const iceServers = async role => { if (ice) return ice; try { const r = await req('GET', '/calls/config', null, role); ice = (r && r.iceServers) || [{ urls: 'stun:stun.l.google.com:19302' }]; } catch (e) { ice = [{ urls: 'stun:stun.l.google.com:19302' }]; } return ice; };
const clock = () => { clearInterval(timer); startedAt = Date.now(); timer = setInterval(() => set({ secs: Math.round((Date.now() - startedAt) / 1000) }), 1000); };
const cleanup = () => { clearInterval(timer); clearInterval(poll); stopRing(); poll = null; timer = null; try { if (pc) pc.close(); } catch (e) { /* closed */ } try { if (local) local.getTracks().forEach(t => t.stop()); } catch (e) { /* stopped */ } pc = null; local = null; sentIce = 0; seen = new Set(); if (audioEl) audioEl.srcObject = null; };
const finish = (reason, error = '') => { cleanup(); set({ phase: 'ended', reason, error, call: null }); setTimeout(() => { if (st.phase === 'ended') set({ ...init }); }, error ? 6000 : 2500); };
const mic = async () => { if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof RTCPeerConnection === 'undefined') throw new Error('This browser cannot make calls.'); try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false }); } catch (e) { throw new Error('The microphone is blocked. Allow it for this site to make or take calls.'); } };
const makePc = async (role, id) => {
  pc = new RTCPeerConnection({ iceServers: await iceServers(role) }); local.getTracks().forEach(t => pc.addTrack(t, local));
  pc.ontrack = e => { if (audioEl) { audioEl.srcObject = e.streams[0]; audioEl.play && audioEl.play().catch(() => {}); } };
  pc.onicecandidate = e => { if (e.candidate && st.call) req('POST', '/calls/' + st.call.id + '/ice', { candidate: JSON.stringify(e.candidate) }, role).catch(() => {}); };
  pc.onconnectionstatechange = () => { if (!pc) return; if (pc.connectionState === 'connected' && st.phase !== 'active') { set({ phase: 'active', secs: 0 }); clock(); } if (['failed'].includes(pc.connectionState)) hang(true); };
};
const loop = role => { clearInterval(poll); poll = setInterval(async () => {
  if (!st.call) return; let r; try { r = await req('GET', '/calls/mine', null, role); } catch (e) { return; }
  const c = (r.calls || []).find(x => x.id === st.call.id); if (!c) return finish('The call ended.');
  if (c.state === 'ended') return finish(c.reason === 'declined' ? 'Declined.' : c.reason === 'missed' ? 'Nobody answered.' : c.reason === 'time limit' ? 'The call reached its time limit.' : 'Call ended.');
  if (!st.call.incoming && c.answer && pc && !pc.currentRemoteDescription && pc.signalingState === 'have-local-offer') { try { await pc.setRemoteDescription(JSON.parse(c.answer)); set({ phase: 'connecting' }); } catch (e) { return finish('', 'The call could not be set up.'); } }
  for (const x of c.ice || []) { if (seen.has(x)) continue; seen.add(x); try { if (pc && pc.remoteDescription) await pc.addIceCandidate(JSON.parse(x)); else seen.delete(x); } catch (e) { /* late or bad candidate */ } }
}, 1500); };
export async function start({ order, to, label, role }) {
  if (st.phase !== 'idle') return;
  if (!live(role)) { set({ ...init, phase: 'ringing-out', order, to, label, role, demo: true }); setTimeout(() => { if (st.phase === 'ringing-out' && st.demo) { set({ phase: 'active', secs: 0 }); clock(); } }, 2500); return; }
  set({ ...init, phase: 'ringing-out', order, to, label, role });
  try {
    local = await mic(); await makePc(role, null); const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
    const r = await req('POST', '/orders/' + order + '/call', { to, offer: JSON.stringify(offer) }, role); set({ call: { ...r.call, incoming: false } }); loop(role);
  } catch (e) { finish('', e.message || 'The call could not start.'); }
}
export async function accept() {
  const c = st.call, role = st.role; if (!c || st.phase !== 'ringing-in') return; stopRing(); set({ phase: 'connecting' });
  try {
    local = await mic(); await makePc(role, c.id); await pc.setRemoteDescription(JSON.parse(c.offer)); const ans = await pc.createAnswer(); await pc.setLocalDescription(ans);
    await req('POST', '/calls/' + c.id + '/answer', { answer: JSON.stringify(ans) }, role); loop(role);
  } catch (e) { try { await req('POST', '/calls/' + c.id + '/end', {}, role); } catch (x) { /* already over */ } finish('', e.message || 'The call could not connect.'); }
}
export async function hang(failed) { const c = st.call, role = st.role; if (c && live(role)) { try { await req('POST', '/calls/' + c.id + '/end', {}, role); } catch (e) { /* already over */ } } finish(failed ? '' : st.phase === 'ringing-in' ? 'Declined.' : 'Call ended.', failed ? 'The connection failed. The network may be blocking calls.' : ''); }
export function mute() { const m = !st.muted; if (local) local.getAudioTracks().forEach(t => { t.enabled = !m; }); set({ muted: m }); }
/* idle check for incoming calls: the host calls this every few seconds */
export async function checkIncoming(role) {
  if (st.phase !== 'idle' || !live(role)) return; let r; try { r = await req('GET', '/calls/mine', null, role); } catch (e) { return; }
  const c = (r.calls || []).find(x => x.incoming && x.state === 'ringing' && x.offer); if (!c) return;
  set({ ...init, phase: 'ringing-in', call: c, order: c.order, to: c.from, label: ({ customer: 'The customer', restaurant: 'The restaurant', courier: 'The courier' })[c.from], role }); startRing(); loop(role);
}
