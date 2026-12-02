import React, { useEffect, useRef, useState } from 'react';
import { Ic, Sheet } from './ui';
import { fileToDataUrl } from './img';

/* Add or replace a photo: take one now (camera) or pick one from the device. On a phone "Take photo" opens the camera app;
   on a laptop it opens a live preview. If the camera is blocked (some embedded pages block it) the pick button still works. */
export function PhotoPick({ has, onPhoto, max = 900, q = 0.75, label = 'dish' }) {
  const [cam, setCam] = useState(false), [err, setErr] = useState('');
  const coarse = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const take = async f => { if (!f) return; try { onPhoto(await fileToDataUrl(f, max, q)); setErr(''); } catch (x) { setErr(x.message || 'That photo could not be read.'); } };
  const hid = { position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' };
  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="row" style={{ gap: 8 }}>
        {coarse
          ? <label className="btn" style={{ flex: 1, position: 'relative', overflow: 'hidden' }} data-testid="photo-snap"><Ic n="camera" s={18} />{has ? 'Retake photo' : 'Take photo'}<input type="file" accept="image/*" capture="environment" aria-label={`Take a photo of the ${label}`} style={hid} onChange={e => { const f = e.target.files[0]; e.target.value = ''; take(f); }} /></label>
          : <button type="button" className="btn" style={{ flex: 1 }} data-testid="photo-snap" onClick={() => setCam(true)}><Ic n="camera" s={18} />{has ? 'Retake photo' : 'Take photo'}</button>}
        <label className="btn sec" style={{ flex: 1, position: 'relative', overflow: 'hidden' }} data-testid="photo-pick"><Ic n="image" s={18} />Choose from device<input type="file" accept="image/*" aria-label={`Choose a photo of the ${label}`} style={hid} onChange={e => { const f = e.target.files[0]; e.target.value = ''; take(f); }} /></label>
      </div>
      {err && <div role="alert" className="xs" style={{ color: 'var(--danger)', fontWeight: 600 }}>{err}</div>}
      {cam && <Snap onClose={() => setCam(false)} onFile={f => { setCam(false); take(f); }} onFail={m => { setCam(false); setErr(m); }} />}
    </div>
  );
}

function Snap({ onClose, onFile, onFail }) {
  const v = useRef(), st = useRef(), [ready, setReady] = useState(false), [msg, setMsg] = useState('Starting the camera…');
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nocam');
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
        if (dead) { s.getTracks().forEach(t => t.stop()); return; }
        st.current = s; v.current.srcObject = s; await v.current.play(); setReady(true); setMsg('');
      } catch (e) { if (!dead) onFail('The camera is blocked or missing here (embedded pages often block it). Use "Choose from device", or open the app in its own tab to allow the camera.'); }
    })();
    return () => { dead = true; if (st.current) st.current.getTracks().forEach(t => t.stop()); };
  }, []);
  const snap = () => { const el = v.current, c = document.createElement('canvas'); c.width = el.videoWidth; c.height = el.videoHeight; c.getContext('2d').drawImage(el, 0, 0); c.toBlob(b => b && onFile(new File([b], 'snap.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.9); };
  return (
    <Sheet close={onClose} label="Take a photo">
      <h2 className="d" style={{ marginBottom: 10 }}>Take a photo</h2>
      <div style={{ borderRadius: 16, overflow: 'hidden', background: '#000', minHeight: 200 }}><video ref={v} playsInline muted style={{ width: '100%', display: 'block' }} /></div>
      {msg && <div className="sm muted" style={{ marginTop: 8 }}>{msg}</div>}
      <div className="row" style={{ gap: 8, marginTop: 12 }}><button type="button" className="btn sec" onClick={onClose}>Cancel</button><button type="button" className="btn" disabled={!ready} data-testid="photo-shutter" onClick={snap}><Ic n="camera" s={18} />Snap</button></div>
    </Sheet>
  );
}

/* Record a short video clip (up to 20 seconds, low bitrate so it stays small). Used for evidence. If the camera is blocked
   the person can still choose a short clip from the device. */
export function VideoPick({ onVideo, maxSec = 20 }) {
  const [rec, setRec] = useState(false), [err, setErr] = useState('');
  const toUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('That clip could not be read.')); r.readAsDataURL(b); });
  const take = async f => { if (!f) return; if (!/^video\//.test(f.type)) return setErr('Choose a video file.'); if (f.size > 6 * 1024 * 1024) return setErr('That clip is too big (' + Math.round(f.size / 1048576) + ' MB). Keep it to about 20 seconds, under 6 MB.'); try { onVideo(await toUrl(f)); setErr(''); } catch (x) { setErr(x.message); } };
  return (
    <div className="col" style={{ gap: 8, flex: 1 }}>
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn" style={{ flex: 1 }} data-testid="video-rec" onClick={() => setRec(true)}><Ic n="camera" s={18} />Record video</button>
        <label className="btn sec" style={{ flex: 1, position: 'relative', overflow: 'hidden' }} data-testid="video-pick"><Ic n="image" s={18} />Choose clip<input type="file" accept="video/*" aria-label="Choose a short video from the device" onChange={e => { take(e.target.files[0]); e.target.value = ''; }} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }} /></label>
      </div>
      {err && <div role="alert" className="xs" style={{ color: 'var(--danger)', fontWeight: 600 }}>{err}</div>}
      {rec && <Recorder maxSec={maxSec} onClose={() => setRec(false)} onBlob={async b => { setRec(false); await take(new File([b], 'clip.webm', { type: b.type || 'video/webm' })); }} onFail={m => { setRec(false); setErr(m); }} />}
    </div>
  );
}

function Recorder({ maxSec, onClose, onBlob, onFail }) {
  const v = useRef(), st = useRef(), mr = useRef(), chunks = useRef([]), [ready, setReady] = useState(false), [on, setOn] = useState(false), [secs, setSecs] = useState(0);
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('nocam');
        let s; try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 } }, audio: true }); } catch (e) { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 } }, audio: false }); }
        if (dead) { s.getTracks().forEach(t => t.stop()); return; }
        st.current = s; v.current.srcObject = s; await v.current.play(); setReady(true);
      } catch (e) { if (!dead) onFail('The camera is blocked or missing here. Use "Choose clip", or open the app in its own tab to allow the camera.'); }
    })();
    return () => { dead = true; if (st.current) st.current.getTracks().forEach(t => t.stop()); };
  }, []);
  useEffect(() => { if (!on) return undefined; const t = setInterval(() => setSecs(x => x + 1), 1000); return () => clearInterval(t); }, [on]);
  useEffect(() => { if (on && secs >= maxSec) stop(); });
  const start = () => { chunks.current = []; const m = new MediaRecorder(st.current, { videoBitsPerSecond: 450000, audioBitsPerSecond: 32000 }); m.ondataavailable = e => e.data && e.data.size && chunks.current.push(e.data); m.onstop = () => onBlob(new Blob(chunks.current, { type: m.mimeType || 'video/webm' })); mr.current = m; m.start(500); setOn(true); };
  const stop = () => { if (mr.current && mr.current.state !== 'inactive') mr.current.stop(); setOn(false); };
  return (
    <Sheet close={on ? () => {} : onClose} label="Record a video">
      <h2 className="d" style={{ marginBottom: 10 }}>Record a video</h2>
      <div style={{ borderRadius: 16, overflow: 'hidden', background: '#000', minHeight: 200 }}><video ref={v} playsInline muted style={{ width: '100%', display: 'block' }} /></div>
      <div className="sm muted" style={{ marginTop: 8 }} role="status">{on ? 'Recording ' + secs + ' s of ' + maxSec + ' s' : ready ? 'Up to ' + maxSec + ' seconds. Sound is recorded if you allow the microphone.' : 'Starting the camera…'}</div>
      <div className="row" style={{ gap: 8, marginTop: 12 }}><button type="button" className="btn sec" disabled={on} onClick={onClose}>Cancel</button>{on ? <button type="button" className="btn" data-testid="video-stop" onClick={stop}>Stop and save</button> : <button type="button" className="btn" disabled={!ready} data-testid="video-start" onClick={start}>Start recording</button>}</div>
    </Sheet>
  );
}
