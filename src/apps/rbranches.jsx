import React, { useState } from 'react';
import { useStore, A, restId } from '../store';
import { Page, Pill, Field, TextInput, Seg, Section, Empty, Banner, Sheet, toast } from '../core/ui';
import * as OP from '../data/opsrec';

/* The restaurant's own branches. A new branch waits for FoodVerse to approve it. A branch can be paused and resumed
   here; only FoodVerse can lift a suspension. Orders go to the nearest open branch that offers the way of getting food. */
const KIND = { green: 'ok', amber: 'warn', red: 'danger' }, EMPTY = { name: '', addr: '', lat: '', lng: '', hours: '', phone: '', manager: '', pickup: 'yes', dinein: 'yes' };
export function Branches() {
  const s = useStore(), rid = restId(s), list = OP.branchesOf(s, rid), [edit, setEdit] = useState(null), [f, setF] = useState(EMPTY), [err, setErr] = useState(''), [mb, setMb] = useState(null), before = OP.beforeBranches(s, rid);
  const open = b => { setF(b ? { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map(k => [k, b[k] == null ? EMPTY[k] : String(b[k])])) } : EMPTY); setErr(''); setEdit(b || {}); };
  const save = () => { const r = A.ops.saveOwnBranch(edit.id, f); if (r.error) return setErr(r.error); toast(edit.id ? 'Branch saved' : 'Branch added. FoodVerse will check it before it takes orders.'); setEdit(null); };
  const flip = (b, to) => { const r = A.ops.setBranchStatus(rid, b.id, to, ''); if (r.error) toast(r.error, 'error'); else toast(to === 'paused' ? b.name + ' paused' : b.name + ' is open again'); };
  const T = (k, label, extra) => <Field label={label} htmlFor={'br' + k}><TextInput id={'br' + k} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} {...extra} /></Field>;
  return (
    <Page title="Branches" back>
      <div className="pad col" style={{ gap: 12 }}>
        <Banner kind="info">Customers are sent to the nearest open branch. Pause a branch when it cannot take orders. A new branch is checked by FoodVerse before it opens.</Banner>
        <button type="button" className="btn pri" onClick={() => open(null)} data-testid="add-branch">Add a branch</button>
        {before > 0 && list.length > 0 && <div className="xs muted" data-testid="before-branches">{before} earlier order{before === 1 ? ' was' : 's were'} taken before branches were set up. They are kept apart and not counted under any branch.</div>}
        {!list.length ? <Empty icon="home" title="No branches recorded" text="Add your first branch with its address and GPS so orders can be routed." /> : list.map(b => { const st = OP.bstat(b), [lbl, tone] = OP.BSTATUS[st], n = OP.branchStats(s, rid, b.id); return (
          <div key={b.id} className="card col" style={{ padding: 14, gap: 6 }} data-testid="branch-row">
            <div className="row" style={{ justifyContent: 'space-between' }}><b>{b.name}</b><Pill kind={KIND[tone]}>{lbl}</Pill></div>
            <div className="xs muted">{b.addr}{b.lat && b.lng ? '' : ' · GPS not set'}</div>
            <div className="xs">Today: {n.today} order{n.today === 1 ? '' : 's'} · {n.open} in progress{n.prep != null ? ' · prep ' + n.prep + ' min' : ''}</div>
            {b.statusWhy && st !== 'active' && <div className="xs muted">Reason: {b.statusWhy}</div>}
            <div className="row" style={{ gap: 8 }}><button type="button" className="btn sm" onClick={() => open(b)}>Edit</button>
              {st === 'active' && <button type="button" className="btn sm" onClick={() => flip(b, 'paused')}>Pause</button>}{st === 'paused' && <button type="button" className="btn sm pri" onClick={() => flip(b, 'active')}>Resume</button>}<button type="button" className="btn sm" data-testid="branch-menu" onClick={() => setMb(b)}>Menu and staff</button></div>
          </div>); })}
      </div>
      {mb && <Sheet close={() => setMb(null)} tall label={'Menu and staff: ' + mb.name}><div className="col" style={{ gap: 10, padding: 16 }}>
        <b>Dishes sold here</b><div className="xs muted">Untick a dish to stop selling it at this branch. A dish ticked at no branch is sold everywhere.</div>
        {s.menu.filter(d => d.rest === rid).map(d => { const on = OP.dishAt(d, mb.id), all = list.map(x => x.id); return <label key={d.id} className="row" style={{ gap: 8 }}><input type="checkbox" data-testid={'bm-' + d.id} checked={on} onChange={e => { const cur = (d.branches && d.branches.length) ? d.branches : all; A.branchmenu.setDish(d.id, e.target.checked ? [...new Set([...cur, mb.id])] : cur.filter(x => x !== mb.id)); }} /><span className="sm">{d.name}</span></label>; })}
        <b>Staff at this branch</b>{(s.rest.team || []).length === 0 ? <div className="xs muted">No team members yet.</div> : (s.rest.team || []).map(m => <div key={m.id} className="row" style={{ gap: 8, justifyContent: 'space-between' }}><span className="sm">{m.name}</span><button type="button" className={'btn sm' + ((m.branch || '') === mb.id ? ' pri' : '')} data-testid={'bs-' + m.id} onClick={() => A.branchmenu.setStaff(m.id, (m.branch || '') === mb.id ? '' : mb.id)}>{(m.branch || '') === mb.id ? 'Works here' : 'Assign here'}</button></div>)}
        <div className="xs muted">Ingredient stock is still counted for the whole restaurant, not per branch.</div></div></Sheet>}
      {edit && <Sheet close={() => setEdit(null)} tall label={edit.id ? 'Edit branch' : 'Add a branch'}><div className="col" style={{ gap: 10, padding: 16 }}>
        {T('name', 'Branch name')}{T('addr', 'Exact address')}{T('lat', 'GPS latitude', { inputMode: 'decimal' })}{T('lng', 'GPS longitude', { inputMode: 'decimal' })}{T('hours', 'Opening hours, for example Mon–Sat 9am–9pm')}{T('phone', 'Branch phone')}{T('manager', 'Branch manager')}
        <Field label="Pickup here"><Seg options={[{ v: 'yes', label: 'Yes' }, { v: 'no', label: 'No' }]} value={f.pickup || 'yes'} onChange={v => setF({ ...f, pickup: v })} /></Field>
        <Field label="Dine in here"><Seg options={[{ v: 'yes', label: 'Yes' }, { v: 'no', label: 'No' }]} value={f.dinein || 'yes'} onChange={v => setF({ ...f, dinein: v })} /></Field>
        {err && <div role="alert" className="xs" style={{ color: 'var(--danger)' }}>{err}</div>}
        <button type="button" className="btn pri" onClick={save} data-testid="save-branch">Save branch</button></div></Sheet>}
    </Page>
  );
}
