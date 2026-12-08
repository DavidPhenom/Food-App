import React from 'react';
import * as PL from '../engine/plan';
import { Chip, Ic, DateInput } from '../core/ui';
import { isoDay, fmtDate } from '../core/format';

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/* The date rules of a plan, or of one phase: a start and end with weekdays, or exact dates. */
export function SpecEditor({ spec, chef, onChange, min, kinds, tag }) {
  const set = patch => onChange({ ...spec, ...patch }), toggleDay = d => set({ days: (spec.days || []).includes(d) ? spec.days.filter(x => x !== d) : [...(spec.days || []), d] });
  return (
    <div className="col" style={{ gap: 10, minWidth: 0 }}>
      {kinds && <div className="row" style={{ gap: 8 }}>{kinds.map(([k, l]) => <Chip key={k} on={spec.kind === k} onClick={() => set({ kind: k })}>{l}</Chip>)}</div>}
      {(spec.kind === 'range' || spec.kind === 'ongoing') && <>
        <div className="col" style={{ gap: 10 }}>
          <div style={{ minWidth: 0 }}><div className="xs muted">Starts</div><DateInput min={min} value={spec.start || min} onChange={v => set({ start: v, ...(spec.kind === 'range' && spec.end && spec.end < v ? { end: v } : {}) })} label={(tag || 'Plan') + ' start'} /></div>
          {spec.kind === 'range' && <div style={{ minWidth: 0 }}><div className="xs muted">Ends</div><DateInput min={spec.start || min} value={spec.end || spec.start || min} onChange={v => set({ end: v })} label={(tag || 'Plan') + ' end'} /></div>}
        </div>
        <div><div className="xs muted" style={{ marginBottom: 4 }}>Which days</div><div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{[1, 2, 3, 4, 5, 6, 0].map(d => <Chip key={d} on={(spec.days || [1, 2, 3, 4, 5]).includes(d)} onClick={() => toggleDay(d)} disabled={!chef.days.includes(d)}>{WD[d]}</Chip>)}</div></div>
      </>}
      {spec.kind === 'custom' && <div className="col" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 8 }}><div className="grow" style={{ minWidth: 0 }}><DateInput min={min} value={spec.pick || ''} off={d => PL.unavail(chef, d)} snap={d => PL.nextOpen(chef, d)} onChange={v => set({ pick: v })} label={'Add a date' + (tag ? ' to ' + tag : '')} /></div><button type="button" className="btn sec" style={{ width: 'auto' }} disabled={!spec.pick} onClick={() => set({ dates: [...new Set([...(spec.dates || []), spec.pick])].sort(), pick: '' })}>Add</button></div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{(spec.dates || []).map(d => <Chip key={d} on onClick={() => set({ dates: spec.dates.filter(x => x !== d) })}>{fmtDate(d)} ✕</Chip>)}{!(spec.dates || []).length && <span className="xs muted">No dates yet. Pick them here or tap days on the calendar below.</span>}</div>
      </div>}
    </div>
  );
}

/* A long plan in phases: each phase is a stretch of dates with its own meals, booked and paid when the customer is ready. */
export function PhasesEditor({ chef, p, set }) {
  const l = PL.phasesOf(p), upd = (id, v) => set({ phases: l.map(x => (x.id === id ? v : x)) }), min = isoDay();
  return (
    <div className="col" style={{ gap: 10 }} data-testid="phases">
      {l.map((ph, i) => { const n = PL.specDates(ph).length;
        return <div key={ph.id} className="card col" style={{ padding: 12, gap: 10, minWidth: 0 }} data-testid={'phase-' + i}>
          <div className="row between" style={{ gap: 8 }}>
            <div className="input grow" style={{ minWidth: 0 }}><input value={ph.label || ''} maxLength={30} aria-label={'Name of phase ' + (i + 1)} placeholder={'Phase ' + (i + 1)} onChange={e => upd(ph.id, { ...ph, label: e.target.value })} /></div>
            {l.length > 1 && <button type="button" className="link" onClick={() => set({ phases: l.filter(x => x.id !== ph.id) })}>Remove</button>}
          </div>
          <SpecEditor spec={ph} chef={chef} min={min} tag={ph.label || 'Phase ' + (i + 1)} kinds={[['range', 'Duration'], ['custom', 'Custom dates']]} onChange={v => upd(ph.id, v)} />
          <div className="xs muted">{n} session{n === 1 ? '' : 's'}{n ? ` · ${fmtDate(PL.specDates(ph)[0])}${n > 1 ? ' to ' + fmtDate(PL.specDates(ph)[n - 1]) : ''}` : ''}{i === 0 ? ' · booked and paid when you sign' : ' · you book and pay this later'}</div>
        </div>; })}
      {l.length < PL.MAX_PHASES && <button type="button" className="btn sec" style={{ width: '100%' }} onClick={() => set({ phases: [...l, PL.newPhase(p)] })} data-testid="add-phase"><Ic n="plus" s={17} />Add a phase</button>}
    </div>
  );
}

