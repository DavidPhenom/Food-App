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
/* Pick a male or female voice from what the phone has. Names differ by phone, so match common names, and prefer English (Nigeria, then UK, then any). */
const FEMALE = /female|woman|zira|samantha|aria|jenny|libby|sonia|natasha|karen|susan|hazel|moira|tessa|serena|victoria|fiona|allison|ava|joanna|kendra|salli|ivy|emma|amy|olivia|ellie|en-us-x-(sfg|tpf|iob)|en-gb-x-(gba|gbc|gbg)/i;
const MALE = /\bmale\b|(^|[^fe])male|david|mark|daniel|alex|guy|ryan|george|thomas|fred|tom|james|aaron|arthur|oliver|brian|matthew|joey|justin|en-us-x-(iol|tpd|iog)|en-gb-x-(rjs|gbb|gbd)/i;
export const genderOf = v => { const n = (v && (v.name || v.voiceURI || '')) + ''; return /\bfemale\b|woman/i.test(n) ? 'female' : MALE.test(n) && !/female/i.test(n) ? 'male' : FEMALE.test(n) ? 'female' : ''; };
const langScore = v => { const l = String((v && v.lang) || '').toLowerCase().replace('_', '-'); return l === 'en-ng' ? 3 : l.startsWith('en-gb') ? 2 : l.startsWith('en') ? 1 : 0; };
export const pickVoice = (voices, gender) => { const list = (voices || []).filter(v => langScore(v) > 0 && genderOf(v) === gender).sort((a, b) => langScore(b) - langScore(a) || ((b.localService ? 1 : 0) - (a.localService ? 1 : 0)));
  return list[0] || null; };
let nativeVoices = null;   // read once from the phone's own speech engine
async function nativeVoiceIndex(T, gender) { try { if (!nativeVoices && T.getSupportedVoices) { const r = await T.getSupportedVoices(); nativeVoices = (r && r.voices) || []; } const v = pickVoice(nativeVoices, gender); return v ? nativeVoices.indexOf(v) : -1; } catch (e) { return -1; } }
/* gender is 'female' or 'male' (optional). When the phone has no voice for it, the pitch is moved so the two still sound different. */
export function speakText(text, rate = 1, gender = '') {
  const t = String(text || '').trim(); if (!t) return;
  const pitch = gender === 'male' ? 0.82 : gender === 'female' ? 1.08 : 1;
  try { const T = plug('TextToSpeech'); if (T && T.speak) { T.stop && T.stop(); nativeVoiceIndex(T, gender).then(vi => T.speak({ text: t, lang: LANG, rate: Number(rate) || 1, pitch: vi >= 0 ? 1 : pitch, volume: 1, queueStrategy: 0, ...(vi >= 0 ? { voice: vi } : {}) })); return; } } catch (e) { /* fall through to the browser voice */ }
  try { if (typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined') { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = LANG; u.rate = Number(rate) || 1; const v = gender ? pickVoice(speechSynthesis.getVoices(), gender) : null; if (v) { u.voice = v; u.lang = v.lang; u.pitch = 1; } else u.pitch = pitch; speechSynthesis.speak(u); } } catch (e) { /* silent */ }
}
export function stopSpeaking() { try { const T = plug('TextToSpeech'); if (T && T.stop) T.stop(); else if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); } catch (e) { /* nothing */ } }
