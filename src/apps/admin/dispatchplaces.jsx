import React, { useMemo, useState } from 'react';
import { A, restOf } from '../../store';
import { toast } from '../../core/ui';
import * as Zn from '../../data/dispatchzones';
import * as FL from '../../data/fleets';
import { useAdmin, Badge, Btn, Card, Table, Seg } from './ui';
import { FormAsk } from './docs';
import { parties } from './data';

const run = (r, ok) => { if (r && r.error) { toast(r.error, 'error'); return false; } toast(ok); return true; };
export const riderNames = s => { const fl = FL.fleets(s).flatMap(f => (f.riders || []).map(r => r.name)); return [...new Set([...(s.orders || []).filter(o => o.courier && o.courier.name).map(o => o.courier.name), ...fl, ...parties(s).filter(p => p.type === 'courier').map(p => p.name)])]; };
const Pick = ({ Z, value, onChange, blank, label }) => (<select className="av-select" value={value || ''} aria-label={label} onChange={e => onChange(e.target.value || null)}><option value="">{blank}</option>{Z.places.slice().sort((a, b) => Zn.labelOf(Z, a.id).localeCompare(Zn.labelOf(Z, b.id))).map(p => <option key={p.id} value={p.id}>{Zn.labelOf(Z, p.id)}</option>)}</select>);
export default function Zones() {
  const { s, can } = useAdmin(), Z = Zn.zonesOf(s), [tab, setTab] = useState('places'), [ask, setAsk] = useState(null), admin = can('*');
  const rests = useMemo(() => parties(s).filter(p => p.type === 'restaurant').map(p => ({ p, r: restOf(s, String(p.key).slice(5)) || { id: String(p.key).slice(5), area: '' } })), [s]);
  const riders = useMemo(() => riderNames(s), [s]);
  const tree = useMemo(() => { const out = []; const walk = (par, d) => Z.places.filter(p => (p.parent || null) === par).sort((a, b) => a.name.localeCompare(b.name)).forEach(p => { out.push({ ...p, d }); walk(p.id, d + 1); }); walk(null, 0); return out; }, [Z]);
  const use = id => Object.values(Z.rest).filter(v => v === id).length + Object.values(Z.rider).filter(v => v === id).length;
  const noPlace = riders.filter(n => !Zn.riderPlace(Z, n)).length, noRest = rests.filter(r => !Zn.restPlace(Z, r.r)).length;
  return (<div className="av-stack">
    <div className="av-note">Group places from largest to smallest (for example <b>{Z.levels.join(' › ')}</b>). Put each restaurant and rider in a place, then offer waiting orders to riders in the same smallest place, widening step by step. This is grouping by place name, not measured distance. {(noPlace > 0 || noRest > 0) && <b>{noRest} restaurants and {noPlace} riders have no place yet.</b>}</div>
    <Seg value={tab} onChange={setTab} items={[['places', 'Places'], ['rest', 'Restaurants', rests.length], ['rider', 'Riders', riders.length]]} />
    {tab === 'places' && <><Card title="Levels" sub="From the largest to the smallest grouping" right={admin && <div className="row" style={{ gap: 6 }}><Btn sm onClick={() => setAsk({ t: 'level' })}>Add a smaller level</Btn><Btn sm onClick={() => run(A.places.removeLevel(), 'Smallest level removed.')}>Remove smallest level</Btn></div>}>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{Z.levels.map((l, i) => <Badge key={i} kind={i === Z.levels.length - 1 ? 'blue' : 'grey'}>{i + 1}. {l}{admin && <button type="button" className="av-link" style={{ marginLeft: 6 }} onClick={() => setAsk({ t: 'renlevel', i })} aria-label={'Rename ' + l}>rename</button>}</Badge>)}</div></Card>
      <Card title="Places" right={admin && <Btn sm kind="pri" onClick={() => setAsk({ t: 'place', parent: null })}>Add a {Z.levels[0]}</Btn>} pad={false}>
        <Table rows={tree} empty="No places yet." cols={[{ k: 'n', h: 'Place', r: p => <span style={{ paddingLeft: p.d * 18 }}><b>{p.name}</b></span> }, { k: 'l', h: 'Level', r: p => Z.levels[p.level] }, { k: 'u', h: 'Placed here', r: p => use(p.id) }, { k: 'a', h: '', r: p => admin && <div className="row" style={{ gap: 6 }}>{p.level < Z.levels.length - 1 && <Btn sm onClick={() => setAsk({ t: 'place', parent: p.id, level: Z.levels[p.level + 1] })}>Add a {Z.levels[p.level + 1]}</Btn>}<Btn sm onClick={() => setAsk({ t: 'renplace', p })}>Rename</Btn><Btn sm onClick={() => run(A.places.removePlace(p.id), 'Removed.')}>Remove</Btn></div> }]} /></Card></>}
    {tab === 'rest' && <Card title="Where each restaurant is" sub="Leave on automatic to use the restaurant’s own area name when it matches a place" pad={false}><Table rows={rests} empty="No restaurants." cols={[{ k: 'n', h: 'Restaurant', r: r => <><b>{r.p.name}</b><div className="sub">{r.r.area || 'No area on file'}</div></> }, { k: 'z', h: 'Place', r: r => <Pick Z={Z} value={Z.rest[r.r.id]} blank={'Automatic' + (Zn.restPlace(Z, r.r) && !Z.rest[r.r.id] ? ': ' + Zn.labelOf(Z, Zn.restPlace(Z, r.r)) : ' (no match)')} label={'Place for ' + r.p.name} onChange={v => run(A.places.setRest(r.r.id, v), 'Saved.')} /> }]} /></Card>}
    {tab === 'rider' && <Card title="Where each rider works" sub="The area a rider is based in or working today" pad={false}><Table rows={riders.map(n => ({ n }))} empty="No riders yet." cols={[{ k: 'n', h: 'Rider', r: r => <b>{r.n}</b> }, { k: 'z', h: 'Place', r: r => <Pick Z={Z} value={Z.rider[r.n]} blank="Not set" label={'Place for ' + r.n} onChange={v => run(A.places.setRider(r.n, v), 'Saved.')} /> }]} /></Card>}
    {ask && ask.t === 'level' && <FormAsk title="Add a smaller level" label="Add level" onNo={() => setAsk(null)} text={'It becomes the smallest level, below ' + Z.levels[Z.levels.length - 1] + '. For example Street or Cluster.'} onYes={v => { if (run(A.places.addLevel(v.name), 'Level added.')) setAsk(null); }} fields={[{ k: 'name', label: 'Level name', required: true }]} />}
    {ask && ask.t === 'renlevel' && <FormAsk title="Rename level" label="Rename" onNo={() => setAsk(null)} init={{ name: Z.levels[ask.i] }} onYes={v => { if (run(A.places.renameLevel(ask.i, v.name), 'Renamed.')) setAsk(null); }} fields={[{ k: 'name', label: 'Level name', required: true }]} />}
    {ask && ask.t === 'place' && <FormAsk title={'Add ' + (ask.parent ? 'a ' + ask.level + ' in ' + Zn.nameOf(Z, ask.parent) : 'a ' + Z.levels[0])} label="Add" onNo={() => setAsk(null)} onYes={v => { if (run(A.places.addPlace(v.name, ask.parent), 'Added.')) setAsk(null); }} fields={[{ k: 'name', label: 'Name', required: true }]} />}
    {ask && ask.t === 'renplace' && <FormAsk title="Rename place" label="Rename" onNo={() => setAsk(null)} init={{ name: ask.p.name }} onYes={v => { if (run(A.places.renamePlace(ask.p.id, v.name), 'Renamed.')) setAsk(null); }} fields={[{ k: 'name', label: 'Name', required: true }]} />}
  </div>);
}
