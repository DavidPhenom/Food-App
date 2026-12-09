import React, { useState } from 'react';
import { ROLES, LOGIN } from '../../data/roles';
import * as D from './data';
import { A } from '../../store';
import { toast } from '../../core/ui';
import * as TP from '../../data/totp';
import { useAdmin, Badge, Btn, Card, Table } from './ui';
import { FormAsk } from './docs';

export function TwoStepBox({ phone }) {
  const [st, setSt] = useState(A.mfa.status()), [setup, setSetup] = useState(null), [code, setCode] = useState(''), [pw, setPw] = useState(''), [off, setOff] = useState(false), [err, setErr] = useState('');
  const refresh = () => setSt(A.mfa.status());
  const begin = () => { const r = A.mfa.begin(); if (r.error) return setErr(r.error); setSetup(r); setCode(''); setErr(''); refresh(); };
  const confirm = () => { const r = A.mfa.confirm(code); if (r.error) return setErr(r.error); setSetup(null); setCode(''); setErr(''); refresh(); toast('Two-step sign-in is on'); };
  const turnOff = () => { const r = A.mfa.disable(pw, code); if (r.error) return setErr(r.error); setOff(false); setPw(''); setCode(''); setErr(''); refresh(); toast('Two-step sign-in is off'); };
  const inp = { className: phone ? 'input' : 'av-input', style: { maxWidth: 220 }, inputMode: 'numeric', maxLength: 7 };
  return (<div className="col" style={{ gap: 10 }}>
    <div className="row" style={{ gap: 8 }}><b>Two-step sign-in</b>{st.on ? <Badge kind="ok">On</Badge> : <Badge kind="grey">Off</Badge>}</div>
    <div className={phone ? 'xs muted' : 'sub'}>After your password, the app asks for a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy). It protects the account if the password leaks. Each code works once.</div>
    {err && <div role="alert" style={{ color: 'var(--danger, #b42318)', fontWeight: 600 }}>{err}</div>}
    {!st.on && !setup && <div><Btn kind="pri" onClick={begin}>Turn on two-step sign-in</Btn></div>}
    {setup && <div className="col" style={{ gap: 8 }}>
      <div>1. In your authenticator app choose “Enter a setup key” and type this key (spaces do not matter):</div>
      <code style={{ fontSize: 17, letterSpacing: 1, wordBreak: 'break-all', padding: 10, background: 'var(--surface2, #f3f4f6)', borderRadius: 10 }}>{TP.group(setup.secret)}</code>
      <a className="link" href={setup.uri}>Open in my authenticator app</a>
      <div>2. Type the 6-digit code the app shows now:</div>
      <input {...inp} aria-label="Code from your app" value={code} onChange={e => setCode(e.target.value.replace(/[^\d ]/g, ''))} placeholder="123456" />
      <div className="row" style={{ gap: 8 }}><Btn kind="pri" disabled={code.replace(/\s/g, '').length !== 6} onClick={confirm}>Confirm and turn on</Btn><Btn onClick={() => { A.mfa.cancel(); setSetup(null); setErr(''); refresh(); }}>Cancel</Btn></div>
      <div className={phone ? 'xs muted' : 'sub'}>Keep the key somewhere safe. If you lose your phone, the Super admin can reset your two-step sign-in.</div></div>}
    {st.on && !off && <div><Btn onClick={() => { setOff(true); setErr(''); }}>Turn off</Btn></div>}
    {st.on && off && <div className="col" style={{ gap: 8 }}><input {...inp} type="password" inputMode="text" maxLength={64} aria-label="Your password" placeholder="Your password" value={pw} onChange={e => setPw(e.target.value)} /><input {...inp} aria-label="Code from your app" value={code} onChange={e => setCode(e.target.value.replace(/[^\d ]/g, ''))} placeholder="123456" /><div className="row" style={{ gap: 8 }}><Btn kind="pri" onClick={turnOff}>Turn off</Btn><Btn onClick={() => { setOff(false); setErr(''); }}>Cancel</Btn></div></div>}
  </div>);
}
export default function Security() {
  const { s } = useAdmin(), [ask, setAsk] = useState(null), list = A.mfa.list();
  return (<>
    <div className="av-note">Two-step sign-in is recorded on this browser. It does not replace the server’s own sign-in rules, and the key is stored with the account here, so use it with the device-level protection you would use for any shared computer.</div>
    <Card title="Your role's sign-in rule" sub={ROLES[D.adminRoleOf(s)].label}><div className="sm"><b>{LOGIN(D.adminRoleOf(s)).level} level.</b> {LOGIN(D.adminRoleOf(s)).why}</div><div className="sub">You also see only the sections your work needs. Ask the Super admin if something is missing.</div></Card>
    <Card title="My account"><TwoStepBox /></Card>
    <Card title="Who has it on" sub="Admin and restaurant accounts" pad={false}><Table rows={list} empty="No admin or restaurant accounts." cols={[{ k: 'e', h: 'Account', r: a => <>{a.email}<div className="sub">{a.role}</div></> }, { k: 'o', h: 'Two-step', r: a => a.on ? <Badge kind="ok">On{a.since ? ' since ' + new Date(a.since).toLocaleDateString('en-GB') : ''}</Badge> : <Badge kind="grey">Off</Badge> }, { k: 'x', h: '', r: a => a.on && a.email !== s.session.email ? <Btn sm onClick={() => setAsk(a)}>Reset (lost phone)</Btn> : null }]} /></Card>
    {ask && <FormAsk title={'Reset two-step for ' + ask.email} text="Use this only after you have checked it is really them, for example a lost phone. They can turn it on again afterwards. This is recorded in the audit log." label="Reset" onNo={() => setAsk(null)} init={{}} fields={[{ k: 'reason', label: 'Why', type: 'area', required: true }]} onYes={v => { const r = A.mfa.reset(ask.email, v.reason); if (r && r.error) toast(r.error, 'error'); else { toast('Reset'); setAsk(null); } }} />}
  </>);
}
