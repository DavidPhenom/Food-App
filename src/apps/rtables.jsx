import React, { useState } from 'react';
import { useStore, A, restId } from '../store';
import { Page, Pill, Field, TextInput, Box, Section, Empty, Banner, toast } from '../core/ui';
import * as DN from '../data/dine';
import * as SC from '../data/sched';
import * as OP from '../data/opsrec';
import { pl } from '../core/format';

/* Dine-in: the restaurant sets how many seats it has, then sees today's bookings and seats guests with their code.
   Seats are counted, not mapped to tables. */
const TONE = { request: 'info', booked: 'warn', seated: 'ok', cancelled: '', noshow: 'danger', declined: '' }, LBL = { request: 'Group request', booked: 'Booked', seated: 'Seated', cancelled: 'Cancelled', noshow: 'Did not come', declined: 'Declined' };
/* Every section sits in its own box, with its heading on top, so a setting is always tied to the title it belongs to. */
const STASH = {};
export function Tables() {
  React.useEffect(() => { A.dine.sweep(); A.dine.refresh && A.dine.refresh('restaurant'); }, []);
  const s = useStore(), rid = restId(s), cfg = DN.cfgOf(s.rest.dine), [f, setF] = useState((STASH[rid] && STASH[rid].f) || { seats: String(cfg.seats), stay: String(cfg.stay), hold: String(cfg.hold), maxParty: String(cfg.maxParty), maxGroup: String(cfg.maxGroup || 0) }), [why, setWhy] = useState({}), [err, setErr] = useState(''), [tbl, setTbl] = useState((STASH[rid] && STASH[rid].tbl) || cfg.tables), [dep, setDep] = useState((STASH[rid] && STASH[rid].dep) || String(cfg.deposit || 0)), [codes, setCodes] = useState({}), now = Date.now();
  const brs = OP.branchesOf(s, rid) || [], list = A.dine.forRest(rid).filter(b => b.status === 'request' || b.status === 'booked' || b.status === 'seated' || now - b.at < 864e5);
  const draft = on => ({ on, seats: +f.seats, stay: +f.stay, hold: +f.hold, maxParty: +f.maxParty, maxGroup: +f.maxGroup || 0, tables: tbl, deposit: +dep || 0 }), problem = DN.checkCfg(draft(cfg.on)), placed = tbl.reduce((n, x) => n + (+x.seats || 0), 0), left = (+f.seats || 0) - placed;
  /* Changes save themselves as soon as they are valid, so leaving the page never loses them. An invalid draft is kept until you come back. */
  const live = React.useRef(null); live.current = { f, tbl, dep, d: draft(cfg.on), problem, same: JSON.stringify(DN.cfgOf(draft(cfg.on))) === JSON.stringify(cfg) };
  React.useEffect(() => { const t = setTimeout(() => { const l = live.current; if (!l.problem && !l.same) { const r = A.dine.setCfg(l.d); if (!(r && r.error)) delete STASH[rid]; } else if (l.problem) STASH[rid] = { f, tbl, dep }; }, 500); return () => clearTimeout(t); }, [f, tbl, dep]);
  React.useEffect(() => () => { const l = live.current; if (l && !l.problem && !l.same) { const r = A.dine.setCfg(l.d); if (!(r && r.error)) delete STASH[rid]; } else if (l && l.problem) STASH[rid] = { f: l.f, tbl: l.tbl, dep: l.dep }; }, []);
  const unsaved = !problem && JSON.stringify(DN.cfgOf(draft(cfg.on))) !== JSON.stringify(cfg);
  const save = on => { const r = A.dine.setCfg(draft(on)); if (r.error) { setErr(r.error); return; } setErr(''); toast(on ? 'Table bookings are on' : 'Table bookings are off'); };
  const seat = async b => { const r = await A.dine.seat(b.id, codes[b.id]); if (r && r.error) toast(r.error, 'error'); else { toast('Guest seated'); setCodes(c => ({ ...c, [b.id]: '' })); } };
  const HELP = { seats: ['Seats in the restaurant', 'How many guests can sit at the same time.', ''], maxParty: ['Largest group that books instantly', 'Groups up to this size book in the app and get a table straight away. It cannot be more than your seats' + (tbl.length ? ', or your biggest table.' : '.'), 'people'], maxGroup: ['Largest group by request', 'Bigger groups, up to this size, send a request that you accept or decline. Guests are never asked to phone. 0 turns requests off.', 'people'], stay: ['How long a booking keeps its seats', 'The usual time a group stays. The seats open up again after this.', 'minutes'], hold: ['Wait for late guests', 'If guests are this late, their seats are given back.', 'minutes'] };
  const num = k => <div className="row" style={{ gap: 12, alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderTop: k === 'seats' ? 'none' : '1px solid var(--line, #0001)' }}>
    <label htmlFor={'dn' + k} className="col grow" style={{ gap: 2, minWidth: 0 }}><b style={{ fontSize: 15 }}>{HELP[k][0]}</b><span className="xs muted">{HELP[k][1]}</span></label>
    <div className="col" style={{ alignItems: 'flex-end', gap: 2, flex: 'none' }}><input id={'dn' + k} className="input num" inputMode="numeric" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value.replace(/\D/g, '').slice(0, 3) })} style={{ width: 84, minHeight: 44, textAlign: 'center' }} />{HELP[k][2] && <span className="xs muted">{HELP[k][2]}</span>}</div></div>;
  const sum = +f.seats > 0 && +f.maxParty > 0 ? `With ${f.seats} seats, groups of up to ${f.maxParty} book instantly${+f.maxGroup > +f.maxParty ? `, groups of ${+f.maxParty + 1} to ${f.maxGroup} send a request` : ''}. Each booking keeps its seats for ${f.stay || '…'} minutes.` : '';
  return (
    <Page title="Dine in and tables" back>
      <div className="pad col" style={{ gap: 14 }}>
        <Box id="how" title="How booking works"><Banner kind="info">{tbl.length ? 'Guests are given a named table: the smallest free one that fits their group.' : 'No tables listed, so guests book seats and are not given a named table. List your tables below to give each booking a table.'} A booking holds its table or seats for the usual stay. If the guest has not come {cfg.hold} minutes after their time, it is freed.</Banner></Box>
        <Box id="seating" title="Seating" hint="The seats you declare are the limit for tables and groups.">
          <div className="col" style={{ gap: 4 }}>{num('seats')}{num('maxParty')}{num('maxGroup')}{num('stay')}{num('hold')}
            {sum && <div className="xs" role="status" style={{ padding: '8px 0' }}>{sum}</div>}
            {unsaved && <div className="xs muted" data-testid="autosave">Saving...</div>}{problem && <div className="xs muted" data-testid="unsaved">Not saved yet. Fix the problem below and it saves by itself.</div>}{(err || problem) && <div role="alert" className="xs" data-testid="cfg-problem" style={{ color: 'var(--danger)' }}>{err || problem}</div>}
            <div className="row" style={{ gap: 8 }}><button type="button" className="btn pri" disabled={!!problem} onClick={() => save(true)} data-testid="dine-on">{cfg.on ? 'Save changes' : 'Turn on table bookings'}</button>{cfg.on && <button type="button" className="btn" onClick={() => save(false)}>Turn off</button>}</div>
            <div className="xs muted">{cfg.on ? 'Table bookings are on.' : 'Table bookings are off. Customers cannot reserve or dine in.'}</div></div>
        </Box>
        <Box id="tables" title={`Tables (${tbl.length})`} hint="Optional. Tables must add up to no more than your declared seats.">
          <div className="col" style={{ gap: 8 }} data-testid="table-list">
            <div className="xs muted">Name each table and say how many it seats. A group of 3 takes a 4-seat table before a 6-seat one. {brs.length > 1 ? 'Say which branch each table is in.' : ''}</div>
            {tbl.map((x, i) => <div key={i} className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input className="input grow" aria-label={'Table name ' + (i + 1)} value={x.name} maxLength={24} onChange={e => setTbl(tbl.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} style={{ minWidth: 0, flex: '1 1 110px' }} />
              <input className="input num" aria-label={'Seats at ' + x.name} inputMode="numeric" value={x.seats} onChange={e => setTbl(tbl.map((y, j) => (j === i ? { ...y, seats: e.target.value.replace(/\D/g, '').slice(0, 2) } : y)))} style={{ width: 56 }} />
              {brs.length > 1 && <select className="input" aria-label={'Branch of ' + x.name} value={x.branch || ''} onChange={e => setTbl(tbl.map((y, j) => (j === i ? { ...y, branch: e.target.value } : y)))} style={{ flex: '1 1 100px', minWidth: 0 }}>{[['', 'Main'], ...brs.map(b => [b.id, b.name])].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
              <button type="button" className="iconbtn" aria-label={'Remove ' + x.name} onClick={() => setTbl(tbl.filter((_, j) => j !== i))}>✕</button></div>)}
            <button type="button" className="btn sec" data-testid="add-table" disabled={left <= 0} onClick={() => setTbl([...tbl, { id: 'T' + (Date.now() % 100000) + tbl.length, name: 'Table ' + (tbl.length + 1), seats: Math.max(1, Math.min(4, left)), branch: '' }])}>{left <= 0 ? 'All declared seats are placed' : 'Add a table'}</button>
            {tbl.length > 0 && <div className="sm" role={left < 0 ? 'alert' : 'status'} data-testid="seat-track" style={{ color: left < 0 ? 'var(--danger)' : undefined, fontWeight: 600 }}>{placed} of {+f.seats || 0} declared seats placed in {tbl.length} {pl(tbl.length, 'table')}. {left < 0 ? `${-left} too many: lower a table or raise the seats number above.` : left === 0 ? 'Every seat is in a table.' : `${left} left to place.`}</div>}
            {left < 0 && <button type="button" className="btn sm" onClick={() => setF({ ...f, seats: String(placed) })}>Set declared seats to {placed}</button>}
          </div>
        </Box>
        <Box id="deposit" title="Booking deposit">
          <div className="col" style={{ gap: 6 }}>
            <label htmlFor="dn-dep" className="col" style={{ gap: 2 }}><b style={{ fontSize: 15 }}>Deposit per guest (₦, 0 for none)</b><span className="xs muted">Held by FoodVerse when the guest books. Returned in full if they cancel at least {DN.DEPOSIT_REFUND_HOURS} hours ahead, counted towards the bill when they are seated, and kept by you if they cancel later or do not come.</span></label>
            <input id="dn-dep" className="input num" inputMode="numeric" value={dep} onChange={e => setDep(e.target.value.replace(/\D/g, '').slice(0, 5))} style={{ width: 120 }} />
            <div className="xs muted">Held in the app's protected balance, the same way chef and catering money is. Settlement through a bank or card provider is not connected yet.</div></div>
        </Box>
        <Box id="bookings" title={`Bookings and requests (${list.length})`}>
          {!list.length ? <Empty icon="utensils" title="No bookings yet" text="Bookings and dine-in orders show here, with the guest's code." /> :
            <div className="col" style={{ gap: 8 }}>{list.map(b => { const late = b.status === 'booked' && now > b.at + cfg.hold * 60000; return (
              <div key={b.id} className="card col" style={{ padding: 12, gap: 6 }} data-testid="booking-row">
                <div className="row" style={{ justifyContent: 'space-between' }}><b>{b.cust || 'Guest'} · {b.party} seat{b.party > 1 ? 's' : ''}{(b.tableName || b.table) ? ' · ' + (b.tableName || b.table) : ''}</b><Pill kind={TONE[b.status]}>{LBL[b.status]}</Pill></div>
                <div className="xs muted">{SC.whenText(b.at, now)}{b.orderId ? ' · food ordered ' + b.orderId : ''}{late ? ' · past the hold time' : ''}{b.deposit ? ` · deposit ₦${b.deposit.amount.toLocaleString('en-NG')} ${({ held: 'held', refunded: 'returned', kept: b.deposit.paid === 'wallet' ? 'kept, added to your balance after commission' : 'kept', applied: b.deposit.paid === 'wallet' && !b.orderId ? 'paid to you after commission' : 'counted to the bill' })[b.deposit.state]}` : ''}</div>
                {b.status === 'request' && <div className="col" style={{ gap: 6 }} data-testid="group-request">{b.note && <div className="xs">“{b.note}”</div>}<input className="input" aria-label="Reason if you decline" placeholder="Reason, if you decline" value={codes['r' + b.id] || ''} onChange={e => setCodes({ ...codes, ['r' + b.id]: e.target.value })} /><div className="row" style={{ gap: 8 }}><button type="button" className="btn pri sm" onClick={async () => { const r = await A.dine.decide(b.id, true); if (r && r.error) toast(r.error, 'error'); else toast('Group confirmed'); }}>Accept</button><button type="button" className="btn sm" onClick={async () => { const r = await A.dine.decide(b.id, false, codes['r' + b.id]); if (r && r.error) toast(r.error, 'error'); else toast('Declined'); }}>Decline</button></div></div>}
                {b.status === 'booked' && <div className="row" style={{ gap: 8 }}><input className="input" inputMode="numeric" maxLength={4} aria-label={'Seating code for ' + (b.cust || 'guest')} placeholder="4-digit code" value={codes[b.id] || ''} onChange={e => setCodes({ ...codes, [b.id]: e.target.value.replace(/\D/g, '') })} style={{ flex: 1, minHeight: 44 }} /><button type="button" className="btn sm" onClick={() => seat(b)}>Seat guest</button><button type="button" className="btn sm" onClick={() => A.dine.noShow(b.id)}>No show</button></div>}
              </div>); })}</div>}
        </Box>
      </div>
    </Page>
  );
}
