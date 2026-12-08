import React, { useState, useEffect } from 'react';
import { useStore } from '../store';
import { req, srvOn, tokenOf } from '../store/server';
import { bioSupported, addDevice } from '../core/biometric';
import { Ic, PasswordInput } from '../core/ui';
import { toast } from '../core/toast';
import { announce } from '../core/access';

/* Settings: pay with fingerprint or face. Nothing is typed or spoken at payment time. */
export function BiometricBox() {
  const s = useStore(), role = s.session.role, live = (() => { try { return !!(srvOn() && tokenOf(role)); } catch (e) { return false; } })();
  const [info, setInfo] = useState(null), [can, setCan] = useState(true), [mode, setMode] = useState(''), [f, setF] = useState({ login: '', pay: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const call = (p, b) => req('POST', p, b, role), refresh = () => req('GET', '/me/passkey', null, role).then(setInfo).catch(() => setInfo(null));
  useEffect(() => { bioSupported().then(setCan); if (live) refresh(); }, []);
  const done = m => { setMode(''); setF({ login: '', pay: '' }); setErr(''); refresh(); toast(m); announce(m); };
  const run = async fn => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(e.message || 'That did not work.'); announce(e.message || 'That did not work.', { urgent: true }); } setBusy(false); };
  const add = () => run(async () => { await addDevice(call, { loginPassword: f.login, payPw: f.pay || undefined, name: /iphone|ipad/i.test(navigator.userAgent) ? 'My iPhone' : /android/i.test(navigator.userAgent) ? 'My Android phone' : 'This device' }); done('Fingerprint or face is on for payments'); });
  const remove = k => run(async () => { await call('/me/passkey/remove', { id: k.id, loginPassword: f.login, payPw: f.pay || undefined }); done('Device removed'); });
  const only = v => run(async () => { await call('/me/passkey/policy', { only: v, loginPassword: f.login, payPw: f.pay || undefined }); done(v ? 'Payments now need your fingerprint or face only' : 'Payments also accept the payment password'); });
  const has = info && info.keys && info.keys.length > 0;
  return (
    <div className="card col" style={{ padding: 16, gap: 10 }} data-testid="bio-box">
      <div className="row" style={{ gap: 12 }}><Ic n="shield" s={20} /><div className="grow"><b className="sm">Pay with fingerprint or face</b><div className="xs muted">{!live ? 'Works when you are signed in to the live FoodVerse server.' : !can && !has ? 'This phone or browser has no fingerprint or face check we can use here.' : has ? 'On. Every payment is approved by your fingerprint or face. Nothing to type or say out loud.' : 'Approve payments by touch or look, instead of typing or saying a password. Best for people who use a screen reader or voice.'}</div></div></div>
      {live && info && info.ready === false && <div className="xs muted">This server is not set up for it yet.</div>}
      {live && info && info.ready !== false && !mode && <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {can && (info.keys || []).length < 5 && <button type="button" className="btn sec sm" style={{ width: 'auto' }} data-testid="bio-add" onClick={() => setMode('add')}>{has ? 'Add another device' : 'Turn on'}</button>}
        {has && <button type="button" className="btn sec sm" style={{ width: 'auto' }} role="switch" aria-checked={!!info.only} data-testid="bio-only" onClick={() => setMode(info.only ? 'open' : 'only')}>{info.only ? 'Only fingerprint or face: on' : 'Only fingerprint or face: off'}</button>}
      </div>}
      {has && !mode && <div className="col" style={{ gap: 6 }}>{info.keys.map(k => <div key={k.id} className="row between sm"><span>{k.name}{k.last ? '' : ' (not used yet)'}</span><button type="button" className="btn ghost sm" style={{ width: 'auto' }} aria-label={'Remove ' + k.name} onClick={() => setMode('rm:' + k.id)}>Remove</button></div>)}</div>}
      {mode && <div className="col" style={{ gap: 8 }} data-testid="bio-form">
        <div className="xs muted">{mode === 'add' ? 'Enter your login password. Then the phone will ask for your fingerprint or face once.' : 'Enter your login password to confirm.'}</div>
        <PasswordInput placeholder="Your login password" aria-label="Login password" value={f.login} onChange={e => { setF({ ...f, login: e.target.value }); setErr(''); }} />
        {mode !== 'add' && null}
        {err && <div className="sm" role="alert" style={{ color: 'var(--danger)' }}>{err}</div>}
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn sm" style={{ width: 'auto' }} disabled={busy || !f.login} data-testid="bio-go" onClick={() => (mode === 'add' ? add() : mode === 'only' ? only(true) : mode === 'open' ? only(false) : remove({ id: mode.slice(3) }))}>{busy ? 'Working…' : mode === 'add' ? 'Continue' : 'Confirm'}</button>
          <button type="button" className="btn ghost sm" style={{ width: 'auto' }} onClick={() => { setMode(''); setErr(''); }}>Cancel</button>
        </div>
      </div>}
    </div>
  );
}
