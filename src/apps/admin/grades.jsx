import React, { useMemo, useState } from 'react';
import { A } from '../../store';
import { toast } from '../../core/ui';
import * as G from '../../data/grades';
import * as FL from '../../data/fleets';
import { useAdmin, Badge, Btn, Card, Kpi, Table, Seg, Drawer } from './ui';
import { FormAsk } from './docs';
import { dt, parties } from './data';

const run = (r, ok) => { if (r && r.error) { toast(r.error, 'error'); return false; } toast(ok); return true; };
const TONE = { A: 'green', B: 'green', C: 'amber', D: 'red' };
export const Bar = ({ v, label }) => <div className="row" style={{ gap: 8, alignItems: 'center' }} role="img" aria-label={label + (v == null ? ': not enough data' : ': ' + v + ' out of 100')}><div style={{ flex: 1, height: 8, borderRadius: 4, background: 'var(--line, #e5e7eb)', overflow: 'hidden' }}><div style={{ width: (v || 0) + '%', height: '100%', background: v == null ? 'transparent' : v >= 70 ? '#2e7d32' : v >= 55 ? '#b26a00' : '#c62828' }} /></div><b style={{ width: 70, textAlign: 'right', fontSize: 12 }}>{v == null ? 'No data' : v + '/100'}</b></div>;
export const GradeBadge = ({ st }) => (st.points == null ? <Badge kind="grey">Not graded yet</Badge> : <Badge kind={TONE[st.tier[0]]}>{st.points} · {st.tier[0]} {st.tier[1]}</Badge>);
export const ProbBadge = ({ st }) => (st.prob ? <Badge kind="red" dot>On probation</Badge> : st.suggest ? <Badge kind="amber">Review suggested</Badge> : null);
export function Breakdown({ st }) {
  return (<div className="col" style={{ gap: 8 }}>{st.parts.map(p => <div key={p.k}><div className="sub">{p.label} · {p.v == null ? 'not enough data' : 'counts for ' + p.share + '%'}</div><Bar v={p.v} label={p.label} /></div>)}
    {st.cuts.length > 0 && <div className="av-note amber">Points taken off: {st.cuts.map(c => c.label + ' (−' + c.pts + ')').join('; ')}.</div>}
    {!st.graded && <div className="av-note">{st.why}</div>}</div>);
}
export default function Grades() {
  const { s } = useAdmin(), [kind, setKind] = useState('all'), [open, setOpen] = useState(null), [ask, setAsk] = useState(null), [flt, setFlt] = useState('all');
  const rows = useMemo(() => G.providers(s, parties(s), FL.fleets(s)).map(p => ({ p, st: G.standing(s, p) })).sort((a, b) => (b.st.points == null ? -1 : b.st.points) - (a.st.points == null ? -1 : a.st.points)), [s]);
  const shown = rows.filter(r => (kind === 'all' || r.p.type === kind) && (flt === 'all' || (flt === 'prob' && r.st.prob) || (flt === 'sug' && r.st.suggest))), graded = rows.filter(r => r.st.points != null);
  const sel = open && rows.find(r => r.p.key === open), pr = sel && sel.st.prob;
  const cnt = k => rows.filter(r => r.p.type === k).length;
  return (<>
    <div className="av-kpis"><Kpi icon="users" label="Providers" value={rows.length} sub={graded.length + ' graded'} /><Kpi icon="chart" label="Average points" value={graded.length ? Math.round(graded.reduce((t, r) => t + r.st.points, 0) / graded.length) : '—'} /><Kpi icon="alert" label="On probation" value={rows.filter(r => r.st.prob).length} tone={rows.some(r => r.st.prob) ? 'red' : ''} /><Kpi icon="clock" label="Review suggested" value={rows.filter(r => r.st.suggest).length} tone={rows.some(r => r.st.suggest) ? 'amber' : ''} sub="a prompt, not a decision" /></div>
    <div className="av-note">{G.METHOD} Grades come from the app’s own records and can be wrong when there are few jobs. Placing someone on probation or recording a strike is always a person’s decision, with a reason the provider can see.</div>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', margin: '8px 0' }}><Seg value={kind} onChange={setKind} items={[['all', 'Everyone', rows.length], ...Object.entries(G.KINDS).map(([k, l]) => [k, l, cnt(k)])]} /><div className="grow" /><Seg value={flt} onChange={setFlt} items={[['all', 'All'], ['prob', 'On probation'], ['sug', 'Review suggested']]} /></div>
    <Card pad={false}><Table rows={shown} empty="Nobody matches." onRow={r => setOpen(r.p.key)} cols={[{ k: 'n', h: 'Provider', r: r => <><b>{r.p.name}</b><div className="sub">{G.KINDS[r.p.type]}</div></> }, { k: 'g', h: 'Points', r: r => <GradeBadge st={r.st} /> }, { k: 'p', h: 'Standing', r: r => <>{r.st.prob ? <ProbBadge st={r.st} /> : r.st.suggest ? <ProbBadge st={r.st} /> : <Badge kind="grey">Good standing</Badge>}{r.st.suspended && <Badge kind="red">Suspended</Badge>}</> }, { k: 's', h: 'Strikes (90 days)', r: r => r.st.strikes.length }]} /></Card>
    {sel && <Drawer title={sel.p.name} sub={G.KINDS[sel.p.type] + (sel.st.points != null ? ' · ' + sel.st.points + ' points' : '')} onClose={() => setOpen(null)} badge={<><GradeBadge st={sel.st} /><ProbBadge st={sel.st} /></>}
      foot={<div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><Btn onClick={() => setAsk({ t: 'strike' })}>Record a strike</Btn>{pr ? <><Btn onClick={() => setAsk({ t: 'extend' })}>Extend</Btn><Btn kind="pri" onClick={() => setAsk({ t: 'lift' })}>Lift probation</Btn></> : <Btn kind="pri" onClick={() => setAsk({ t: 'place' })}>Place on probation</Btn>}</div>}>
      {sel.st.suggest && <div className="av-note amber" role="alert">{sel.st.suggest.text}</div>}
      {pr && <Card title="Probation" sub={'Since ' + dt(pr.since) + ' · review ' + dt(pr.review)}><div className="sub">{pr.reason}</div>{pr.conditions.length > 0 && <ul className="sub" style={{ paddingLeft: 18 }}>{pr.conditions.map((c, i) => <li key={i}>{c}</li>)}</ul>}<div className="sub">They can see this and can keep working. Probation does not suspend them.</div></Card>}
      <Card title="How the points were worked out"><Breakdown st={sel.st} /></Card>
      <Card title="Strikes" sub={`A strike is a formal, signed warning an admin records for one incident, for example leaving an order unattended. The provider can see it. Each strike from the last ${G.STRIKE_DAYS} days takes ${G.STRIKE_PTS} points off the grade, and ${G.STRIKES_FOR_PROBATION} strikes in that time suggest probation. A strike recorded by mistake can be voided with a reason.`}>{G.strikesOf(s, sel.p.key).length === 0 ? <div className="sub">None.</div> : G.strikesOf(s, sel.p.key).map(x => <div key={x.id} className="row between" style={{ gap: 8, padding: '4px 0' }}><div><b className="mono">{x.id}</b> {x.void ? <Badge kind="grey">Withdrawn</Badge> : null}<div className="sub">{dt(x.at)} · {x.by}: {x.reason}{x.void ? ' — withdrawn by ' + x.voidBy + ': ' + x.voidWhy : ''}</div></div>{!x.void && <Btn sm onClick={() => setAsk({ t: 'void', x })}>Withdraw</Btn>}</div>)}</Card>
      {sel.st.probLog.length > 0 && <Card title="Probation history">{[...sel.st.probLog].reverse().map((l, i) => <div key={i} className="sub"><b>{l.act}</b> · {dt(l.at)} · {l.by}: {l.note}</div>)}</Card>}
    </Drawer>}
    {ask && sel && ask.t === 'strike' && <FormAsk title={'Record a strike: ' + sel.p.name} label="Record strike" onNo={() => setAsk(null)} onYes={v => { if (run(A.grade.strike({ key: sel.p.key, type: sel.p.type, name: sel.p.name, reason: v.reason }), 'Strike recorded and the provider told.')) setAsk(null); }} fields={[{ k: 'reason', label: 'What happened', type: 'area', required: true }]} text={'Takes off ' + G.STRIKE_PTS + ' points for ' + G.STRIKE_DAYS + ' days. The provider is told the reason.'} />}
    {ask && sel && ask.t === 'void' && <FormAsk title={'Withdraw ' + ask.x.id} label="Withdraw" onNo={() => setAsk(null)} onYes={v => { if (run(A.grade.voidStrike(ask.x.id, v.why), 'Strike withdrawn.')) setAsk(null); }} fields={[{ k: 'why', label: 'Why', type: 'area', required: true }]} />}
    {ask && sel && ask.t === 'place' && <FormAsk title={'Probation: ' + sel.p.name} label="Place on probation" onNo={() => setAsk(null)} init={{ days: String(G.DEF_DAYS) }} onYes={v => { if (run(A.grade.place({ key: sel.p.key, type: sel.p.type, name: sel.p.name, reason: v.reason, days: v.days, conditions: v.conditions }), 'Placed on probation and the provider told.')) setAsk(null); }} text="A fixed period with conditions and a review date. They are told, and can keep working." fields={[{ k: 'reason', label: 'Why', type: 'area', required: true }, { k: 'conditions', label: 'What they must do to come off (one per line)', type: 'area' }, { k: 'days', label: 'Days until review (7 to 180)', type: 'number', required: true }]} />}
    {ask && sel && ask.t === 'extend' && <FormAsk title="Extend probation" label="Extend" onNo={() => setAsk(null)} init={{ days: '14' }} onYes={v => { if (run(A.grade.extend(sel.p.key, v.days, v.why), 'Extended.')) setAsk(null); }} fields={[{ k: 'days', label: 'Extra days', type: 'number', required: true }, { k: 'why', label: 'Why', type: 'area', required: true }]} />}
    {ask && sel && ask.t === 'lift' && <FormAsk title="Lift probation" label="Lift probation" onNo={() => setAsk(null)} onYes={v => { if (run(A.grade.lift(sel.p.key, v.why), 'Probation lifted and the provider told.')) setAsk(null); }} fields={[{ k: 'why', label: 'Why (for example: conditions met)', type: 'area', required: true }]} />}
  </>);
}
