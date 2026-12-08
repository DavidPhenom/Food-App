/* Speech in and out, with no dependence on one browser.
   Inside the Android/iPhone store app (Capacitor) the phone's own speech recogniser and voice are used; on the web the browser's are used when it has them.
   Nothing here decides anything: it turns speech into text for the app to read, and text into speech. Payment is never started by voice. */
const cap = () => { try { return typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? window.Capacitor : null; } catch (e) { return null; } };
const plug = n => { const c = cap(); try { return (c && c.Plugins && c.Plugins[n]) || null; } catch (e) { return null; } };
const webSR = () => (typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)) || null;

/* 'native' (the phone's own), 'web' (the browser's) or 'none' */
export const voiceEngine = () => (plug('SpeechRecognition') ? 'native' : webSR() ? 'web' : 'none');
export const LANG = 'en-NG';
const SILENCE = 1500, HARD = 15000, NOTHING = 9000;

/* listen once. Calls handlers.text(string) when something was heard, handlers.end() when finished, handlers.fail(code, plainWords) on a problem.
   Returns { stop() } (stop = finish now with what was heard) */
export function listenOnce(h) {
  const eng = voiceEngine(); let done = false, last = '', silence = null, hard = null, none = null, unsub = [];
  const finish = (fail) => { if (done) return; done = true; clearTimeout(silence); clearTimeout(hard); clearTimeout(none); unsub.forEach(f => { try { f(); } catch (e) { /* gone */ } });
    if (fail) h.fail(fail[0], fail[1]); else if (last) h.text(last); else h.fail('nothing', 'I did not hear anything. Tap the microphone and try again.'); h.end && h.end(); };
  if (eng === 'none') { setTimeout(() => finish(['unsupported', 'Voice is not available on this device. You can type instead.']), 0); return { stop() {} }; }
  if (eng === 'web') {
    const SR = webSR(); let rec;
    try { rec = new SR(); rec.lang = LANG; rec.interimResults = false; rec.maxAlternatives = 1; } catch (e) { setTimeout(() => finish(['failed', 'Voice could not start. You can type instead.']), 0); return { stop() {} }; }
    rec.onresult = e => { const t = e.results && e.results[0] && e.results[0][0] && e.results[0][0].transcript; if (t) last = String(t); };
    rec.onerror = e => { const c = e && e.error; finish(c === 'not-allowed' || c === 'service-not-allowed' ? ['denied', 'The microphone is blocked. Allow it in the settings, or type instead.'] : c === 'no-speech' ? ['nothing', 'I did not hear anything. Tap the microphone and try again.'] : c === 'network' ? ['network', 'Voice needs internet. You can type instead.'] : ['failed', 'Voice did not work. You can type instead.']); };
    rec.onend = () => finish();
    none = setTimeout(() => { try { rec.stop(); } catch (e) { /* stopped */ } }, HARD);
    try { rec.start(); } catch (e) { setTimeout(() => finish(['failed', 'Voice could not start. You can type instead.']), 0); }
    return { stop() { try { rec.stop(); } catch (e) { finish(); } } };
  }
  const P = plug('SpeechRecognition'); let handles = [];
  const stopNative = () => { try { P.stop && P.stop(); } catch (e) { /* stopped */ } };
  unsub.push(() => { stopNative(); handles.forEach(x => { try { x && x.remove && x.remove(); } catch (e) { /* gone */ } }); });
  (async () => {
    try {
      const av = P.available ? await P.available() : { available: true }; if (done) return;
      if (av && av.available === false) return finish(['unsupported', 'Voice is not available on this phone. You can type instead.']);
      let perm = P.checkPermissions ? await P.checkPermissions() : null;
      if (!perm || (perm.speechRecognition !== 'granted')) perm = P.requestPermissions ? await P.requestPermissions() : perm; if (done) return;
      if (perm && perm.speechRecognition && perm.speechRecognition !== 'granted') return finish(['denied', 'The microphone is blocked. Allow it in the phone settings, or type instead.']);
      handles.push(await P.addListener('partialResults', e => { const m = e && (e.matches || e.value); const t = Array.isArray(m) ? m[0] : m; if (t) { last = String(t); clearTimeout(none); clearTimeout(silence); silence = setTimeout(() => finish(), SILENCE); } }));
      handles.push(await P.addListener('listeningState', e => { if (e && e.status === 'stopped') setTimeout(() => finish(), 200); }));
      none = setTimeout(() => finish(), NOTHING); hard = setTimeout(() => finish(), HARD);
      const r = await P.start({ language: LANG, maxResults: 1, partialResults: true, popup: false }); if (r && r.matches && r.matches[0] && !last) last = String(r.matches[0]);
    } catch (e) { finish(['failed', 'Voice did not work. You can type instead.']); }
  })();
  return { stop() { if (eng === 'native') { stopNative(); setTimeout(() => finish(), 250); } } };
}

/* speak a sentence: the phone's own voice in the store app, else the browser's */
export function speakText(text, rate = 1) {
  const t = String(text || '').trim(); if (!t) return;
  try { const T = plug('TextToSpeech'); if (T && T.speak) { T.stop && T.stop(); T.speak({ text: t, lang: LANG, rate: Number(rate) || 1, pitch: 1, volume: 1, queueStrategy: 0 }); return; } } catch (e) { /* try the browser */ }
  try { if (typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined') { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = LANG; u.rate = Number(rate) || 1; speechSynthesis.speak(u); } } catch (e) { /* no voice here */ }
}
export function stopSpeaking() { try { const T = plug('TextToSpeech'); if (T && T.stop) T.stop(); else if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); } catch (e) { /* nothing */ } }
