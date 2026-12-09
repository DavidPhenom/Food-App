import React, { useEffect, useRef, useState } from 'react';
import { useStore, A } from '../store';
import { Banner, Toggle, Ic } from '../core/ui';

/* Chef side: a switch. While it is on, one small still picture is taken every few seconds and shown to the customer on this booking. */
export function CookCamChef({ b }) {
  const s = useStore(), on = !!(s.cookCam && s.cookCam[b.id]), v = useRef(), st = useRef(), [err, setErr] = useState(''), [n, setN] = useState(0);
  useEffect(() => {
    if (!on) return undefined; let dead = false, timer;
    (async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('x');
        const m = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 480 } }, audio: false });
        if (dead) { m.getTracks().forEach(t => t.stop()); return; }
        st.current = m; v.current.srcObject = m; await v.current.play(); setErr('');
        const grab = () => { const el = v.current; if (!el || !el.videoWidth) return; const c = document.createElement('canvas'), w = 360; c.width = w; c.height = Math.round(w * el.videoHeight / el.videoWidth); c.getContext('2d').drawImage(el, 0, 0, c.width, c.height); const u = c.toDataURL('image/jpeg', 0.5); if (u.length < 85000) { A.cookcam.push(b.id, u); setN(x => x + 1); } };
        setTimeout(grab, 800); timer = setInterval(grab, 6000);
      } catch (e) { if (!dead) { setErr('The camera is blocked or missing here, so the customer cannot see anything. Allow the camera for this site, or open the app in its own tab.'); } }
    })();
    return () => { dead = true; clearInterval(timer); if (st.current) st.current.getTracks().forEach(t => t.stop()); };
  }, [on, b.id]);
  return (
    <div className="card col" style={{ padding: 16, gap: 8 }} data-testid="cookcam-chef">
      <div className="row between"><b style={{ fontSize: 16 }}><Ic n="camera" s={16} /> Cooking camera</b><Toggle on={on} set={x => A.cookcam.setOn(b.id, x)} label="Show the customer my cooking" /></div>
      <div className="xs muted">Optional. When it is on, the customer on this booking can watch a picture of your cooking that refreshes every few seconds. Nobody else sees it. Pictures are not saved or recorded, and it stops when you switch it off or leave this page. Keep faces and other people out of the frame.</div>
      {on && <div style={{ borderRadius: 12, overflow: 'hidden', background: '#000', maxWidth: 240 }}><video ref={v} playsInline muted style={{ width: '100%', display: 'block' }} /></div>}
      {on && !err && <div className="xs" role="status" style={{ color: 'var(--ok)' }}>On. {n ? 'Last picture sent just now.' : 'Starting…'}</div>}
      {err && <div role="alert" className="xs" style={{ color: 'var(--danger)', fontWeight: 600 }}>{err}</div>}
    </div>
  );
}

/* Customer side: appears only while the chef has it on. */
export function CookCamCustomer({ b }) {
  const s = useStore(), [open, setOpen] = useState(false), [, tick] = useState(0), cam = A.cookcam.get(b.id), on = !!(s.cookCam && s.cookCam[b.id]);
  useEffect(() => { A.cookcam.watch(b.id); const t = setInterval(() => { A.cookcam.watch(b.id); tick(x => x + 1); }, 5000); return () => clearInterval(t); }, [b.id]);
  const age = cam.ts ? Math.max(0, Math.round((Date.now() - cam.ts) / 1000)) : null;
  if (!on || (age != null && age > 30)) return null;
  return (
    <div className="card col" style={{ padding: 16, gap: 8 }} data-testid="cookcam-customer">
      <div className="row between"><b style={{ fontSize: 16 }}><Ic n="camera" s={16} /> Watch the kitchen</b>{open ? <button type="button" className="btn sec sm" onClick={() => setOpen(false)}>Hide</button> : <button type="button" className="btn sm" data-testid="cookcam-watch" onClick={() => setOpen(true)}>Watch</button>}</div>
      <div className="xs muted">The chef has switched the cooking camera on. It is a picture that refreshes every few seconds, not a recording. Only you see it.</div>
      {open && (cam.frame ? <><img src={cam.frame} alt="What the chef is cooking now" style={{ width: '100%', borderRadius: 12, background: '#000' }} /><div className="xs muted" role="status">Updated {age} s ago</div></> : <Banner kind="info">Waiting for the first picture…</Banner>)}
    </div>
  );
}
