import React, { useState } from 'react';
import { A } from '../../store';
import { toast } from '../../core/ui';
import * as TR from '../../data/trust';
import { useAdmin, Badge, Btn, Card, Kpi, Table, Seg } from './ui';
import { FormAsk } from './docs';
import { dt, parties } from './data';

const run = (r, ok) => { if (r && r.error) { toast(r.error, 'error'); return false; } toast(r && r.solo ? ok + ' You held both steps because no one else could, and this is recorded.' : ok); return true; };
const opts = o => Object.entries(o);

export default function TrustDesk() {
  const { s } = useAdmin(), [tab, setTab] = useState('open'), [ask, setAsk] = useState(null);
  const T = TR.trustOf(s), sig = TR.signals(s), open = T.flags.filter(f => f.status === 'open'), rec = T.flags.filter(f => f.status === 'recommended');
  const people = parties(s);
  const acts = f => <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
    {f.status === 'open' && <><Btn onClick={() => setAsk({ t: 'rec', f })}>Recommend restriction</Btn><Btn onClick={() => setAsk({ t: 'note', f })}>Note</Btn><Btn onClick={() => setAsk({ t: 'clear', f })}>Clear</Btn></>}
    {f.status === 'recommended' && <><Btn kind="pri" onClick={() => setAsk({ t: 'yes', f })}>Approve</Btn><Btn onClick={() => setAsk({ t: 'no', f })}>Decline</Btn><Btn onClick={() => setAsk({ t: 'clear', f })}>Clear</Btn></>}
  </div>;
  const cols = [
    { k: 'i', h: 'Flag', r: f => <><b className="mono">{f.id}</b><div className="sub">{dt(f.at)}</div></> },
    { k: 'n', h: 'Who', r: f => <><b>{f.name}</b><div className="sub">{TR.KINDS[f.kind]}</div></> },
    { k: 'w', h: 'What was seen', r: f => <>{f.what}{f.rec && <div className="sub">Recommended by {f.rec.by}: {f.rec.reason}{f.rec.days ? ' (' + f.rec.days + ' days)' : ' (no end date)'}</div>}{f.decision && <div className="sub">Decided by {f.decision.by}: {f.decision.note}{f.decision.solo ? ' (same person, no one else could)' : ''}</div>}{f.cleared && <div className="sub">Cleared by {f.cleared.by}: {f.cleared.reason}</div>}{f.notes.map((n, i) => <div key={i} className="sub">Note, {n.by}: {n.text}</div>)}</> },
    { k: 's', h: 'Seriousness', r: f => <Badge kind={TR.SEV_TONE[f.sev]}>{TR.SEV[f.sev]}</Badge> },
    { k: 't', h: 'Status', r: f => <Badge kind={TR.STATUS_TONE[f.status]}>{TR.STATUS[f.status]}</Badge> },
    { k: 'x', h: '', r: acts }];
  return (<>
    <div className="av-kpis"><Kpi icon="alert" label="Open flags" value={open.length} /><Kpi icon="clock" label="Waiting for a decision" value={rec.length} tone={rec.length ? 'amber' : ''} /><Kpi icon="lock" label="Restricted" value={T.flags.filter(f => f.status === 'restricted').length} /><Kpi icon="search" label="Signals to look at" value={sig.length} /></div>
    <div className="av-note">A flag is a concern, not a finding. Trust staff can recommend a restriction; a different admin who may suspend accounts decides. If no one else can decide, the same person may and it is flagged. Signals below are prompts from your data and may be wrong. Nothing here accuses anyone: record what was seen and why.</div>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', margin: '8px 0' }}><Seg value={tab} onChange={setTab} items={[['open', 'Open', open.length + rec.length], ['sig', 'Signals', sig.length], ['all', 'All flags'], ['set', 'Settings']]} /><div className="grow" /><Btn kind="pri" icon="shield" onClick={() => setAsk({ t: 'new' })}>Raise a flag</Btn></div>
    {tab === 'open' && <Card pad={false}><Table rows={[...rec, ...open]} empty="No open flags." cols={cols} /></Card>}
    {tab === 'all' && <Card pad={false}><Table rows={T.flags} empty="No flags yet." cols={cols} /></Card>}
    {tab === 'sig' && <Card pad={false}><Table rows={sig.map(x => ({ ...x, id: x.key + x.kind }))} empty="Nothing stands out." cols={[{ k: 'n', h: 'Who', r: x => <b>{x.name}</b> }, { k: 'w', h: 'Why it showed up', r: x => x.why }, { k: 's', h: 'Seriousness', r: x => <Badge kind={TR.SEV_TONE[x.sev]}>{TR.SEV[x.sev]}</Badge> }, { k: 'x', h: '', r: x => <Btn onClick={() => setAsk({ t: 'new', init: { key: x.key, kind: x.kind, sev: x.sev, what: x.why } })}>Raise a flag</Btn> }]} /></Card>}
    {tab === 'set' && <Card title="Settings" sub="Super admin only."><div className="row" style={{ gap: 8 }}><span className="sub">Paid refunds before a customer shows as a signal</span><b>{T.cfg.refundCount}</b><Btn onClick={() => setAsk({ t: 'th' })}>Change</Btn></div><div className="sub">3 is a starting value. 0 turns it off.</div><div className="row" style={{ gap: 8, marginTop: 10 }}><span className="sub">Uses of one promotion code by one customer before it shows as a signal</span><b>{T.cfg.promoUses == null ? 3 : T.cfg.promoUses}</b><Btn onClick={() => setAsk({ t: 'pu' })}>Change</Btn></div><div className="sub">3 is a starting value. 0 turns it off. This finds heavy use, not proof of abuse: some codes are meant to be reused.</div></Card>}
    {ask && ask.t === 'new' && <FormAsk title="Raise a flag" label="Save flag" onNo={() => setAsk(null)} init={{ kind: 'other', sev: 'medium', ...(ask.init || {}) }} onYes={v => { const p = people.find(x => x.key === v.key); if (run(A.trust.open({ ...v, name: p ? p.name : (v.key || '').replace('name:', '') }), 'Flag saved.')) setAsk(null); }} fields={[
      { k: 'key', label: 'Person or business', type: 'select', required: true, options: [['', 'Choose'], ...(ask.init && ask.init.key && !people.some(x => x.key === ask.init.key) ? [[ask.init.key, ask.init.key.replace('name:', '')]] : []), ...people.map(p => [p.key, p.name + ' (' + p.type + ')'])] },
      { k: 'kind', label: 'Kind of concern', type: 'select', options: opts(TR.KINDS) }, { k: 'sev', label: 'How serious', type: 'select', options: opts(TR.SEV) }, { k: 'what', label: 'What was seen', type: 'area', required: true }]} />}
    {ask && ask.t === 'rec' && <FormAsk title={'Recommend a restriction for ' + ask.f.name} text="A different admin will decide. Leave days blank for no end date." label="Send for decision" onNo={() => setAsk(null)} onYes={v => { if (run(A.trust.recommend(ask.f.id, v.days, v.reason), 'Sent for decision.')) setAsk(null); }} fields={[{ k: 'days', label: 'Days (optional)', type: 'number' }, { k: 'reason', label: 'Why', type: 'area', required: true }]} />}
    {ask && (ask.t === 'yes' || ask.t === 'no') && <FormAsk title={(ask.t === 'yes' ? 'Approve restriction for ' : 'Decline restriction for ') + ask.f.name} text={ask.t === 'yes' ? 'This suspends the account now.' : ''} label={ask.t === 'yes' ? 'Approve and restrict' : 'Decline'} onNo={() => setAsk(null)} onYes={v => { if (run(A.trust.decide(ask.f.id, ask.t === 'yes', v.note), ask.t === 'yes' ? 'Restricted.' : 'Declined.')) setAsk(null); }} fields={[{ k: 'note', label: 'Your reason', type: 'area', required: true }]} />}
    {ask && ask.t === 'clear' && <FormAsk title={'Clear ' + ask.f.id} label="Clear" onNo={() => setAsk(null)} onYes={v => { if (run(A.trust.clear(ask.f.id, v.reason), 'Cleared.')) setAsk(null); }} fields={[{ k: 'reason', label: 'Why', type: 'area', required: true }]} />}
    {ask && ask.t === 'note' && <FormAsk title={'Note on ' + ask.f.id} label="Save" onNo={() => setAsk(null)} onYes={v => { if (run(A.trust.note(ask.f.id, v.text), 'Saved.')) setAsk(null); }} fields={[{ k: 'text', label: 'Note', type: 'area', required: true }]} />}
    {ask && ask.t === 'pu' && <FormAsk title="Promotion reuse threshold" label="Save" onNo={() => setAsk(null)} init={{ n: String(T.cfg.promoUses == null ? 3 : T.cfg.promoUses) }} onYes={v => { if (run(A.trust.setPromoUses(v.n), 'Saved.')) setAsk(null); }} fields={[{ k: 'n', label: 'Uses', type: 'number', required: true }]} />}
    {ask && ask.t === 'th' && <FormAsk title="Refund signal threshold" label="Save" onNo={() => setAsk(null)} init={{ n: String(T.cfg.refundCount) }} onYes={v => { if (run(A.trust.setThreshold(v.n), 'Saved.')) setAsk(null); }} fields={[{ k: 'n', label: 'Paid refunds', type: 'number', required: true }]} />}
  </>);
}
