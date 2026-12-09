import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { A, getState, useStore } from '../store';
import { useNav } from './nav';
import { spellOut } from './voicecmd';
import { voiceEngine, listenOnce, speakText } from './voiceengine';
export { spellOut };

/* ---------------------------------------------------------------------------------------------
   Help for people who cannot see the screen (and for anyone who prefers to listen).
   One layer, used by every screen: an announcer for spoken updates, a screen-reader mode that moves
   the cursor to each new screen's title, voice search, and numbers read one character at a time.
   Settings live in Look and font > Access and are saved on this device.
--------------------------------------------------------------------------------------------- */
const DEFAULTS = { sr: false, speak: false, buzz: false, readback: false, rate: 1, detail: 'normal', toured: false };
export const accessOf = s => ({ ...DEFAULTS, ...((s && s.ui && s.ui.access) || {}) });
export const useAccess = () => accessOf(useStore());
export const setAccess = patch => A.ui({ access: { ...accessOf(getState()), ...patch } });

/* ---- announcer: two hidden live regions, polite for news and urgent for problems ---- */
const subs = new Set(); let msgs = { polite: '', urgent: '' }, flip = false, lastText = ''; const timers = {};
let voiceDo = null; export const registerVoice = fn => { voiceDo = fn; };
/* how much to say: brief, normal or detailed. Say the same facts, with more or less around them. */
export const pick = (a, brief, normal, detailed) => (a && a.detail === 'brief' ? brief : a && a.detail === 'detailed' ? (detailed == null ? normal : detailed) : normal);
export const TOUR = 'Welcome. Here is a short tour. Tap Speak a command, near the top of every screen, and say what you want: for example find jollof rice, my usual, where is my order, or help. Say stop to make me stop, and repeat that to hear me again. Nothing is ever paid by voice. When you pay, your phone asks for your fingerprint or face. You can change how fast and how much I speak in Profile, Appearance, Access. That is the tour. You can hear it again from the same place.';
export const playTour = () => { setAccess({ toured: true }); say(TOUR); };
export const repeatLast = () => (lastText ? say(lastText) : say('There is nothing to repeat yet.'));
const emit = () => subs.forEach(f => f());
const sub = f => { subs.add(f); return () => subs.delete(f); };
export function announce(text, { urgent = false, keep = true } = {}) {
  const t = String(text || '').trim(); if (!t) return;
  const k = urgent ? 'urgent' : 'polite'; flip = !flip; if (keep) lastText = t;
  msgs = { ...msgs, [k]: '' }; emit();                                             /* emptied first, so the same words said twice are still heard twice */
  clearTimeout(timers[k + 's']); timers[k + 's'] = setTimeout(() => { msgs = { ...msgs, [k]: t + (flip ? ' ' : '') }; emit(); }, 60);
  clearTimeout(timers[k + 'c']); timers[k + 'c'] = setTimeout(() => { msgs = { ...msgs, [k]: '' }; emit(); }, 7000);
}
export function Announcer() {
  const m = useSyncExternalStore(sub, () => msgs, () => msgs);
  return (<><div className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="announcer">{m.polite}</div><div className="sr-only" role="alert" aria-live="assertive" aria-atomic="true" data-testid="announcer-urgent">{m.urgent}</div></>);
}
/* announce, and also speak aloud / vibrate when the person asked for that */
export function say(text, { urgent = false, buzz = 0 } = {}) {
  announce(text, { urgent }); const a = accessOf(getState());
  if (a.speak) speakText(text, a.rate);
  try { if (buzz && a.buzz && typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(buzz === 2 ? [200, 100, 200] : 200); } catch (e) { /* no vibration here */ }
}
/* a number the eye reads at once and the ear hears one character at a time */
export const Spell = ({ v, className, style }) => <span className={className} style={style}><span aria-hidden="true">{v}</span><span className="sr-only">{spellOut(v)}</span></span>;

/* ---- the screen: a title in the tab, the cursor on the new screen's heading, and the screen named aloud (screen-reader mode) ---- */
export function ScreenWatcher() {
  const nav = useNav(), a = useAccess(), first = useRef(true), srRef = useRef(a.sr); srRef.current = a.sr;
  useEffect(() => {
    const t = setTimeout(() => {
      const root = document.querySelector('.phone'); if (!root) return;
      const scr = root.querySelector('.screen'); if (scr) { scr.setAttribute('role', 'main'); scr.id = 'fv-main'; }
      const h = (scr || root).querySelector('h1,h2'), title = h ? h.textContent.trim() : '';
      if (title) { try { document.title = title + ' · FoodVerse'; } catch (e) { /* no title */ } }
      if (first.current) { first.current = false; return; }
      if (srRef.current && h) { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch (e) { /* not focusable */ } announce(title + '.'); }
    }, 120);
    return () => clearTimeout(t);
  }, [nav.screen, JSON.stringify(nav.params || {})]);
  return null;
}

/* ---- the first two things a keyboard or screen-reader user reaches: skip ahead, and turn the help on ---- */
export function AccessLinks() {
  const a = useAccess();
  return (<>
    <a className="skip" href="#fv-main" data-testid="skip-link" onClick={e => { e.preventDefault(); const m = document.getElementById('fv-main'); if (m) { m.setAttribute('tabindex', '-1'); m.focus({ preventScroll: false }); } }}>Skip to main content</a>
    {a.sr && <SpeakCommand />}
    {!a.sr && <button type="button" className="skip" data-testid="sr-turn-on" onClick={() => { setAccess({ sr: true, readback: true }); if (!a.toured) setTimeout(playTour, 1800); announce('Screen-reader mode is on. Each screen will be named and the cursor moves to its title. Buttons are larger. You can change this in Look and font, under Access.', { urgent: true }); }}>Turn on screen-reader mode</button>}
  </>);
}

/* One button, always the same place for a screen-reader user: say what you want, from any screen. It only reads or moves; it never pays. */
function SpeakCommand() {
  const nav = useNav(), voice = useVoice(t => { if (voiceDo) voiceDo(t, nav); });
  if (!voice.supported) return null;
  return <button type="button" className="skip" data-testid="speak-command" onClick={voice.listening ? voice.stop : voice.start}>{voice.listening ? 'Stop listening' : 'Speak a command'}</button>;
}

/* ---- voice: one tap to listen. The phone's own recogniser in the store app, the browser's on the web. A short pause first so the microphone does not hear the app's own announcement ---- */
export function useVoice(onText) {
  const eng = voiceEngine(), [listening, setListening] = useState(false), ref = useRef(null), cb = useRef(onText), timer = useRef(null), alive = useRef(true); cb.current = onText;
  useEffect(() => { alive.current = true; return () => { alive.current = false; clearTimeout(timer.current); try { ref.current && ref.current.stop(); } catch (e) { /* stopped */ } }; }, []);
  const start = () => {
    if (listening) return;
    if (eng === 'none') { announce('Voice is not available on this device. You can type instead.', { urgent: true }); return; }
    setListening(true); announce('Listening. Speak after a short pause.', { keep: false });
    timer.current = setTimeout(() => {
      if (!alive.current) return;
      ref.current = listenOnce({
        text: t => { if (alive.current) cb.current(t); },
        fail: (code, words) => { if (alive.current) announce(words, { urgent: true }); },
        end: () => { if (alive.current) setListening(false); try { if (accessOf(getState()).buzz && navigator.vibrate) navigator.vibrate(60); } catch (e) { /* no vibration */ } },
      });
    }, 1200);
  };
  const stop = () => { clearTimeout(timer.current); if (ref.current) ref.current.stop(); else setListening(false); };
  return { supported: eng !== 'none', engine: eng, listening, start, stop };
}
