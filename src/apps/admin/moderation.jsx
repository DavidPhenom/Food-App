import React, { useState } from 'react';
import { A } from '../../store';
import { toast } from '../../core/ui';
import * as MD from '../../data/moderation';
import { useAdmin, Badge, Btn, Card, Kpi, Table, Seg } from './ui';
import { FormAsk } from './docs';
import { dt } from './data';

const run = (r, ok) => { if (r && r.error) { toast(r.error, 'error'); return false; } toast(r && r.solo ? ok + ' You held both steps because no one else could, and this is recorded.' : ok); return true; };
export default function Moderation() {
  const { s } = useAdmin(), [tab, setTab] = useState('open'), [ask, setAsk] = useState(null), M = MD.modOf(s), st = MD.stats(M), rows = tab === 'open' ? M.items.filter(i => MD.OPEN.includes(i.status)) : M.items;
  const acts = i => <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
    {i.status === 'reported' && <><Btn kind="pri" onClick={() => setAsk({ t: 'hide', i })}>Hide</Btn><Btn onClick={() => setAsk({ t: 'keep', i })}>Keep</Btn></>}
    {i.status === 'hidden' && <Btn onClick={() => setAsk({ t: 'appeal', i })}>Record appeal</Btn>}
    {i.status === 'appealed' && <><Btn kind="pri" onClick={() => setAsk({ t: 'restore', i })}>Restore</Btn><Btn onClick={() => setAsk({ t: 'uphold', i })}>Uphold hiding</Btn></>}</div>;
  return (<>
    <div className="av-kpis"><Kpi icon="help" label="Waiting for a decision" value={st.open} tone={st.open ? 'amber' : ''} /><Kpi icon="lock" label="Hidden" value={st.hidden} /><Kpi icon="alert" label="Hidden with 1 or 2 stars" value={st.lowHidden} tone={st.lowHidden ? 'amber' : ''} /></div>
    <div className="av-note">Hide a review only for a specific reason, such as abuse, private details or a fake. A low rating alone is never enough. The person who reports a review should not be the one who decides it, and an appeal goes to someone who did neither. Customer reviews are not yet stored as text in the app, so reviews are entered here by hand when they are reported.</div>
    <div className="row" style={{ gap: 8, margin: '8px 0' }}><Seg value={tab} onChange={setTab} items={[['open', 'Waiting', st.open], ['all', 'All reviews']]} /><div className="grow" /><Btn kind="pri" icon="help" onClick={() => setAsk({ t: 'new' })}>Report a review</Btn></div>
    <Card pad={false}><Table rows={rows} empty="Nothing here." cols={[
      { k: 'i', h: 'Review', r: i => <><b className="mono">{i.id}</b><div className="sub">{i.order}{i.business ? ' · ' + i.business : ''}</div></> },
      { k: 'r', h: 'Rating', r: i => i.rating + ' of 5' },
      { k: 't', h: 'Text and reason', r: i => <>“{i.text}”<div className="sub">{MD.REASONS[i.reason]}: {i.why} ({i.by}, {dt(i.at)})</div>{i.log.map((l, n) => <div key={n} className="sub"><b>{l.what}</b> by {l.by}: {l.note}{l.solo ? ' (same person, no one else could)' : ''}</div>)}</> },
      { k: 's', h: 'Status', r: i => <Badge kind={MD.TONE[i.status]}>{MD.STATUS[i.status]}</Badge> }, { k: 'x', h: '', r: acts }]} /></Card>
    {ask && ask.t === 'new' && <FormAsk title="Report a review" label="Report" onNo={() => setAsk(null)} init={{ reason: 'abuse', rating: '1' }} onYes={v => { if (run(A.moderation.report(v), 'Reported.')) setAsk(null); }} fields={[{ k: 'order', label: 'Order reference' }, { k: 'business', label: 'Restaurant or chef' }, { k: 'rating', label: 'Rating (1 to 5)', type: 'number', required: true }, { k: 'text', label: 'Review text', type: 'area', required: true }, { k: 'reason', label: 'Reason', type: 'select', options: Object.entries(MD.REASONS) }, { k: 'why', label: 'Why it is reported', type: 'area', required: true }]} />}
    {ask && (ask.t === 'hide' || ask.t === 'keep') && <FormAsk title={(ask.t === 'hide' ? 'Hide ' : 'Keep ') + ask.i.id} label={ask.t === 'hide' ? 'Hide review' : 'Keep visible'} onNo={() => setAsk(null)} onYes={v => { if (run(A.moderation.decide(ask.i.id, ask.t === 'hide', v.note), ask.t === 'hide' ? 'Hidden.' : 'Kept.')) setAsk(null); }} fields={[{ k: 'note', label: 'Your reason', type: 'area', required: true }]} />}
    {ask && ask.t === 'appeal' && <FormAsk title={'Appeal for ' + ask.i.id} label="Record appeal" onNo={() => setAsk(null)} onYes={v => { if (run(A.moderation.appeal(ask.i.id, v.text), 'Appeal recorded.')) setAsk(null); }} fields={[{ k: 'text', label: 'Why the business appeals', type: 'area', required: true }]} />}
    {ask && (ask.t === 'restore' || ask.t === 'uphold') && <FormAsk title={(ask.t === 'restore' ? 'Restore ' : 'Uphold hiding of ') + ask.i.id} label="Save decision" onNo={() => setAsk(null)} onYes={v => { if (run(A.moderation.decideAppeal(ask.i.id, ask.t === 'restore', v.note), 'Decision saved.')) setAsk(null); }} fields={[{ k: 'note', label: 'Your reason', type: 'area', required: true }]} />}
  </>);
}
