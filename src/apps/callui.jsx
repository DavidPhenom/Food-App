import React, { useEffect, useRef } from 'react';
import { useStore } from '../store';
import { Ic } from '../core/ui';
import { useCall, start, accept, hang, mute, checkIncoming, setAudioEl, canCallLive } from '../core/voicecall';

const fmt = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

/* A phone button for the chat sheet. */
export function CallBtn({ order, to, label, role, disabled, why }) {
  const c = useCall(), busy = c.phase !== 'idle';
  return <button type="button" className="btn sm" data-testid={'call-' + to} disabled={disabled || busy} title={why || ''} onClick={() => start({ order, to, label, role })} aria-label={'Call ' + label}><Ic n="phone" s={15} /> {label}</button>;
}

/* Sits inside the phone: listens for calls while idle, shows the ringing and in-call screens. */
export function CallHost({ role }) {
  const s = useStore(), c = useCall(), a = useRef();
  useEffect(() => { setAudioEl(a.current); }, []);
  useEffect(() => { if (!canCallLive(role)) return undefined; checkIncoming(role); const t = setInterval(() => checkIncoming(role), 4000); return () => clearInterval(t); }, [role, s.srv && s.srv.on]);
  const on = c.phase !== 'idle';
  return (<>
    <audio ref={a} autoPlay playsInline />
    {on && <div role="dialog" aria-modal="true" aria-label="Voice call" data-testid="call-screen" style={{ position: 'absolute', inset: 0, zIndex: 80, background: 'var(--ink, #10241b)', color: '#fff', display: 'grid', alignContent: 'center', justifyItems: 'center', gap: 14, padding: 24, textAlign: 'center' }}>
      <div style={{ width: 84, height: 84, borderRadius: '50%', background: 'rgba(255,255,255,.14)', display: 'grid', placeItems: 'center' }}><Ic n="phone" s={36} c="#fff" /></div>
      <div><div style={{ fontSize: 22, fontWeight: 700 }}>{c.label || 'Call'}</div>
        <div role="status" aria-live="polite" data-testid="call-status" style={{ opacity: .85, marginTop: 4 }}>{({ 'ringing-out': 'Calling…', 'ringing-in': 'is calling you', connecting: 'Connecting…', active: fmt(c.secs), ended: c.error || c.reason || 'Call ended' })[c.phase]}</div></div>
      {c.demo && <div className="xs" style={{ opacity: .8, maxWidth: 260 }}>Demo call. There is no audio and nobody is on the other end. With the live server on, this connects the two phones.</div>}
      {c.phase === 'active' && !c.demo && <div className="xs" style={{ opacity: .7 }}>Not recorded. Your number is not shown.</div>}
      <div className="row" style={{ gap: 18, marginTop: 10 }}>
        {c.phase === 'ringing-in' && <button type="button" className="iconbtn" data-testid="call-accept" aria-label="Answer" onClick={accept} style={{ width: 64, height: 64, background: '#1a9d5a', color: '#fff' }}><Ic n="phone" s={26} /></button>}
        {['active', 'connecting'].includes(c.phase) && <button type="button" className="iconbtn" data-testid="call-mute" aria-pressed={c.muted} aria-label={c.muted ? 'Unmute' : 'Mute'} onClick={mute} style={{ width: 56, height: 56, background: c.muted ? '#fff' : 'rgba(255,255,255,.18)', color: c.muted ? '#10241b' : '#fff' }}><Ic n="mic-off" s={22} /></button>}
        {c.phase !== 'ended' && <button type="button" className="iconbtn" data-testid="call-end" aria-label={c.phase === 'ringing-in' ? 'Decline' : 'End call'} onClick={() => hang()} style={{ width: 64, height: 64, background: '#c0392b', color: '#fff' }}><Ic n="phone" s={26} /></button>}
      </div>
    </div>}
  </>);
}
