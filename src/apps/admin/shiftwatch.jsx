import React, { useState } from 'react';
import { A } from '../../store';
import { toast } from '../../core/ui';
import { useNow } from '../../core/now';
import * as TK from '../../data/shifttrack';
import { mapLink } from '../../data/geo';
import { Badge, Btn, Card, Table, Field, Switch } from './ui';

const ago = ts => { if (!ts) return 'never'; const m = TK.mins(Date.now() - ts); return m < 1 ? 'just now' : m + ' min ago'; };
/* Watching couriers who are on a reserved shift: where they are, how far and how fast they moved, and why a shift is not counted as active. */
export default function ShiftBoard({ edit }) {
  useNow(); const rows = A.track.board(), c = A.track.cfg(), [pick, setPick] = useState(null), [cf, setCf] = useState(null), cv = cf || c, [err, setErr] = useState('');
  const sel = rows.find(r => r.b.id === pick), logs = (A.track.state().log || []).slice(0, 12);
  const save = () => { const r = A.track.setCfg(cv); if (r && r.error) { setErr(r.error); return toast(r.error, 'error'); } setErr(''); setCf(null); toast('Watching settings saved'); };
  const remind = id => { const r = A.track.remind(id); if (r && r.error) return toast(r.error, 'error'); toast('Message sent: ' + r.title); };
  const n = (k, label) => <Field label={label}><input className="av-input" type="number" value={cv[k]} disabled={!edit} aria-label={label} onChange={e => setCf({ ...cv, [k]: e.target.value })} /></Field>;
  return (<>
    <Card title="Watch shifts live" sub="Couriers on a shift or heading to it. Position, movement and speed are recorded only during the shift." pad={false}>
      <div data-testid="shift-board"><Table rows={rows.map(r => ({ ...r, id: r.b.id }))} empty="No courier is on a shift right now." cols={[
        { k: 'n', h: 'Courier', r: r => <b>{r.b.name}</b> },
        { k: 'a', h: 'Shift', r: r => r.sl.area + ' · ' + r.sl.from + ' to ' + r.sl.to },
        { k: 's', h: 'State', r: r => <Badge tone={TK.REASONS[r.code].tone}>{TK.REASONS[r.code].label}</Badge> },
        { k: 'l', h: 'Last seen', r: r => ago(r.t.last && r.t.last.ts) },
        { k: 'd', h: 'Distance', r: r => (r.t.dist / 1000).toFixed(1) + ' km' },
        { k: 'v', h: 'Speed now / top / average', r: r => Math.round(r.t.last ? r.t.last.kmh : 0) + ' / ' + Math.round(r.t.maxKmh || 0) + ' / ' + Math.round(r.avg) + ' km/h' },
        { k: 'x', h: '', r: r => <div className="av-row" style={{ gap: 6 }}><Btn onClick={() => setPick(r.b.id)}>Trail</Btn>{edit && r.code !== 'ok' && <Btn onClick={() => remind(r.b.id)}>Send reminder</Btn>}</div> },
      ]} /></div>
    </Card>
    {sel && <Card title={sel.b.name + ': movements'} sub={sel.t.pts.length + (sel.t.pts.length === 1 ? ' reading' : ' readings') + ' kept (latest 240). Newest first.'}>
      {sel.t.last && <div className="xs" style={{ marginBottom: 8 }}>Last position: <a href={mapLink(sel.t.last)} target="_blank" rel="noreferrer">open on a map</a>{sel.t.last.acc != null ? ' (accurate to about ' + sel.t.last.acc + ' m)' : ''}</div>}
      {sel.t.alerts.length > 0 && <div className="xs" style={{ marginBottom: 8 }}><b>Problems seen:</b> {sel.t.alerts.slice(0, 6).map(a => TK.REASONS[a.code].label + ' at ' + new Date(a.ts).toLocaleTimeString()).join(' · ')}</div>}
      <Table rows={sel.t.pts.slice(-30).reverse().map((p, i) => ({ ...p, id: i }))} empty="No readings yet." cols={[{ k: 't', h: 'Time', r: p => new Date(p.ts).toLocaleTimeString() }, { k: 'p', h: 'Position', r: p => <a href={mapLink(p)} target="_blank" rel="noreferrer">{p.lat.toFixed(5)}, {p.lng.toFixed(5)}</a> }, { k: 'm', h: 'Moved', r: p => p.m + ' m' }, { k: 'v', h: 'Speed', r: p => p.kmh + ' km/h' }]} />
      <div style={{ marginTop: 8 }}><Btn onClick={() => setPick(null)}>Close</Btn></div>
    </Card>}
    <Card title="How watching works" sub="What is checked, and what the courier is told">
      <div className="av-grid2">{n('pingSec', 'Location check every (seconds)')}{n('noSignalMin', 'No signal after (minutes)')}{n('idleMin', 'Not moving after (minutes)')}{n('maxKmh', 'Impossible speed above (km/h)')}{n('msgGapMin', 'Gap between reminders (minutes)')}
        <Field label="Watching"><Switch on={!!cv.on} disabled={!edit} onChange={v => edit && setCf({ ...cv, on: v })} label="Watch couriers during shifts" /></Field></div>
      {err && <div className="av-note warn" role="alert" style={{ marginTop: 8 }}>{err}</div>}
      {edit && cf && <div style={{ marginTop: 10 }}><Btn kind="pri" onClick={save}>Save</Btn> <Btn onClick={() => { setCf(null); setErr(''); }}>Cancel</Btn></div>}
      <div className="av-note" style={{ marginTop: 10 }}>The courier gets one fixed message per reason, at most one every {c.msgGapMin} minutes, saying why the shift is not counted as active: not checked in, no signal, location off, not moving, or a location jump. Standing still is not flagged while the courier carries an order. This tool shows where the phone says it is. It cannot prove who is holding it.</div>
      {logs.length > 0 && <Table rows={logs.map((l, i) => ({ ...l, id: i }))} cols={[{ k: 't', h: 'When', r: l => new Date(l.ts).toLocaleString() }, { k: 'x', h: 'What', r: l => l.text }]} />}
    </Card>
  </>);
}
