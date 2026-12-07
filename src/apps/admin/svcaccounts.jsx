import React, { useState, useEffect, useCallback } from 'react';
import { toast } from '../../core/ui';
import { A } from '../../store';
import { Badge, Btn, Card, Field, Switch } from './ui';

/* Super admin only. Paste a key, choose "switch on now" or "save only", switch accounts and whole services on or off, remove them.
   Keys are encrypted on the server and never shown again; only the last 4 characters are. */
const inp = { width: '100%', minHeight: 40, borderRadius: 8, border: '1px solid var(--line, #cfd8d3)', padding: '8px 10px', font: 'inherit', background: 'transparent', color: 'inherit', boxSizing: 'border-box' };

function AddForm({ g, onDone }) {
  const [svc, setSvc] = useState(g.services[0].id), [label, setLabel] = useState(''), [vals, setVals] = useState({}), [mode, setMode] = useState('auto'), [busy, setBusy] = useState(false);
  const def = g.services.find(x => x.id === svc) || g.services[0];
  const save = async () => { setBusy(true); const r = await A.acct.svc.add(def.id, label, vals, mode === 'auto'); setBusy(false); if (r.error) return toast(r.error, 'error'); toast(mode === 'auto' ? def.label + ' added and switched on' : def.label + ' saved, switched off'); setVals({}); setLabel(''); onDone(); };
  return (<div className="col" style={{ gap: 10, borderTop: '1px solid var(--line, #dfe6e2)', paddingTop: 12, marginTop: 8 }}>
    <b>Add an account</b>
    {g.services.length > 1 && <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{g.services.map(x => <button key={x.id} type="button" className={'btn' + (x.id === svc ? '' : ' ghost')} style={{ width: 'auto', padding: '0 14px', minHeight: 36 }} onClick={() => { setSvc(x.id); setVals({}); }}>{x.label}</button>)}</div>}
    <div className="av-hint">{def.help}</div>
    <Field label="Name (so you can tell them apart)"><input style={inp} value={label} placeholder={def.label + ' account 1'} onChange={e => setLabel(e.target.value)} /></Field>
    {def.fields.map(f => <Field key={f.k} label={f.label}>{f.area ? <textarea style={{ ...inp, minHeight: 110, fontFamily: 'monospace', fontSize: 12 }} placeholder={f.ph} value={vals[f.k] || ''} onChange={e => setVals({ ...vals, [f.k]: e.target.value })} /> : <input style={inp} type={f.secret ? 'password' : 'text'} autoComplete="off" spellCheck={false} placeholder={f.ph} value={vals[f.k] || ''} onChange={e => setVals({ ...vals, [f.k]: e.target.value })} />}</Field>)}
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <button type="button" className={'btn' + (mode === 'auto' ? '' : ' ghost')} style={{ width: 'auto', padding: '0 14px', minHeight: 36 }} onClick={() => setMode('auto')}>Switch on right away</button>
      <button type="button" className={'btn' + (mode === 'manual' ? '' : ' ghost')} style={{ width: 'auto', padding: '0 14px', minHeight: 36 }} onClick={() => setMode('manual')}>Save only, I will switch it on</button>
      <Btn kind="pri" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save account'}</Btn></div>
  </div>);
}

function Group({ g, reload }) {
  const [open, setOpen] = useState(false), [to, setTo] = useState(''), [busy, setBusy] = useState(false);
  const flip = async (a, enabled) => { const r = await A.acct.svc.set(a.id, { enabled }); if (r.error) return toast(r.error, 'error'); reload(); };
  const del = async a => { if (!window.confirm('Remove "' + a.label + '"? The key is deleted from the server.')) return; const r = await A.acct.svc.remove(a.id); if (r.error) return toast(r.error, 'error'); reload(); };
  const master = async on => { const r = await A.acct.svc.group(g.id, on); if (r.error) return toast(r.error, 'error'); toast(g.label + (on ? ' switched on' : ' switched off')); reload(); };
  const test = async () => { setBusy(true); const r = g.id === 'mail' ? await A.acct.svc.testMail(to) : await A.acct.svc.testSms(to); setBusy(false); if (r.error) return toast(r.error, 'error'); toast(r.sent === false ? 'Not sent: ' + (r.error || 'check the account') : 'Test sent'); };
  const nothing = g.live === 0 && g.on;
  return (<Card title={g.label} sub={g.services.map(x => x.what).filter((v, i, a) => a.indexOf(v) === i && v.toLowerCase().indexOf(g.label.toLowerCase()) !== 0).join(' · ') || undefined}>
    <div className="row" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      <Switch on={g.on} onChange={master} label={'Use ' + g.label} /><b>{g.on ? 'On' : 'Off: testing over, nothing here is used'}</b>
      {g.live != null && g.on && <Badge kind={nothing ? 'warn' : 'ok'}>{g.live} working now</Badge>}{g.fromEnvironment ? <span className="av-hint">{g.fromEnvironment} set in the server's settings (Render) · switched off here too when the switch is off</span> : null}
    </div>
    <ul className="av-list tight" style={{ marginTop: 8 }}>{g.accounts.length === 0 && <li className="av-hint">No account saved here yet.</li>}
      {g.accounts.map(a => <li key={a.id}><div className="row-static"><span className="grow"><b>{a.label}</b><em>{a.name}{a.detail ? ' · ' + a.detail : ''}{a.masked ? ' · key ' + a.masked : ''} · added by {a.by}</em></span><Badge kind={a.enabled ? 'ok' : 'neutral'}>{a.enabled ? 'On' : 'Off'}</Badge><Switch on={a.enabled} onChange={v => flip(a, v)} label={'Switch ' + a.label} /><Btn sm kind="danger" onClick={() => del(a)}>Remove</Btn></div></li>)}</ul>
    {(g.id === 'mail' || g.id === 'sms') && <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}><input style={{ ...inp, maxWidth: 260 }} placeholder={g.id === 'mail' ? 'your email, to test' : '0803…, to test'} value={to} onChange={e => setTo(e.target.value)} /><Btn sm onClick={test} disabled={busy || !to}>{busy ? 'Sending…' : 'Send a test'}</Btn></div>}
    <div style={{ marginTop: 10 }}>{open ? <AddForm g={g} onDone={() => { setOpen(false); reload(); }} /> : <Btn kind="pri" onClick={() => setOpen(true)}>+ Add an account</Btn>}</div>
  </Card>);
}

export function ServiceAccountsPage() {
  const [d, setD] = useState(null), [er, setEr] = useState('');
  const reload = useCallback(async () => { const r = await A.acct.svc.list(); if (r.error) { setEr(r.error); return; } setEr(''); setD(r); }, []);
  useEffect(() => { reload(); }, [reload]);
  const on = A.acct && A.acct.on && A.acct.on();
  if (!on) return <Card title="Service accounts"><div className="av-note amber">This page works on the live server. Sign in through the staff page (/admin) of the real app, as a super admin.</div></Card>;
  if (er) return <Card title="Service accounts"><div className="av-note bad">{er}</div><Btn onClick={reload}>Try again</Btn></Card>;
  if (!d) return <Card title="Service accounts"><div className="av-hint">Loading…</div></Card>;
  const db = d.infra.database || {}, neon = d.infra.mirrorOn;
  return (<div className="col" style={{ gap: 14 }}>
    <div className="av-note">Super admin only. Paste a key, choose "switch on right away" or "save only", and switch any account or whole service on or off when testing is over. Changes apply to the live server at once, with no redeploy. Keys are locked on the server and never shown again; every change is in the audit log.</div>
    <Card title="Database (Neon) and hosting (Render, Cloudflare)" sub="These run the server itself, so they are set where it is hosted">
      <div className="col" style={{ gap: 8 }}>
        <div>Storage: <b>{d.infra.storage}</b>{db.primary ? <> · using database <b>{db.primary}</b>{db.paused ? ' (mirror paused)' : db.mirrorOk ? ' · second database in step' : ' · second database not in step'}</> : null} · this copy: <b>{d.infra.instance || 'single'}</b> · version <b>{d.infra.version}</b></div>
        <div className="row" style={{ gap: 10, alignItems: 'center' }}><Switch on={neon} onChange={async v => { const r = await A.acct.svc.group('neon', v); if (r.error) return toast(r.error, 'error'); toast(v ? 'Second-database mirror and automatic switch are on' : 'Second-database mirror and automatic switch are off'); reload(); }} label="Mirror to the second database" /><b>Mirror to a second Neon account and switch over by itself if the first runs out</b></div>
        <div className="av-hint">A second Neon account is added by pasting its address as <b>DATABASE_URL_2</b> in Render's settings (the app cannot change the database it is running on). A second Render account: deploy the same blueprint there with the same FV_SECRET and database, then add its address under "Server copies" below. A new Cloudflare Pages site: add its address under "Websites" below.</div>
      </div></Card>
    {d.groups.map(g => <Group key={g.id} g={g} reload={reload} />)}
  </div>);
}
