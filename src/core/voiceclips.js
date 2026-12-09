import { CLIPS } from '../assets/voiceclips';

/* Plays a recorded studio-quality clip. Resolves true when it finished, false when it could not play (blocked, missing). */
let cur = null;
export const hasClip = (gender, key) => !!(CLIPS[gender] && CLIPS[gender][key]);
export function stopClip() { try { if (cur) { cur.pause(); cur = null; } } catch (e) { /* nothing */ } }
export function playClip(gender, key, volume = 1) {
  const src = CLIPS[gender === 'male' ? 'male' : 'female'][key]; if (!src || typeof Audio === 'undefined') return Promise.resolve(false);
  return new Promise(done => {
    try { stopClip(); const a = new Audio(src); a.volume = Math.max(0, Math.min(1, volume)); cur = a; a.onended = () => { if (cur === a) cur = null; done(true); }; a.onerror = () => done(false);
      const p = a.play(); if (p && p.catch) p.catch(() => done(false)); } catch (e) { done(false); }
  });
}
