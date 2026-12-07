import React, { useState } from 'react';
import { useStore, A, royalCaterings, cateringOf } from '../store';
import * as C from '../engine/contract';
import { ALLERGENS } from '../data/seed';
import { Page, Pill, Chip, Seg, Field, TextInput, Empty, ListRow, List, Banner, Divider, Sheet, Confirm, ChatSheet, Ic, useNav, toast, naira } from '../core/ui';
import { fmtDate, fmtTime, ago, countdown } from '../core/format';
import { LedgerView } from './hirekit';
import { K, cStatus, catWhen, styleOf, pkgOf, CClauses, NeedChips, PriceCard, MenuList } from './caterkit';
import { catererOf } from '../data/catering';

const FD = "'Bricolage Grotesque',system-ui,sans-serif";
const H = { fontFamily: FD, fontWeight: 700, fontSize: 17 };
const Area = ({ value, onChange, rows = 3, placeholder, label }) => <div className="input" style={{ height: 'auto', padding: '12px 16px' }}><textarea rows={rows} style={{ flex: 1, background: 'none', border: 0, outline: 0, resize: 'none' }} value={value} onChange={onChange} placeholder={placeholder} aria-label={label} /></div>;
const Tick = ({ on, onClick, children, label }) => (
  <button type="button" role="checkbox" aria-checked={!!on} aria-label={label} className="card row" style={{ padding: '10px 12px', gap: 10, textAlign: 'left', alignItems: 'flex-start', boxShadow: on ? 'inset 0 0 0 2px var(--ok)' : 'inset 0 0 0 1.5px var(--line)' }} onClick={onClick}>
    <div style={{ width: 22, height: 22, borderRadius: 7, flex: 'none', display: 'grid', placeItems: 'center', background: on ? 'var(--btn)' : 'var(--surface2)', color: 'var(--btn-ink)', marginTop: 1 }}>{on && <Ic n="check" s={14} w={3} />}</div>
    <span className="sm" style={{ lineHeight: 1.4 }}>{children}</span>
  </button>
);
const hardClauses = b => K.buildClauses(b, catererOf(b.catererId)).flatMap(s => s.items).filter(i => i.kind === 'hard');
const DECLINE = ['Fully booked on that date', 'Too short notice', 'Guest count is outside our range', 'Cannot meet the allergen rules', 'Outside our delivery area'];

/* ============================ list ============================ */
function Enquiries() {
  const nav = useNav(), s = useStore();
  const [tab, setTab] = useState('new');
  const all = royalCaterings(s);
  const sets = { new: ['requested', 'quoted'], up: ['confirmed', 'menu_sub', 'ready', 'serving'], done: ['served', 'completed', 'declined', 'cancelled', 'disputed'] };
  const list = all.filter(b => sets[tab].includes(b.status)), cnt = k => all.filter(b => sets[k].includes(b.status)).length;
  return (
    <Page title="Catering" sub="Events booked with Royal Taste Catering" back={() => nav.reset('orders')}>
      <div className="pad col" style={{ gap: 12 }}>
        <Seg options={[{ v: 'new', label: 'Enquiries', count: cnt('new') || undefined }, { v: 'up', label: 'Upcoming', count: cnt('up') || undefined }, { v: 'done', label: 'Done' }]} value={tab} onChange={setTab} />
        {!list.length && <Empty icon="users" title={tab === 'new' ? 'No new enquiries' : tab === 'up' ? 'No upcoming events' : 'Nothing finished yet'} text={tab === 'new' ? 'Event requests appear here with the guest rules attached.' : 'Nothing here right now.'} />}
        {list.map(b => (
          <button key={b.id} type="button" className="card col" style={{ padding: 14, gap: 10, textAlign: 'left' }} onClick={() => nav.go('enquiry', { catering: b.id })} aria-label={`Open enquiry ${b.id}`}>
            <div className="row between"><b>#{b.id}</b>{cStatus(b)}</div>
            <div className="sm muted">{b.alias} · {b.type} · {b.guests} guests · {catWhen(b)}</div>
            <NeedChips needs={b.needs} privacy={b.privacy} />
            <div className="row between"><span className="xs muted">{b.status === 'requested' ? `Respond within ${countdown(b.createdAt + K.RESPOND_HOURS * 36e5 - Date.now())}` : ago(b.createdAt)}</span><b className="num">{naira(b.price.total - b.price.platform)}</b></div>
          </button>
        ))}
      </div>
    </Page>
  );
}

/* ============================ detail ============================ */
const bookingOf = (s, nav) => cateringOf(s, nav.params.catering || s.ui.catering) || royalCaterings(s)[0];

function MenuBuilder({ b }) {
  const pkg = pkgOf(b), mine = b.needs.allergens.filter(a => a.guests > 0).map(a => a.name);
  const [picked, setPicked] = useState(() => pkg.dishes.map(d => d.name));
  const [extra, setExtra] = useState([]), [nm, setNm] = useState(''), [als, setAls] = useState([]);
  const all = [...pkg.dishes.map(d => ({ name: d.name, allergens: d.al })), ...extra].filter(d => picked.includes(d.name));
  const res = K.checkMenu(all, b.needs);
  const toggle = n => setPicked(p => p.includes(n) ? p.filter(x => x !== n) : [...p, n]);
  const add = () => { const v = nm.trim(); if (!v || [...pkg.dishes.map(d => d.name), ...extra.map(d => d.name)].includes(v)) return; setExtra([...extra, { name: v, allergens: als }]); setPicked([...picked, v]); setNm(''); setAls([]); };
  const submit = () => { const r = A.catSubmitMenu(b.id, all); if (r.error) { toast(r.error, 'error'); return; } toast('Menu sent for approval'); };
  return (
    <div className="card col" style={{ padding: 16, gap: 12 }}>
      <div><b style={H}>Final menu</b><div className="xs muted" style={{ marginTop: 2 }}>Declare every dish and its allergens. We scan them against the guest rules. Nothing is cooked until the customer approves.</div></div>
      {b.menu.note && <Banner kind="warn" icon="alert">Customer asked: "{b.menu.note}"</Banner>}
      <div className="col" style={{ gap: 8 }}>
        {[...pkg.dishes.map(d => ({ name: d.name, allergens: d.al })), ...extra].map(d => {
          const clash = d.allergens.filter(a => mine.includes(a));
          return <Tick key={d.name} on={picked.includes(d.name)} onClick={() => toggle(d.name)} label={d.name}>
            <b>{d.name}</b>{d.allergens.length ? <span className="xs" style={{ color: clash.length ? 'var(--danger)' : 'var(--spice)', fontWeight: 600 }}> · contains {d.allergens.join(', ').toLowerCase()}</span> : <span className="xs muted"> · no major allergens</span>}
            {clash.length > 0 && <div className="xs" style={{ color: 'var(--danger)', marginTop: 2 }}>Clashes with a guest rule. Remove it or serve it only on a separate line to other guests.</div>}
          </Tick>;
        })}
      </div>
      <Field label="Add a dish">
        <div className="col" style={{ gap: 8 }}>
          <div className="row" style={{ gap: 8 }}><div className="grow"><TextInput value={nm} onChange={e => setNm(e.target.value)} placeholder="Peppered snail" aria-label="Dish name" onKeyDown={e => e.key === 'Enter' && add()} /></div><button type="button" className="btn sm" disabled={!nm.trim()} onClick={add}>Add</button></div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{ALLERGENS.map(a => <Chip key={a} warn on={als.includes(a)} onClick={() => setAls(als.includes(a) ? als.filter(x => x !== a) : [...als, a])}>{a}</Chip>)}</div>
          <div className="xs faint">Tick any allergens it contains. Leave empty only if it has none.</div>
        </div>
      </Field>
      {res.conflicts.length > 0 ? <Banner kind="danger">{res.conflicts[0].text}</Banner> : all.length ? <Banner kind="ok" icon="shield">Allergen check passed for {all.length} dishes.</Banner> : null}
      {res.warnings.map((w, i) => <Banner key={i} kind="warn">{w.text}</Banner>)}
      <button type="button" className="btn" disabled={!all.length || res.conflicts.length > 0} onClick={submit}>Send menu for approval</button>
    </div>
  );
}

function Enquiry() {
  const nav = useNav(), s = useStore(), b = bookingOf(s, nav);
  const [acks, setAcks] = useState([]), [chat, setChat] = useState(false), [dec, setDec] = useState(false), [ctr, setCtr] = useState(false);
  const [why, setWhy] = useState(DECLINE[0]), [amt, setAmt] = useState(''), [svc, setSvc] = useState([]);
  if (!b) return <Page title="Enquiry" back><Empty icon="users" title="No enquiries" text="Catering requests appear here." /></Page>;
  const st = b.status, style = styleOf(b.style), pkg = pkgOf(b), hard = hardClauses(b), staff = K.staffFor(b.guests, style);
  const payout = b.price.total - b.price.platform, open = ['requested', 'quoted'].includes(st), known = !['requested', 'quoted', 'declined'].includes(st);
  const all = acks.length === hard.length, deadline = b.createdAt + K.RESPOND_HOURS * 36e5;
  const accept = () => { const r = A.catAccept(b.id, acks); if (r.error) { toast(r.error, 'error'); return; } toast(`Signed. ${naira(b.price.deposit)} deposit released to you.`); };
  const counter = () => { const v = Math.round(+amt); if (!v || v < 50000) { toast('Enter a total of at least ₦50,000.', 'error'); return; } const r = A.catCounter(b.id, v, acks.length === hard.length ? acks : b.hardIds); if (r.error) { toast(r.error, 'error'); return; } setCtr(false); toast('New price sent'); };
  const serviceChecks = ['Allergen card on every dish', 'Allergen-free dishes on their own covered line with separate spoons', 'Serving staff briefed on affected guests', ...(b.privacy.noPhotos ? ['No photos or videos by staff'] : []), ...(b.needs.veg ? ['Vegetarian portions served separately'] : []), ...(b.needs.halal ? ['Halal portions served separately'] : [])];
  return (
    <Page title={b.alias} back={() => nav.reset('enquiries')} sub={`${b.id} · ${b.type}`} right={<button type="button" className="iconbtn" aria-label="Chat with customer" onClick={() => setChat(true)}><Ic n="msg" /></button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card" style={{ padding: 16 }}>
          <div className="row between">{cStatus(b)}<span className="xs muted">{ago(b.createdAt)}</span></div>
          <div className="col sm" style={{ gap: 6, marginTop: 12 }}>
            <div className="row between"><span className="muted">When</span><b>{catWhen(b)}</b></div>
            <div className="row between"><span className="muted">Guests</span><b>{b.guests} · {K.sizeOf(b.guests).label}</b></div>
            <div className="row between"><span className="muted">Service</span><b>{style.label}</b></div>
            <div className="row between"><span className="muted">Package</span><b>{pkg.name}</b></div>
            <div className="row between"><span className="muted">Serving staff</span><b>{staff}</b></div>
            <div className="row between" style={{ gap: 12 }}><span className="muted">Venue</span><b style={{ textAlign: 'right' }}>{known ? b.venueLabel : `${b.area} (full address after you accept)`}</b></div>
            <div className="row between"><span className="muted">Your payout</span><b className="num" style={{ color: 'var(--ok)' }}>{naira(payout)}</b></div>
          </div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <b style={H}>Guest rules</b>
          <div style={{ margin: '10px 0' }}><NeedChips needs={b.needs} privacy={b.privacy} /></div>
          {(b.likes || b.dislikes || b.menuNotes) && <div className="col sm muted" style={{ gap: 4 }}>{b.likes && <div><b>Likes:</b> {b.likes}</div>}{b.dislikes && <div><b>Dislikes:</b> {b.dislikes}</div>}{b.menuNotes && <div><b>Notes:</b> {b.menuNotes}</div>}</div>}
        </div>

        {st === 'requested' && <div className="card col" style={{ padding: 16, gap: 10 }}>
          <div><b style={H}>Sign the safety rules</b><div className="xs muted" style={{ marginTop: 2 }}>You must tick every MUST FOLLOW rule to accept. Respond within {countdown(deadline - Date.now())}.</div></div>
          {hard.map(c => <Tick key={c.id} on={acks.includes(c.id)} label={`Rule ${c.id}`} onClick={() => setAcks(a => a.includes(c.id) ? a.filter(x => x !== c.id) : [...a, c.id])}><b className="num">{c.id}</b> {c.text}</Tick>)}
          <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setAcks(all ? [] : hard.map(c => c.id))}>{all ? 'Clear all' : 'Tick all'}</button>
          <div className="row" style={{ gap: 8 }}><button type="button" className="btn" disabled={!all} onClick={accept}><Ic n="key" s={18} />Accept and sign</button></div>
          <div className="row" style={{ gap: 8 }}><button type="button" className="btn sec" disabled={!all} onClick={() => { setAmt(String(b.price.total)); setCtr(true); }}>Propose new price</button><button type="button" className="btn sec" onClick={() => setDec(true)}>Decline</button></div>
        </div>}
        {st === 'quoted' && <Banner kind="gold" icon="clock">You proposed {naira(b.proposedTotal)}. Waiting for the customer to accept.</Banner>}
        {st === 'confirmed' && <>
          <Banner kind="ok" icon="check">You signed {b.hardIds.length} rules and received the {naira(b.price.deposit)} deposit. Send the final menu at least 72 hours before the event.</Banner>
          <MenuBuilder b={b} />
        </>}
        {st === 'menu_sub' && <div className="card" style={{ padding: 16 }}><b style={H}>Menu awaiting approval</b><div className="xs muted" style={{ margin: '2px 0 10px' }}>Sent {ago(b.menu.submittedAt)}. You cannot change it unless the customer asks.</div><MenuList list={b.menu.list} needs={b.needs} /></div>}
        {st === 'ready' && <div className="card col" style={{ padding: 16, gap: 10 }}>
          <b style={H}>Approved menu</b><MenuList list={b.menu.list} needs={b.needs} />
          <button type="button" className="btn" onClick={() => { const r = A.catStart(b.id); if (r.error) toast(r.error, 'error'); else toast('Service started'); }}><Ic n="utensils" s={18} />Start service</button>
          {s.demo && !b.fast && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => { A.catFast(b.id); toast('Jumped to event day'); }}>Demo: it is the event day</button>}
        </div>}
        {st === 'serving' && <div className="card col" style={{ padding: 16, gap: 10 }}>
          <div className="row between"><b style={H}>Service checklist</b><span className="num sm">{svc.length}/{serviceChecks.length}</span></div>
          {serviceChecks.map(x => <Tick key={x} on={svc.includes(x)} label={x} onClick={() => setSvc(a => a.includes(x) ? a.filter(y => y !== x) : [...a, x])}>{x}</Tick>)}
          <button type="button" className="btn" disabled={svc.length < serviceChecks.length} onClick={() => { const r = A.catServed(b.id, svc); if (r.error) toast(r.error, 'error'); else toast('Marked as served'); }}>Mark service finished</button>
        </div>}
        {st === 'served' && <Banner kind="gold" icon="clock">Waiting for the customer to confirm. Your {naira(b.escrow.held - b.price.platform)} balance is released then, or automatically in {countdown((b.tServed || 0) + K.AUTO_HOURS * 36e5 - Date.now())}.</Banner>}
        {st === 'completed' && <Banner kind="ok" icon="check">Completed. {naira(b.escrow.paid)} was paid to you in total.</Banner>}
        {st === 'disputed' && <Banner kind="danger" icon="shield">The customer reported "{b.dispute?.reason}". Funds are frozen while FoodVerse reviews the evidence.</Banner>}
        {['declined', 'cancelled'].includes(st) && <Banner kind="danger" icon="alert">{st === 'declined' ? 'You declined this enquiry.' : 'The customer cancelled.'} {b.escrow.paid ? `You kept ${naira(b.escrow.paid)} under the cancellation terms.` : ''}</Banner>}

        <div className="card" style={{ padding: 16 }}><b style={H}>Price</b><div style={{ marginTop: 10 }}><PriceCard price={b.price} guests={b.guests} pkgName={pkg.name} /></div></div>
        <List>
          <ListRow icon="contract" title="Contract and ledger" sub={`Fingerprint ${b.hash.slice(0, 10)}…`} onClick={() => nav.go('rccontract', { catering: b.id })} />
          <ListRow icon="msg" title="Chat with customer" onClick={() => setChat(true)} />
        </List>
      </div>
      {chat && <ChatSheet thread={`catering:${b.id}`} me="restaurant" title={b.alias} sub={`Event ${b.id}`} onClose={() => setChat(false)} quick={['Menu is on its way', 'We will label every tray', 'Can you confirm the guest count?']} />}
      {dec && <Sheet close={() => setDec(false)} label="Decline enquiry"><h2 className="d" style={{ marginBottom: 6 }}>Decline this enquiry</h2><p className="muted sm" style={{ marginBottom: 10 }}>The customer is refunded in full.</p><div className="col" style={{ gap: 8 }}>{DECLINE.map(r => <Chip key={r} on={why === r} onClick={() => setWhy(r)} style={{ height: 'auto', minHeight: 40, padding: '10px 16px', whiteSpace: 'normal', textAlign: 'left' }}>{r}</Chip>)}</div><button type="button" className="btn danger" style={{ marginTop: 14 }} onClick={() => { A.catDecline(b.id, why); setDec(false); toast('Enquiry declined'); }}>Decline enquiry</button></Sheet>}
      {ctr && <Sheet close={() => setCtr(false)} label="Propose a new price"><h2 className="d" style={{ marginBottom: 6 }}>Propose a new price</h2><p className="muted sm" style={{ marginBottom: 10 }}>Current total {naira(b.price.total)} including the FoodVerse fee. The customer must accept before you are confirmed.</p><TextInput type="number" inputMode="numeric" value={amt} onChange={e => setAmt(e.target.value)} aria-label="New total in naira" icon="tag" /><button type="button" className="btn" style={{ marginTop: 14 }} onClick={counter}>Send new price</button></Sheet>}
    </Page>
  );
}

function RcContract() {
  const nav = useNav(), s = useStore(), b = bookingOf(s, nav);
  const [tab, setTab] = useState('terms');
  if (!b) return <Page title="Contract" back><Empty icon="contract" title="No contract" /></Page>;
  return (
    <Page title="Contract" sub={`${b.id} · ${b.alias}`} back>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card" style={{ padding: 16 }}><b>Fingerprint</b><div className="num sm" style={{ wordBreak: 'break-all', margin: '8px 0 0', color: 'var(--ink2)' }}>{b.hash}</div></div>
        <Seg options={[{ v: 'terms', label: 'Terms' }, { v: 'ledger', label: 'Ledger' }]} value={tab} onChange={setTab} />
        {tab === 'terms' ? <CClauses b={b} /> : <LedgerView b={b} />}
      </div>
    </Page>
  );
}

export const RCATER_SCREENS = { enquiries: Enquiries, enquiry: Enquiry, rccontract: RcContract };
export const RCATER_MENU = [['enquiries', 'Catering enquiries'], ['enquiry', 'Catering enquiry', s => ({ catering: (royalCaterings(s).find(b => b.status === 'requested') || royalCaterings(s)[0] || {}).id })], ['rccontract', 'Catering contract', s => ({ catering: (royalCaterings(s)[0] || {}).id })]];
export const RCATER_NOTES = {
  enquiries: ['Event requests for the restaurant\'s catering arm, with guest numbers and allergy rules attached.'],
  enquiry: ['The caterer must tick <b>every MUST FOLLOW rule</b> before accepting. That signature goes on the tamper-evident log.', 'The 30% deposit is released on acceptance. The rest arrives after the customer confirms service.', 'The final menu is scanned for undeclared allergens before it can be sent.', 'Service cannot start until the customer approves the menu, and finishing needs the service checklist.'],
  rccontract: ['Same contract and ledger the customer sees.'],
};
