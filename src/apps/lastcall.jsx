import React, { useEffect, useState } from 'react';
import { useStore, A } from '../store';
import { Page, Pill as P0, Chip, Stepper, Field, TextInput, Empty, Banner, Sheet, Confirm, toast, useNav } from '../core/ui';
import { useNow } from '../core/now';
import * as LC from '../data/lastcall';

const Pill = ({ children, ...p }) => <P0 {...p} style={{ whiteSpace: 'nowrap', flex: 'none' }}>{children}</P0>;
const Section = ({ title, children }) => <div className="col" style={{ gap: 10 }}><h2 className="d" style={{ fontSize: 18 }}>{title}</h2>{children}</div>;
const money = v => '₦' + Number(v || 0).toLocaleString('en-NG');
const win = b => LC.hhmm(b.from) + ' to ' + LC.hhmm(b.to);
const STATUS = { reserved: 'Reserved', collected: 'Collected', cancelled: 'Cancelled', refunded: 'Refunded', noshow: 'Not collected' };
const NOTE = 'Last Call food was cooked for today and is sold at a lower price. The restaurant says what it may contain; check it against your own allergies. FoodVerse does not inspect the bag.';

/* the ticking that closes windows runs whenever one of these screens is open */
const useTick = () => { useNow(); useEffect(() => { A.lastcall.tick(); const t = setInterval(() => A.lastcall.tick(), 30000); return () => clearInterval(t); }, []); };

function BagCard({ b, user, onReserve }) {
  const ph = LC.phase(b), blocked = LC.clash(b, user), can = ph === 'open' || ph === 'soon';
  return (
    <div className="card col" data-testid={'lc-bag-' + b.id} style={{ padding: 14, gap: 8 }}>
      <div className="row between" style={{ alignItems: 'flex-start', gap: 8 }}><div><b style={{ fontSize: 16 }}>{b.title}</b><div className="xs muted">{b.restName} · {LC.KINDS[b.kind]}</div></div><Pill kind={ph === 'open' ? 'leaf' : ''}>{LC.PHASE[ph]}</Pill></div>
      <div className="row" style={{ gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}><b className="num" style={{ fontSize: 20 }}>{money(b.price)}</b><span className="xs muted" style={{ textDecoration: 'line-through' }}>{money(b.value)}</span><span className="xs" style={{ fontWeight: 700 }}>Save {LC.savePct(b)}%</span><span className="xs muted">· {b.left} left</span></div>
      <div className="sm">{b.what}</div>
      <div className="xs muted">Collect {win(b)} · {b.made}</div>
      <div className="xs" data-testid={'lc-allergens-' + b.id}><b>May contain:</b> {b.allergens.length ? b.allergens.join(', ') : 'none of the listed allergens'}</div>
      {blocked.length > 0 && <Banner kind="warn" icon="alert">{blocked[0] === LC.UNKNOWN ? 'This kitchen cannot rule out any allergen, and you have allergies on your profile, so it is blocked for you.' : 'May contain ' + blocked.join(', ') + ', which are on your allergy list. Blocked for you.'}</Banner>}
      <button type="button" className="btn" disabled={!can || blocked.length > 0} onClick={() => onReserve(b)} data-testid={'lc-reserve-' + b.id}>{can ? 'Reserve' : LC.PHASE[ph]}</button>
    </div>
  );
}

function ReserveSheet({ b, onClose }) {
  const s = useStore(), bal = (s.wallet && s.wallet.balance) || 0, max = Math.max(1, Math.min(LC.MAX_PER_CLAIM, b.left)), [q, setQ] = useState(1), [err, setErr] = useState(''), total = Math.round(b.price * q * 100) / 100;
  const go = async () => { const r = await A.lastcall.reserve(b.id, q); if (r.error) return setErr(r.error); toast('Reserved. Show your code at pickup.'); onClose(); };
  return (
    <Sheet close={onClose} label={'Reserve ' + b.title}>
      <div className="row between" style={{ marginBottom: 8 }}><h2 className="d">Reserve a bag</h2><button type="button" className="link" onClick={onClose}>Close</button></div>
      <div className="col" style={{ gap: 12 }}>
        <div><b>{b.title}</b><div className="xs muted">{b.restName} · collect {win(b)}</div></div>
        <Field label="How many bags?"><Stepper value={q} onChange={v => { setQ(v); setErr(''); }} min={1} max={max} label="Bags" /></Field>
        <div className="card col sm" style={{ padding: 12, gap: 4 }}><div className="row between"><span className="muted">Total</span><b className="num" data-testid="lc-total">{money(total)}</b></div><div className="row between"><span className="muted">Your wallet</span><span className="num">{money(bal)}</span></div></div>
        <div className="xs muted" data-testid="lc-terms">Paid from your wallet now. Cancel free until {LC.hhmm(b.from - LC.CANCEL_BEFORE_MIN * 60000)}; after that the food is set aside for you and the money is kept if you do not collect it. The restaurant gets paid when you show your 4-digit code.</div>
        <div className="xs"><b>May contain:</b> {b.allergens.length ? b.allergens.join(', ') : 'none of the listed allergens'}</div>
        {err && <Banner kind="warn" icon="alert" role="alert">{err}</Banner>}
        <button type="button" className="btn" onClick={go} data-testid="lc-confirm">Pay {money(total)} and reserve</button>
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  );
}

function MyClaim({ c, b }) {
  const [ask, setAsk] = useState(false), now = Date.now(), can = LC.canCancel(c, b, now), done = c.status !== 'reserved';
  return (
    <div className="card col" data-testid={'lc-claim-' + c.id} style={{ padding: 14, gap: 6 }}>
      <div className="row between"><b>{c.qty} × {b.title}</b><Pill kind={c.status === 'collected' ? 'leaf' : ''}>{STATUS[c.status]}</Pill></div>
      <div className="xs muted">{b.restName} · collect {win(b)} · {money(c.total)}</div>
      {!done && <div className="col" style={{ gap: 2, alignItems: 'flex-start' }}><span className="xs muted">Show this code at pickup</span><b className="num" data-testid="lc-code" style={{ fontSize: 32, letterSpacing: '0.2em' }}>{c.code}</b></div>}
      {c.why && <div className="xs muted">{c.why}</div>}
      {!done && (can ? <button type="button" className="btn ghost" onClick={() => setAsk(true)}>Cancel for a full refund</button> : <div className="xs muted">Free cancelling ended {LC.CANCEL_BEFORE_MIN} minutes before pickup opened.</div>)}
      {ask && <Confirm title="Cancel this reservation?" text={money(c.total) + ' goes back to your wallet.'} confirm="Cancel reservation" cancel="Keep it" onClose={() => setAsk(false)} onConfirm={async () => { setAsk(false); const r = await A.lastcall.cancel(c.id); if (r.error) toast(r.error, 'error'); else toast('Cancelled. Refunded.'); }} />}
    </div>
  );
}

export function CustomerLastCall() {
  useTick(); const s = useStore(), [pick, setPick] = useState(null), lc = s.lastcall || LC.empty(), now = Date.now();
  const mine = lc.claims.filter(c => c.cust === s.user.email), on = lc.bags.filter(b => ['open', 'soon'].includes(LC.phase(b, now)) || (LC.phase(b, now) === 'soldout'));
  return (
    <Page title="Last Call" sub="Food made today at a lower price" back>
      <div className="pad col" style={{ gap: 14 }} data-testid="lastcall">
        <Banner icon="leaf">{NOTE}</Banner>
        {mine.length > 0 && <Section title="Your bags">{mine.map(c => { const b = lc.bags.find(x => x.id === c.bag); return b ? <MyClaim key={c.id} c={c} b={b} /> : null; })}</Section>}
        <Section title="On sale today">
          {on.length === 0 ? <Empty icon="leaf" title="Nothing on sale right now" text="Restaurants post bags when they have food left over. Check again later." /> : on.map(b => <BagCard key={b.id} b={b} user={s.user} onReserve={setPick} />)}
        </Section>
      </div>
      {pick && <ReserveSheet b={pick} onClose={() => setPick(null)} />}
    </Page>
  );
}

const DEF = { title: '', kind: 'surprise', what: '', qty: '5', price: '', value: '', from: '', to: '', made: '', allergens: [], allergensDone: false };
function PostSheet({ onClose }) {
  const [f, setF] = useState({ ...DEF, from: LC.hhmm(Date.now() + 36e5), to: LC.hhmm(Math.min(Date.now() + 3 * 36e5, LC.dayEnd(Date.now()))) }), [err, setErr] = useState('');
  const up = k => e => { setErr(''); setF({ ...f, [k]: e.target.value }); };
  const tog = a => { setErr(''); setF({ ...f, allergens: f.allergens.includes(a) ? f.allergens.filter(x => x !== a) : [...f.allergens, a], allergensDone: false }); };
  const go = async () => { const r = await A.lastcall.post({ ...f, qty: Number(f.qty), price: Number(f.price), value: Number(f.value) }); if (r.error) return setErr(r.error); toast('Bag posted'); onClose(); };
  return (
    <Sheet close={onClose} label="Post a bag" tall>
      <div className="row between" style={{ marginBottom: 8 }}><h2 className="d">Post a bag</h2><button type="button" className="link" onClick={onClose}>Close</button></div>
      <div className="col" style={{ gap: 12 }}>
        <Field label="Bag name"><TextInput value={f.title} onChange={up('title')} placeholder="e.g. Evening jollof bag" aria-label="Bag name" /></Field>
        <Field label="What is it?"><div className="row" style={{ gap: 6 }}>{Object.entries(LC.KINDS).map(([k, l]) => <Chip key={k} on={f.kind === k} onClick={() => setF({ ...f, kind: k })}>{l}</Chip>)}</div></Field>
        <Field label={f.kind === 'named' ? 'Dishes in the bag' : 'What the bag usually holds'}><TextInput value={f.what} onChange={up('what')} placeholder="e.g. Jollof rice, chicken, a side" aria-label="Contents" /></Field>
        <div className="row" style={{ gap: 10 }}><div className="grow"><Field label="Bags"><TextInput inputMode="numeric" value={f.qty} onChange={up('qty')} aria-label="Number of bags" /></Field></div><div className="grow"><Field label="Bag price (₦)"><TextInput inputMode="numeric" value={f.price} onChange={up('price')} aria-label="Bag price" /></Field></div><div className="grow"><Field label="Usual price (₦)"><TextInput inputMode="numeric" value={f.value} onChange={up('value')} aria-label="Usual price" /></Field></div></div>
        <div className="row" style={{ gap: 10 }}><div className="grow"><Field label="Pickup from"><TextInput value={f.from} onChange={up('from')} placeholder="18:00" aria-label="Pickup from" /></Field></div><div className="grow"><Field label="Pickup until"><TextInput value={f.to} onChange={up('to')} placeholder="20:00" aria-label="Pickup until" /></Field></div></div>
        <Field label="When was the food made?" hint="Customers see this."><TextInput value={f.made} onChange={up('made')} placeholder="e.g. Cooked today from 12:00" aria-label="When made" /></Field>
        <Field label="Allergens the bag may contain" hint="Tick every one that could be in it. Customers with that allergy cannot reserve it.">
          <div className="row wrap" style={{ gap: 6 }}>{LC.ALLERGEN_CHOICES.map(a => <Chip key={a} on={f.allergens.includes(a)} onClick={() => tog(a)}>{a}</Chip>)}</div>
        </Field>
        <label className="row" style={{ gap: 10, alignItems: 'flex-start' }}><input type="checkbox" checked={f.allergensDone} onChange={e => { setErr(''); setF({ ...f, allergensDone: e.target.checked }); }} style={{ marginTop: 3 }} data-testid="lc-allergen-ok" /><span className="sm">I have checked the allergen list above. It is complete for everything that may be in the bag.</span></label>
        {err && <Banner kind="warn" icon="alert" role="alert">{err}</Banner>}
        <button type="button" className="btn" onClick={go} data-testid="lc-post">Post bag</button>
      </div>
    </Sheet>
  );
}

export function RestLastCall() {
  useTick(); const s = useStore(), [post, setPost] = useState(false), [code, setCode] = useState(''), [msg, setMsg] = useState(null), [shut, setShut] = useState(null), lc = s.lastcall || LC.empty(), rid = (s.rest && s.rest.id) || 'royal', now = Date.now();
  const mine = lc.bags.filter(b => b.rest === rid), give = async () => { const r = await A.lastcall.handOver(code); if (r.error) return setMsg({ bad: true, t: r.error }); setMsg({ t: 'Handed over. ' + money(r.claim.total - (r.claim.fee || 0)) + ' added to your balance' + (r.claim.fee ? ' (' + money(r.claim.fee) + ' FoodVerse fee).' : '.') }); setCode(''); };
  return (
    <Page title="Last Call" sub="Sell today's leftover food" back>
      <div className="pad col" style={{ gap: 14 }} data-testid="rlastcall">
        <Banner icon="leaf">Cooked more than you sold? Post it as a bag at a lower price. Customers with a matching allergy cannot reserve it. You are paid when the customer shows their code; if they never come, you keep the money.{(s.lastcall && s.lastcall.feePct) ? ' FoodVerse keeps ' + s.lastcall.feePct + '% of each bag sold; you receive the rest.' : ' FoodVerse takes no fee on bags right now.'}</Banner>
        <div className="card col" style={{ padding: 14, gap: 8 }}><b>Hand over a bag</b><div className="xs muted">Ask the customer for their 4-digit code.</div>
          <div className="row" style={{ gap: 8 }}><div className="grow"><TextInput inputMode="numeric" value={code} onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setMsg(null); }} placeholder="1234" aria-label="Pickup code" data-testid="lc-code-in" /></div><button type="button" className="btn" style={{ width: 'auto', padding: '0 18px' }} onClick={give} data-testid="lc-give">Hand over</button></div>
          {msg && <Banner kind={msg.bad ? 'warn' : 'ok'} icon={msg.bad ? 'alert' : 'check'} role="status">{msg.t}</Banner>}
        </div>
        <button type="button" className="btn" onClick={() => setPost(true)} data-testid="lc-new">Post a bag</button>
        <Section title="Your bags today">
          {mine.length === 0 ? <Empty icon="leaf" title="No bags yet" text="Post a bag when you have food left to sell." /> : mine.map(b => {
            const ph = LC.phase(b, now), cl = lc.claims.filter(c => c.bag === b.id);
            return (
              <div key={b.id} className="card col" data-testid={'lc-rbag-' + b.id} style={{ padding: 14, gap: 6 }}>
                <div className="row between"><b>{b.title}</b><Pill kind={ph === 'open' ? 'leaf' : ''}>{LC.PHASE[ph]}</Pill></div>
                <div className="xs muted">{money(b.price)} each (usual {money(b.value)}) · {b.left} of {b.qty} left · collect {win(b)}</div>
                {cl.length > 0 && <div className="col" style={{ gap: 2 }}>{cl.map(c => <div key={c.id} className="row between xs"><span>{c.name} · {c.qty} bag{c.qty > 1 ? 's' : ''}</span><span className="muted">{STATUS[c.status]}</span></div>)}</div>}
                {b.status !== 'closed' && ph !== 'ended' && <button type="button" className="btn ghost" onClick={() => setShut(b)}>Close this bag</button>}
              </div>);
          })}
        </Section>
      </div>
      {post && <PostSheet onClose={() => setPost(false)} />}
      {shut && <Confirm danger title="Close this bag?" text="Nothing more is sold. Anyone holding a reservation is refunded in full." confirm="Close and refund" cancel="Keep selling" onClose={() => setShut(null)} onConfirm={async () => { const r = await A.lastcall.close(shut.id); setShut(null); if (r.error) toast(r.error, 'error'); else toast('Closed'); }} />}
    </Page>
  );
}
export const LASTCALL_CUSTOMER = { lastcall: CustomerLastCall };
export const LASTCALL_REST = { rlastcall: RestLastCall };
