/* Voice notes: record from the microphone, keep the clip as a small data URL on the message. Nothing leaves the device unless the thread itself syncs. */
export const VOICE_MAX_S = 600;
export const canRecord = () => typeof navigator !== 'undefined' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && typeof MediaRecorder !== 'undefined';
const blobToUrl = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
/* start() resolves to a controller { stop(): Promise<{url, dur}|null>, cancel(), elapsed() } or throws a plain-English error */
export async function startRecording() {
  if (!canRecord()) throw new Error('Voice notes are not supported on this device or browser.');
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { throw new Error(e && e.name === 'NotAllowedError' ? 'Allow the microphone to record a voice note.' : 'No microphone could be opened.'); }
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(m => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 }), chunks = [], t0 = Date.now(); let dropped = false;
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.start();
  const release = () => stream.getTracks().forEach(t => t.stop());
  const done = new Promise(res => { rec.onstop = res; });
  return {
    elapsed: () => Math.min(VOICE_MAX_S, Math.round((Date.now() - t0) / 1000)),
    cancel() { dropped = true; try { rec.state !== 'inactive' && rec.stop(); } catch (e) { /* already stopped */ } release(); },
    async stop() { try { rec.state !== 'inactive' && rec.stop(); } catch (e) { /* already stopped */ } await done; release(); if (dropped || !chunks.length) return null; const dur = Math.max(1, Math.min(VOICE_MAX_S, Math.round((Date.now() - t0) / 1000))); return { url: await blobToUrl(new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' })), dur }; },
  };
}
export const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
