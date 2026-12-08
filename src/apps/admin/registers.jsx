import React, { useState } from 'react';
import { A, REGISTERS } from '../../store';
import { regsOf, fmtM } from '../../data/regs';
import { toast } from '../../core/ui';
import { Badge, Btn, Card, Table, Drawer, Ask, Field, useAdmin } from './ui';
import { FilePick, FormAsk, EvFiles } from './docs';

const tone = st => (/Pending|Proposed|Received|Discovered|New|Open$|Draft|Under review|Test overdue|Down|Degraded|Incident open|Flagged|Failed|Retry/.test(st) ? 'amber' : /Reject|Suspend|Disabled|Rolled|Chargeback|Restrict/.test(st) ? 'red' : /Active|Healthy|Live|Published|Approved|Closed|Resolved|Completed|Verified|Applied|Settled|Contained|Notified|Assessed|Accepted/.test(st) ? 'ok' : 'grey');
const days = d => Math.round((new Date(d) - Date.now()) / 864e5);
const dateCell = (d, soon = 60) => { if (!d) return '—'; const n = days(d); return <>{d}{n < 0 ? <> <Badge kind="red">Overdue</Badge></> : n <= soon ? <> <Badge kind="amber">{n} days</Badge></> : null}</>; };
const yes = v => (v ? 'Yes' : <span className="sub">No</span>);

/* How each field is shown. Anything not listed is plain text. */
const show = (g, f, r) => {
  const [k, , t] = f, v = r[k];
  if (t === 'date') return dateCell(v, /lic|end|rev|due|dl/.test(k) ? 60 : -1);
  if (t === 'bool') return yes(v);
  if (k === 'g' || k === 'c' || k === 'a' || k === 'diff') return k === 'diff' ? (v ? <Badge kind="red">{fmtM(v)}</Badge> : 'None') : fmtM(v);
  if (k === 'v') return 'v' + v;
  return v === '' || v == null ? '—' : String(v);
};

export function Registers() {
  const { s } = useAdmin(), groups = [...new Set(REGISTERS.map(g => g.group))];
  const [rid, setRid] = useState('restaurants'), [ask, setAsk] = useState(null), [add, setAdd] = useState(null), [hist, setHist] = useState(null), [addFiles, setAddFiles] = useState([]), [evFor, setEvFor] = useState(null);
  const g = REGISTERS.find(x => x.id === rid), rows = regsOf(s)[rid] || [];
  const run = (r, ok) => { if (r && r.error) return toast(r.error, 'error'); toast(ok); };
  return (<div className="av-stack">
    <div className="av-note"><b>Starter records.</b> The rows below are examples to show how each register works. Add your own records, and every action is checked against your role, needs a written reason, and is signed in the audit log.</div>
    <div className="av-toolbar" style={{ flexWrap: 'wrap', gap: 14 }}>{groups.map(gr => <div key={gr} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}><b className="sub" style={{ minWidth: 86 }}>{gr}</b>{REGISTERS.filter(x => x.group === gr).map(x => <button key={x.id} type="button" className={'av-btn sm' + (x.id === rid ? ' pri' : '')} aria-pressed={x.id === rid} onClick={() => setRid(x.id)}>{x.nav}</button>)}</div>)}</div>
    <Card title={g.nav} sub={g.note} pad={false} right={<Btn kind="pri" sm icon="plus" onClick={() => setAdd(Object.fromEntries(g.fields.map(f => [f[0], f[2] === 'sel' ? f[3][0] : f[2] === 'bool' ? false : ''])))}>Add record</Btn>}>
      <Table rows={rows} empty="No records yet." cols={[{ k: 'id', h: 'Record', r: r => <><b className="mono">{r.id}</b>{r.demo ? <div className="sub">Example</div> : null}</> }, ...g.fields.map(f => ({ k: f[0], h: f[1], r: r => show(g, f, r) })), { k: 'st', h: 'Status', r: r => <Badge kind={tone(r.st)}>{r.st}</Badge> },
        { k: 'a', h: '', r: r => <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{g.acts.map((a, i) => a[1].includes(r.st) ? <Btn key={i} sm onClick={() => setAsk({ r, i })}>{a[0]}</Btn> : null)}{(r.hist || []).length ? <Btn sm onClick={() => setHist(r)}>History</Btn> : null}<Btn sm onClick={() => setEvFor(r)}>{(r.files || []).length ? 'Evidence (' + r.files.length + ')' : 'Evidence'}</Btn></span> }]} />
    </Card>
    {ask && ask.r && <Ask title={g.acts[ask.i][0] + ' ' + ask.r.id + '?'} text={g.nav} field="Reason (at least 10 characters)" required label="Confirm" onNo={() => setAsk(null)} onYes={v => { const r = A.reg.act(rid, ask.r.id, ask.i, v); run(r, ask.r.id + ': ' + g.acts[ask.i][0].toLowerCase() + ' done'); if (!r.error) setAsk(null); }} />}
    {hist && <Drawer title={'History of ' + hist.id} onClose={() => setHist(null)}><ul className="av-list">{[...(rows.find(x => x.id === hist.id) || hist).hist.slice().reverse().map((h, i) => <li key={i}><div className="grow"><b>{h.act}</b> <span className="sub">{h.from} → {h.to}</span><div className="sub">{h.who} · {new Date(h.ts).toLocaleString()}</div><div>{h.why}</div></div></li>)]}</ul></Drawer>}
    {evFor && (() => { const cur = (rows || []).find(x => x.id === evFor.id) || evFor; return <Drawer title={'Evidence for ' + cur.id} onClose={() => setEvFor(null)}><EvFiles files={cur.files || []} />{!(cur.files || []).length && <p className="av-hint">No files yet.</p>}<div style={{ marginTop: 12 }}><Btn kind="pri" onClick={() => setAsk({ ev: cur })}>Add evidence</Btn></div></Drawer>; })()}
    {ask && ask.ev && <FormAsk title={'Add evidence to ' + ask.ev.id} text="The files are kept with this record and the addition is written in its history." label="Add" onNo={() => setAsk(null)} init={{}} fields={[{ k: 'files', label: 'Files', type: 'files', required: true }, { k: 'reason', label: 'What this evidence shows', type: 'area', required: true }]} onYes={v => { const r = A.reg.evidence(rid, ask.ev.id, v.files, v.reason); run(r, 'Evidence added'); if (!r.error) setAsk(null); }} />}
    {add && <Drawer title={'Add to ' + g.nav} onClose={() => setAdd(null)} foot={<Btn kind="pri" onClick={() => { const r = A.reg.add(rid, add, addFiles); run(r, 'Added ' + (r.id || '')); if (!r.error) { setAdd(null); setAddFiles([]); } }}>Save record</Btn>}>
      {g.fields.map(([k, l, t, o]) => <Field key={k} label={l}>{t === 'sel' ? <select className="av-input" value={add[k]} onChange={e => setAdd({ ...add, [k]: e.target.value })} aria-label={l}>{o.map(x => <option key={x}>{x}</option>)}</select> : t === 'bool' ? <label className="av-check"><input type="checkbox" checked={!!add[k]} onChange={e => setAdd({ ...add, [k]: e.target.checked })} aria-label={l} />Yes</label> : <input className="av-input" type={t === 'date' ? 'date' : 'text'} inputMode={t === 'num' ? 'numeric' : undefined} value={add[k]} onChange={e => setAdd({ ...add, [k]: e.target.value })} aria-label={l} />}</Field>)}
    <Field label="Evidence (picture, PDF, recording, video or document)"><FilePick value={addFiles} onChange={setAddFiles} /></Field>
    </Drawer>}
  </div>);
}
