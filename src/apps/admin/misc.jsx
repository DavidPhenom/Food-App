import React, { useState } from 'react';
import { A } from '../../store';
import { Ic, toast, saveFile } from '../../core/ui';
import { naira } from '../../core/format';
import { Badge, Btn, Card, Table, Drawer, Ask, Seg, Kpi, Field, useAdmin } from './ui';
import { offerState, verifyAudit, checkImport } from '../../store';
import { RESTAURANTS } from '../../data/seed';
import * as RC from '../../data/ratecard';
import { CATERERS } from '../../data/catering';
import { dt, age as ago, mask, adminRoleOf } from './data';
import { DatePick } from './extra';
import { scopeAudit } from '../../data/auditscope';
import { srvOn, tokenOf, req } from '../../store/server';

import * as OPR from '../../data/opsrec';
function PromoCodes({ s }) {
  const [e, setE] = useState(null), [del, setDel] = useState(null);
  const blank = { code: '', desc: '', type: 'pct', value: 10, cap: 0, min: 0, on: true, scope: 'food', maxUses: 0, perPerson: 1, unlimited: false, newOnly: false };
  const save = () => { if (!/^[A-Z0-9]{4,14}$/.test(e.code.trim().toUpperCase())) return toast('Code: 4 to 14 letters or numbers', 'error'); if (!e.desc.trim()) return toast('Add a short description', 'error'); if (!(+e.value > 0)) return toast('Enter a value above 0', 'error'); if (e.type === 'pct' && +e.value > 100) return toast('A percentage cannot exceed 100', 'error');
    A.adm.savePromo({ ...e, value: +e.value, cap: +e.cap || 0, min: +e.min || 0, maxUses: Math.max(0, Math.round(+e.maxUses) || 0), perPerson: Math.max(1, Math.round(+e.perPerson) || 1), unlimited: !!e.unlimited, newOnly: !!e.newOnly }); toast('Promo saved'); setE(null); };
  const F = (k, v) => setE({ ...e, [k]: v });
  return (<div className="av-stack"><Card title="Promotions" sub="Customers enter these codes in their cart" right={<Btn kind="pri" icon="plus" onClick={() => setE({ ...blank, isNew: true })}>New code</Btn>} pad={false}>
    <Table rows={s.admin.promos} empty="No promo codes." cols={[{ k: 'code', h: 'Code', r: r => <b className="mono">{r.code}</b> }, { k: 'desc', h: 'What it does', r: r => <>{r.desc}<div className="sub">{{ food: 'Food orders', chef: 'Chef bookings', catering: 'Catering', all: 'Everything' }[r.scope || 'food']}</div></> }, { k: 'v', h: 'Value', r: r => r.type === 'pct' ? r.value + '%' + (r.cap ? ' (max ' + naira(r.cap) + ')' : '') : naira(r.value) }, { k: 'min', h: 'Minimum', right: true, r: r => r.min ? naira(r.min) : 'None' }, { k: 'used', h: 'Used', right: true },
      { k: 'on', h: 'Status', r: r => <button type="button" className={'av-switch' + (r.on ? ' on' : '')} role="switch" aria-checked={r.on} aria-label={`${r.code} active`} onClick={() => A.adm.togglePromo(r.code)}><i /></button> }, { k: 'a', h: '', right: true, r: r => <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}><Btn sm onClick={() => setE({ ...r })}>Edit</Btn><Btn sm kind="danger" onClick={() => setDel(r)}>Delete</Btn></div> }]} /></Card>
    {e && <Drawer title={e.isNew ? 'New promo code' : 'Edit ' + e.code} onClose={() => setE(null)} foot={<Btn kind="pri" onClick={save}>Save code</Btn>}>
      <label className="av-field"><span>Code</span><input className="av-input mono" disabled={!e.isNew} value={e.code} onChange={ev => F('code', ev.target.value.toUpperCase())} placeholder="EAT20" aria-label="Code" /></label>
      <label className="av-field"><span>Description shown to customers</span><input className="av-input" value={e.desc} onChange={ev => F('desc', ev.target.value)} aria-label="Description" /></label>
      <div className="av-field"><span>Type</span><div className="av-tabs"><button type="button" aria-selected={e.type === 'pct'} onClick={() => F('type', 'pct')}>Percentage off</button><button type="button" aria-selected={e.type === 'flat'} onClick={() => F('type', 'flat')}>Amount off</button></div></div>
      <label className="av-field"><span>{e.type === 'pct' ? 'Percent' : 'Naira off'}</span><input className="av-input" inputMode="numeric" value={e.value} onChange={ev => F('value', ev.target.value)} aria-label="Value" /></label>
      {e.type === 'pct' && <label className="av-field"><span>Maximum discount in naira (0 = none)</span><input className="av-input" inputMode="numeric" value={e.cap} onChange={ev => F('cap', ev.target.value)} aria-label="Cap" /></label>}
      <label className="av-field"><span>Where it works</span><select className="av-input" value={e.scope || 'food'} onChange={ev => F('scope', ev.target.value)} aria-label="Scope"><option value="food">Food orders (FoodVerse pays)</option><option value="chef">Chef bookings (comes off FoodVerse's fee)</option><option value="catering">Catering (comes off FoodVerse's fee)</option><option value="all">Everything</option></select></label>
      <label className="av-field"><span>Minimum cart in naira (0 = none)</span><input className="av-input" inputMode="numeric" value={e.min} onChange={ev => F('min', ev.target.value)} aria-label="Minimum cart" /></label>
      <label className="av-field"><span>Most times it can be used in total (0 = no limit)</span><input className="av-input" inputMode="numeric" value={e.maxUses || 0} onChange={ev => F('maxUses', ev.target.value)} aria-label="Total uses" /></label>
      <label className="av-field"><span>Times one person can use it (1 = once only)</span><input className="av-input" inputMode="numeric" disabled={!!e.unlimited} value={e.perPerson || 1} onChange={ev => F('perPerson', ev.target.value)} aria-label="Uses per person" /></label>
      <label className="av-check"><input type="checkbox" checked={!!e.unlimited} onChange={ev => F('unlimited', ev.target.checked)} />No limit per person: the same customer can use it again and again</label>
      <label className="av-check"><input type="checkbox" checked={!!e.newOnly} onChange={ev => F('newOnly', ev.target.checked)} />First order only (customers with no earlier order or booking)</label>
    </Drawer>}
    {del && <Ask title={`Delete ${del.code}?`} text="Carts using this code lose the discount." label="Delete" danger onYes={() => { A.adm.deletePromo(del.code); toast('Deleted'); setDel(null); }} onNo={() => setDel(null)} />}
  </div>);
}


function PlatformRules({ c }) {
  const h = c.operatingHours || {}, w = c.maintWindow || {}, ai = c.aiRecord || { caps: [], note: '' };
  const loc = t => t ? new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '', unloc = x => x ? new Date(x).getTime() : null;
  const [v, setV] = useState({ on: !!h.on, open: h.open || '', close: h.close || '', hmsg: h.msg || '', from: loc(w.from), to: loc(w.to), wmsg: w.msg || '', caps: ai.caps || [], note: ai.note || '', prov: c.payProvider || '', reason: '' });
  const okT = t => !t || OPR.validHM(t), bad = !okT(v.open) || !okT(v.close) || (v.on && (!v.open || !v.close)) || (!!v.from !== !!v.to) || (v.from && v.to && unloc(v.to) <= unloc(v.from));
  const save = () => { const r = A.adm.setCfg({ operatingHours: { on: v.on, open: v.open, close: v.close, msg: v.hmsg.trim() }, maintWindow: v.from ? { from: unloc(v.from), to: unloc(v.to), msg: v.wmsg.trim() } : null, aiRecord: { caps: v.caps, note: v.note.trim() }, payProvider: v.prov.trim() }, v.reason); if (r && r.error) toast(r.error, 'error'); else toast(r && r.pending ? 'Sent to a second admin for approval' : 'Saved'); };
  const F = (k, l, hint, type, ph) => <label className="av-field"><span>{l}</span><input className="av-input" type={type || 'text'} value={v[k]} placeholder={ph} onChange={e => setV({ ...v, [k]: e.target.value })} aria-label={l} /><small>{hint}</small></label>;
  return (<Card title="Operating hours, maintenance window and AI record" sub="Hours use the Lagos clock. Outside them, or inside the window, checkout is refused with your message.">
    <label className="av-field"><span>Limit ordering to set hours</span><div><input type="checkbox" checked={v.on} onChange={e => setV({ ...v, on: e.target.checked })} aria-label="Limit ordering to set hours" /> Hours apply</div></label>
    {F('open', 'Opens (24-hour, e.g. 08:00)', 'If closing is earlier than opening, the hours run past midnight.', 'text', '08:00')}{F('close', 'Closes (24-hour, e.g. 22:00)', '', 'text', '22:00')}{F('hmsg', 'Closed message', 'Optional. Plain words customers will see.')}
    {F('from', 'Maintenance starts', 'Leave both blank for no scheduled window.', 'datetime-local')}{F('to', 'Maintenance ends', '', 'datetime-local')}{F('wmsg', 'Maintenance message', 'Optional.')}
    <fieldset className="av-field"><legend>AI features the platform permits</legend>{OPR.AI_CAPS.map(([k, l]) => <label key={k} style={{ display: 'block' }}><input type="checkbox" checked={v.caps.includes(k)} onChange={e => setV({ ...v, caps: e.target.checked ? [...v.caps, k] : v.caps.filter(x => x !== k) })} /> {l}</label>)}<small>A written record of what AI may be used for. Features outside this list should not be switched on.</small></fieldset>
    {F('note', 'AI limits and human review', 'For example: who reviews AI output, and what AI may never decide.')}
    {F('prov', 'Payment provider name', 'The company that processes card payments, for the records. Leave blank until contracted.')}
    {F('reason', 'Why (kept in the audit log)', 'At least 5 characters.')}
    <div className="row" style={{ gap: 8, marginTop: 8 }}><Btn kind="pri" disabled={bad || v.reason.trim().length < 5} onClick={save}>Save</Btn></div>{bad && <p className="av-hint" style={{ color: 'var(--danger)' }}>Check the times: use 24-hour HH:MM, give both or neither, and the end must be after the start.</p>}</Card>);
}

function OrderRules({ c }) {
  const m = c.maintenance || { on: false, msg: '' };
  const [v, setV] = useState({ minOrder: c.minOrder ?? '', maxOrder: c.maxOrder ?? '', gatewayPct: c.gatewayPct ?? '', on: !!m.on, msg: m.msg || '', reason: '' });
  const num = x => x === '' ? null : Number(x), bad = [v.minOrder, v.maxOrder, v.gatewayPct].some(x => x !== '' && !(Number(x) >= 0)) || (v.minOrder !== '' && v.maxOrder !== '' && Number(v.maxOrder) > 0 && Number(v.minOrder) > Number(v.maxOrder));
  const save = () => { const r = A.adm.setCfg({ minOrder: num(v.minOrder), maxOrder: num(v.maxOrder), gatewayPct: num(v.gatewayPct), maintenance: { on: v.on, msg: v.msg.trim() } }, v.reason); if (r && r.error) toast(r.error, 'error'); else { toast(r && r.pending ? 'Sent to a second admin for approval.' : 'Saved.'); setV({ ...v, reason: '' }); } };
  const F = (k, l, hint, type) => <label className="av-field"><span>{l}</span><input className="av-input" type={type || 'number'} value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value })} aria-label={l} /><small>{hint}</small></label>;
  return (<Card title="Order limits, maintenance and gateway rate" sub="Blank means no limit. Applied to new food orders straight away.">
    {F('minOrder', 'Minimum order (₦, food only)', 'Orders below this are refused at checkout.')}{F('maxOrder', 'Maximum order (₦, food only)', 'Orders above this are refused at checkout.')}
    {F('gatewayPct', 'Payment gateway fee (%)', 'From your payment provider’s contract. Leave blank until you know it: the ledger then shows no gateway cost.')}
    <label className="av-field"><span>Pause ordering for maintenance</span><div><input type="checkbox" checked={v.on} onChange={e => setV({ ...v, on: e.target.checked })} aria-label="Pause ordering" /> Ordering paused</div><small>Customers see the message below when they try to order.</small></label>
    {F('msg', 'Maintenance message', 'Plain words, for example when ordering returns.', 'text')}{F('reason', 'Why (kept in the audit log)', 'At least 5 characters.', 'text')}
    <div className="row" style={{ gap: 8, marginTop: 8 }}><Btn kind="pri" disabled={bad || v.reason.trim().length < 5} onClick={save}>Save</Btn></div>{bad && <p className="av-hint" style={{ color: 'var(--danger)' }}>Check the numbers: the minimum cannot be more than the maximum.</p>}</Card>);
}
export function Settings({ s }) {
  const c = s.admin.cfg, [v, setV] = useState({ commissionPct: 15, reviewAbove: 500000, dualAbove: 100000, pickupCredit: 1800, walletMaxBalance: '', walletMaxTopup: '', walletDailyTopup: '', ...c }), [ask, setAsk] = useState(false);
  const dirty = JSON.stringify(v) !== JSON.stringify(c);
  const bad = !(v.chefFeePct >= 0 && v.chefFeePct <= 30) || !(v.caterFeePct >= 0 && v.caterFeePct <= 30) || !(v.depositPct >= 10 && v.depositPct <= 100) || !(v.deliveryFee >= 0 && v.deliveryFee <= 10000);
  const N = (k, l, hint, unit) => <label className="av-field"><span>{l}</span><div className="av-unit"><input className="av-input" inputMode="numeric" value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0) })} aria-label={l} /><i>{unit}</i></div><small>{hint}</small></label>;
  const eg = Math.round(30000 * (v.chefFeePct || 0) / 100);
  return (<div className="av-stack">
    <Card title="How fees and settings work" sub="Read this before changing anything">
      <details className="av-explain" open><summary>What each setting does, in plain words</summary>
        <ul className="av-plain" style={{ marginTop: 8 }}>
          <li><span><b>Chef booking fee (%)</b></span><span className="sub" style={{ textAlign: 'right' }}>FoodVerse's charge on top of what the chef charges. The customer sees it as its own line in the contract. The chef's fee is not reduced.</span></li>
          <li><span><b>Catering fee (%)</b></span><span className="sub" style={{ textAlign: 'right' }}>The same idea for events, calculated on food, add-ons and delivery.</span></li>
          <li><span><b>Catering deposit (%)</b></span><span className="sub" style={{ textAlign: 'right' }}>Paid to the caterer when they confirm, so they can buy ingredients. The balance stays in escrow until after the event.</span></li>
          <li><span><b>Delivery fee (₦)</b></span><span className="sub" style={{ textAlign: 'right' }}>A flat charge per food order. Most of it goes to the courier.</span></li>
          <li><span><b>Restaurant commission (%)</b></span><span className="sub" style={{ textAlign: 'right' }}>What FoodVerse keeps from food sales once an order is delivered. It is not taken from cancelled or refunded orders.</span></li>
          <li><span><b>Two-person approval above (₦)</b></span><span className="sub" style={{ textAlign: 'right' }}>Refunds and dispute splits at or above this amount need a second admin to agree, so no single person can move large sums. 0 turns it off, which is not recommended.</span></li>
          <li><span><b>High-value review threshold (₦)</b></span><span className="sub" style={{ textAlign: 'right' }}>Contracts at or above this amount appear in Approvals so a person checks them before work starts.</span></li></ul>
        <p><b>What changing a number does.</b> It applies to new quotes straight away. Contracts already signed keep the price they were signed at. Every change needs a reason, is saved in the audit log with your email, and a fee change needs a second admin to approve. Raise fees slowly: customers and providers see them.</p>
        <p><b>Tax.</b> The tax card shows how VAT on FoodVerse's own fee is worked out. It is a reporting aid, not tax advice, so confirm rates with your accountant.</p></details></Card>
    <div className="av-grid2">
    <Card title="Fees and deposits" sub="Applies to new quotes. Contracts already signed keep their price.">
      {N('chefFeePct', 'Chef booking fee', 'Added on top of the chef fee. Shown to the customer in the contract.', '%')}
      {N('caterFeePct', 'Catering fee', 'Added on food, add-ons and delivery for events.', '%')}
      {N('depositPct', 'Catering deposit', 'Charged when the caterer confirms. The rest is released after the event.', '%')}
      {N('deliveryFee', 'Delivery fee for food orders', 'Flat fee charged per order.', '₦')}
      {N('pickupCredit', 'Wallet credit for self-pickup', 'Paid into the customer wallet when they collect an order themselves: the courier share nobody is paid.', '₦')}
      {N('walletMaxBalance', 'Wallet: most a wallet may hold', 'Blank means no limit. Set it to what your stored-value licence allows.', '₦')}
      {N('walletMaxTopup', 'Wallet: most in one top-up', 'Blank means no limit.', '₦')}
      {N('walletDailyTopup', 'Wallet: most added in 24 hours', 'Blank means no limit.', '₦')}
      {N('commissionPct', 'Restaurant commission', 'Kept from food sales when an order is delivered.', '%')}
      {N('dualAbove', 'Two-person approval above', 'Refunds and splits at or above this need a second admin. 0 turns it off.', '₦')}
      {N('reviewAbove', 'High-value review threshold', 'Contracts at or above this amount appear in Approvals.', '₦')}
      <div className="row" style={{ gap: 8, marginTop: 8 }}><Btn kind="pri" disabled={!dirty || bad} onClick={() => setAsk(true)}>Save changes</Btn><Btn disabled={!dirty} onClick={() => setV({ ...c })}>Discard</Btn></div>
      {bad && <p className="av-hint" style={{ color: 'var(--danger)' }}>Fees 0 to 30%, deposit 10 to 100%, delivery fee up to ₦10,000.</p>}
    </Card>
    <TaxCard c={c} />
    <OrderRules c={c} /><PlatformRules c={c} />
    <CfgHistory s={s} />
    <RateCardCard />
    <CourierPayCard />
    <ServicesCard />
    <Card title="What customers will see" sub="Live preview of your numbers">
      <ul className="av-plain"><li><span>Chef fee ₦30,000</span><b>+ {naira(eg)} FoodVerse fee</b></li><li><span>Event of ₦500,000</span><b>{naira(Math.round(500000 * (v.caterFeePct || 0) / 100))} fee · {naira(Math.round(500000 * (1 + (v.caterFeePct || 0) / 100) * (v.depositPct || 0) / 100))} deposit</b></li><li><span>Food order</span><b>{naira(v.deliveryFee || 0)} delivery</b></li></ul>
      <p className="av-hint">Changes are written to the audit log with your email.</p>
    </Card></div>
    {ask && <Ask title="Save these settings?" text="New quotes use them immediately. Existing contracts are unchanged. The reason is kept with the change." field="Why are you changing this?" required label="Save" onYes={why => { const r = A.adm.setCfg({ chefFeePct: +v.chefFeePct, caterFeePct: +v.caterFeePct, depositPct: +v.depositPct, deliveryFee: +v.deliveryFee, commissionPct: +v.commissionPct, reviewAbove: +v.reviewAbove, dualAbove: +v.dualAbove, pickupCredit: +v.pickupCredit, walletMaxBalance: +v.walletMaxBalance || 0, walletMaxTopup: +v.walletMaxTopup || 0, walletDailyTopup: +v.walletDailyTopup || 0 }, why); toast(r && r.error ? r.error : r && r.pending ? 'Sent for a second admin to approve' : 'Settings saved', r && r.error ? 'error' : undefined); setAsk(false); }} onNo={() => setAsk(false)} />}
  </div>);
}

export function Broadcast({ s }) {
  const [role, setRole] = useState('all'), [title, setTitle] = useState(''), [body, setBody] = useState(''), [kind, setKind] = useState('notice');
  const sent = s.admin.audit.filter(a => a.action === 'Broadcast sent');
  const send = () => { if (title.trim().length < 3 || body.trim().length < 5) return toast('Add a title and a message', 'error'); A.adm.broadcast(role, title.trim(), body.trim(), kind === 'reply'); toast(kind === 'reply' ? 'Sent. People can reply.' : 'Sent. No reply button.'); setTitle(''); setBody(''); };
  return (<div className="av-grid2"><Card title="Send a notice" sub="Appears in the notifications of the people you choose">
    <div className="av-field"><span>To</span><div className="av-tabs">{[['all', 'Everyone'], ['customer', 'Customers'], ['restaurant', 'Restaurants'], ['courier', 'Couriers'], ['chef', 'Chefs']].map(([k, l]) => <button key={k} type="button" aria-selected={role === k} onClick={() => setRole(k)}>{l}</button>)}</div></div>
    <div className="av-field"><span>Type</span><div className="av-tabs">{[['notice', 'Notice only (no reply)'], ['reply', 'Message (they can reply)']].map(([k, l]) => <button key={k} type="button" aria-selected={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div><small>{kind === 'notice' ? 'Best for announcements. People just read it.' : 'People get a Reply button. Replies arrive in Messages.'}</small></div>
    <label className="av-field"><span>Title</span><input className="av-input" value={title} maxLength={60} onChange={e => setTitle(e.target.value)} aria-label="Title" /></label>
    <label className="av-field"><span>Message</span><textarea className="av-input" rows={4} maxLength={240} value={body} onChange={e => setBody(e.target.value)} aria-label="Message" /><small>{body.length}/240</small></label>
    <Btn kind="pri" icon="send" onClick={send}>Send notice</Btn></Card>
    <Card title="Recently sent" sub="What people received, word for word. They can reply from the notice, and replies arrive in Messages." pad={false}>{!sent.length && <div className="av-empty">Nothing sent yet.</div>}<ul className="av-list">{sent.slice(0, 8).map(a => <li key={a.id}><div className="row-static" style={{ alignItems: 'flex-start' }}><span className="grow"><b>{a.detail.split(': ')[0]}</b><span style={{ display: 'block', whiteSpace: 'pre-wrap', margin: '2px 0' }}>{a.detail.includes(': ') ? a.detail.slice(a.detail.indexOf(': ') + 2) : '(sent before message text was kept)'}</span><em>To {a.target} · sent by {a.who}</em></span><time>{ago(a.ts)}</time></div></li>)}</ul></Card></div>);
}

export function Audit({ s }) {
  const [q, setQ] = useState(''), [chk, setChk] = useState(null);
  const sc = scopeAudit(s.admin.audit, adminRoleOf(s), s.session.email);
  const rows = sc.rows.filter(a => !q || (a.action + a.target + a.detail + a.who).toLowerCase().includes(q.toLowerCase()));
  const csv = () => { const esc = x => '"' + String(x ?? '').replace(/"/g, '""') + '"'; saveFile('foodverse-audit-log.csv', 'time,who,action,target,detail,hash\n' + sc.rows.map(a => [new Date(a.ts).toISOString(), a.who, a.action, a.target, a.detail + (a.chg ? ' [' + a.chg.map(c => c.k + ': ' + c.from + ' -> ' + c.to).join('; ') + ']' : ''), a.hash || ''].map(esc).join(',')).join('\n'), 'Audit log saved'); };
  return (<div className="av-stack"><div className="av-toolbar"><label className="av-search"><Ic n="search" s={16} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search the log" aria-label="Search audit log" /></label><Btn icon="shield" onClick={() => setChk(verifyAudit(s.admin.audit))}>Verify the log</Btn><Btn icon="download" onClick={csv}>Export CSV</Btn></div>
    {!sc.all && <div className="av-note" role="note" data-testid="audit-scope"><b>Showing what concerns your role.</b> You see entries about your own sections and everything you did yourself. {sc.hidden} other {sc.hidden === 1 ? 'entry belongs' : 'entries belong'} to other roles and stay with them. The full record is kept intact for the people who oversee it.</div>}
    {chk && <div className={'av-note' + (chk.ok ? '' : ' amber')} role="status">{chk.ok ? <><b>The log is intact.</b> {chk.checked} entries checked: each links to the one before it and none has been changed.{chk.legacy ? ` ${chk.legacy} older ${chk.legacy === 1 ? "entry pre-dates" : "entries pre-date"} the checks and could not be verified.` : ''}</> : <><b>The log does not verify.</b> {chk.why} First problem at {chk.at.id} ({dt(chk.at.ts)}: {chk.at.action}). Treat everything after it as untrusted and investigate.</>}</div>}
    <div className="av-note"><b>What is the Seal?</b> Every entry gets a short fingerprint (a hash) worked out from its own content plus the seal of the entry before it, so the entries form a chain. If anyone edited or deleted an old entry, its seal and every later one would stop matching. Press <b>Verify the log</b> to re-check the whole chain. The 8 characters shown are the start of the full seal. <i>none</i> means the entry was written before sealing existed.</div>
    <Card pad={false}><Table rows={rows} empty="Nothing logged." cols={[{ k: 'ts', h: 'When', w: 130, r: r => dt(r.ts) }, { k: 'who', h: 'Who' }, { k: 'action', h: 'Action', r: r => <b>{r.action}</b> }, { k: 'target', h: 'Target' }, { k: 'detail', h: 'Detail', r: r => <>{r.detail}{r.chg && r.chg.length > 0 && <ul className="av-plain" style={{ marginTop: 4 }}>{r.chg.map((c, i) => <li key={i} className="xs"><b>{c.k}</b>: <s>{c.from || 'empty'}</s> → {c.to || 'empty'}</li>)}</ul>}</> }, { k: 'h', h: 'Seal (tamper check)', w: 110, r: r => <span className="mono sub" title={r.hash || 'Written before sealing was added'}>{r.hash ? r.hash.slice(0, 8) : 'none'}</span> }]} /></Card></div>);
}

export function Data({ s }) {
  const { can } = useAdmin(), [chk, setChk] = useState(null), [ask, setAsk] = useState(false), [typed, setTyped] = useState(''), [pii, setPii] = useState(false), [why, setWhy] = useState('');
  const ex = s.admin.exports || [], bk = A.adm.backupInfo();
  const doExport = () => {
    if (pii && why.trim().length < 8) return toast('Say why you need personal details', 'error');
    const mk = x => (pii ? x : mask(x));
    const body = { ...s, accounts: s.accounts.map(a => ({ email: mk(a.email), role: a.role, name: pii ? a.name : (a.name || '').split(' ')[0] + ' ***' })), user: pii ? s.user : { ...s.user, email: mk(s.user.email), phone: '***', addresses: [] } };
    saveFile('foodverse-data' + (pii ? '' : '-masked') + '.json', JSON.stringify(body, null, 2), 'Data saved');
    A.adm.logExport('Full data' + (pii ? ' · ' + why.trim() : ''), !pii, s.orders.length + s.accounts.length);
  };
  return (<div className="av-grid2"><Card title="Export" sub="A copy of this prototype's data as JSON. Personal details are masked unless you ask for them.">
      {can('*') && <label className="row" style={{ gap: 8, margin: '4px 0 10px' }}><input type="checkbox" checked={pii} onChange={e => setPii(e.target.checked)} aria-label="Include personal details" />Include personal details (emails, phone, addresses)</label>}
      {pii && <label className="av-field"><span>Why do you need them?</span><input className="av-input" value={why} onChange={e => setWhy(e.target.value)} aria-label="Export reason" /></label>}
      <Btn icon="download" onClick={doExport}>{pii ? 'Download with personal details' : 'Download masked data'}</Btn><p className="av-hint">Passwords are never included. Every export is written to the audit log and listed below.</p>
      {ex.length > 0 && <ul className="av-list tight">{ex.slice(0, 5).map(e => <li key={e.id}><div className="row-static"><span className="grow"><b>{e.masked ? 'Masked export' : 'With personal details'}</b><em>{e.by} · {e.scope}</em></span><time>{ago(e.ts)}</time></div></li>)}</ul>}</Card>
    <Card title="Check a data file first" sub="Pick a file saved from the Export button. This only reads it and lists problems. Nothing is changed or loaded.">
      <input type="file" accept="application/json,.json" aria-label="Data file to check" onChange={e => { const f = e.target.files && e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => setChk({ name: f.name, ...checkImport(String(r.result || '')) }); r.readAsText(f); }} />
      {chk && <div className={'av-note ' + (chk.ok ? 'ok' : 'bad')} style={{ marginTop: 10 }} role="status"><b>{chk.name}: {chk.ok ? 'no problems found' : chk.problems.length + ' problem(s)'}</b>{chk.problems.length > 0 && <ul>{chk.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}{chk.facts.length > 0 && <div className="sub">{chk.facts.join(' · ')}</div>}<div className="sub">Nothing was changed.</div></div>}
    </Card>
    <Card title="Reset the demo" sub="Restores the sample data and settings">
      {can('*') ? <><Btn kind="danger" icon="refresh" onClick={() => { setTyped(''); setAsk(true); }}>Reset everything</Btn><p className="av-hint">Clears orders, contracts, promos and notes. The audit log is kept. A backup is saved first so you can restore it.</p></> : <p className="av-hint">Only the super admin can reset data.</p>}
      {bk && can('*') && <div className="row" style={{ gap: 8, marginTop: 10 }}><span className="sub">Backup from {ago(bk.ts)} ago by {bk.by}</span><Btn sm onClick={() => { const r = A.adm.restoreBackup(); if (r && r.error) toast(r.error, 'error'); else toast('Backup restored. Sign in again.'); }}>Restore it</Btn></div>}</Card>
    {ask && <Ask title="Reset all data?" text="Type RESET to confirm. A backup is saved first and the audit log is kept." label="Reset" danger field="Type RESET" required onYes={v => { const r = A.adm.resetDemo(v); if (r && r.error) toast(r.error, 'error'); else setAsk(false); }} onNo={() => setAsk(false)} />}</div>);
}


const ST = { live: ['ok', 'Live'], scheduled: ['blue', 'Scheduled'], paused: ['gold', 'Paused'], ended: ['slate', 'Ended'] };
const isoD = ts => (ts ? new Date(ts).toISOString().slice(0, 10) : '');
const endOf = v => (v ? new Date(v + 'T23:59:59').getTime() : null), startOf = v => (v ? new Date(v + 'T00:00:00').getTime() : null);
const SCOPE = { food: 'Food orders', chef: 'Chef bookings', catering: 'Catering' };
const ownerName = (s, o) => o.by === 'admin' ? 'FoodVerse' : o.by === 'rest:royal' ? 'Royal Taste' : o.by === 'cat:royal' ? 'Royal Taste Catering' : (s.chefs.find(c => 'chef:' + c.id === o.by) || {}).name || o.by;

function Campaigns({ s }) {
  const [e, setE] = useState(null), [del, setDel] = useState(null), [f, setF] = useState('all');
  const list = (s.offers || []).filter(o => f === 'all' || (f === 'admin' ? o.by === 'admin' : o.by !== 'admin'));
  const live = (s.offers || []).filter(o => offerState(o) === 'live');
  const blank = { name: '', scope: 'food', by: 'admin', target: '', pct: '10', cap: '', min: '', newOnly: false, startsAt: null, endsAt: null, on: true };
  const targets = sc => sc === 'food' ? RESTAURANTS.map(r => [r.id, r.name]) : sc === 'chef' ? s.chefs.filter(c => !c.hidden).map(c => [c.id, c.name]) : CATERERS.map(c => [c.id, c.name]);
  const save = () => { const r = A.offer.save({ ...e, target: e.target || null }); if (r.error) return toast(r.error, 'error'); toast(e.id ? 'Campaign updated' : 'Campaign is live'); setE(null); };
  const F = (k, v) => setE({ ...e, [k]: v });
  return (<div className="av-stack">
    <div className="av-kpis"><Kpi icon="tag" label="Live offers" value={live.length} tone="green" sub={`${live.filter(o => o.by === 'admin').length} by FoodVerse · ${live.filter(o => o.by !== 'admin').length} by providers`} /><Kpi icon="gift" label="Discounts given" value={naira((s.offers || []).reduce((t, o) => t + (o.given || 0), 0))} tone="amber" sub="Across all offers" /><Kpi icon="receipt" label="Times used" value={(s.offers || []).reduce((t, o) => t + (o.used || 0), 0)} tone="blue" /></div>
    <div className="av-toolbar"><Seg value={f} onChange={setF} items={[['all', 'All'], ['admin', 'FoodVerse campaigns'], ['prov', 'Provider offers']]} /><Btn kind="pri" icon="plus" onClick={() => setE({ ...blank })}>New campaign</Btn></div>
    <Card pad={false} title="Campaigns and provider offers" sub="Applied automatically to every order or booking that meets the criteria. Pausing or removing one stops it applying straight away; signed contracts keep their price.">
      <Table rows={list} empty="No offers yet." cols={[
        { k: 'n', h: 'Offer', r: o => <><b>{o.name}</b><div className="sub">{ownerName(s, o)} · {SCOPE[o.scope]}{o.target ? ' · ' + ((targets(o.scope).find(x => x[0] === o.target) || [])[1] || o.target) : ' · everyone'}</div></> },
        { k: 'd', h: 'Discount', r: o => <><b>{o.pct}%</b><div className="sub">{o.by === 'admin' && o.scope !== 'food' ? 'of FoodVerse fee' : o.scope === 'catering' ? 'of food and add-ons' : o.scope === 'chef' ? 'of chef fee' : 'of food'}{o.cap ? ' · max ' + naira(o.cap) : ''}</div></> },
        { k: 'c', h: 'Criteria', r: o => <span className="sub">{[o.min ? 'min ' + naira(o.min) : '', o.newOnly ? 'new customers' : '', o.endsAt ? 'until ' + new Date(o.endsAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'no end'].filter(Boolean).join(' · ')}</span> },
        { k: 'f', h: 'Funded by', r: o => <Badge kind={o.by === 'admin' ? 'indigo' : 'teal'}>{o.by === 'admin' ? 'FoodVerse' : 'Provider'}</Badge> },
        { k: 'u', h: 'Used', right: true, r: o => <>{o.used || 0}<div className="sub">{naira(o.given || 0)}</div></> },
        { k: 's', h: 'Status', r: o => { const st = offerState(o); return <Badge kind={ST[st][0]} dot>{ST[st][1]}</Badge>; } },
        { k: 'a', h: '', right: true, r: o => <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}><button type="button" role="switch" aria-checked={o.on} aria-label={`${o.name} active`} className={'av-switch' + (o.on ? ' on' : '')} onClick={() => A.offer.toggle(o.id)}><i /></button>{o.by === 'admin' && <Btn sm onClick={() => setE({ ...o, pct: String(o.pct), cap: o.cap ? String(o.cap) : '', min: o.min ? String(o.min) : '', target: o.target || '' })}>Edit</Btn>}<Btn sm kind="danger" onClick={() => setDel(o)}>Remove</Btn></div> }]} />
    </Card>
    {e && <Drawer title={e.id ? 'Edit campaign' : 'New campaign'} sub="Applies automatically, no code needed" onClose={() => setE(null)} foot={<Btn kind="pri" onClick={save}>{e.id ? 'Save changes' : 'Start campaign'}</Btn>}>
      <Field label="Name customers see"><input className="av-input" value={e.name} maxLength={40} onChange={x => F('name', x.target.value)} aria-label="Campaign name" /></Field>
      <div className="av-field"><span>Applies to</span><div className="av-tabs">{Object.entries(SCOPE).map(([k, l]) => <button key={k} type="button" aria-selected={e.scope === k} disabled={!!e.id} onClick={() => setE({ ...e, scope: k, target: '' })}>{l}</button>)}</div></div>
      <Field label={e.scope === 'food' ? 'Restaurant' : e.scope === 'chef' ? 'Chef' : 'Caterer'} hint="Leave on Everyone to cover all of them."><select className="av-input" value={e.target} onChange={x => F('target', x.target.value)} aria-label="Target"><option value="">Everyone</option>{targets(e.scope).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></Field>
      <Field label={e.scope === 'food' ? 'Discount on food (%)' : 'Share of the FoodVerse fee waived (%)'} hint={e.scope === 'food' ? 'FoodVerse pays for this. Restaurants are paid as if there were no discount.' : 'FoodVerse waives part of its own fee. The provider still earns the full price.'}><input className="av-input" inputMode="numeric" value={e.pct} onChange={x => F('pct', x.target.value.replace(/\D/g, '').slice(0, 3))} aria-label="Discount percent" /></Field>
      <Field label="Minimum spend in naira (0 = none)"><input className="av-input" inputMode="numeric" value={e.min} onChange={x => F('min', x.target.value.replace(/\D/g, ''))} aria-label="Minimum spend" /></Field>
      {e.scope === 'food' && <Field label="Maximum discount in naira (0 = none)"><input className="av-input" inputMode="numeric" value={e.cap} onChange={x => F('cap', x.target.value.replace(/\D/g, ''))} aria-label="Maximum discount" /></Field>}
      <div className="row" style={{ justifyContent: 'space-between', margin: '4px 0 14px' }}><span>New customers only</span><button type="button" role="switch" aria-checked={e.newOnly} aria-label="New customers only" className={'av-switch' + (e.newOnly ? ' on' : '')} onClick={() => F('newOnly', !e.newOnly)}><i /></button></div>
      <div className="av-grid2" style={{ gap: 12 }}><Field label="Starts (optional)" hint="Leave empty to start straight away"><DatePick label="Start date" value={isoD(e.startsAt)} onChange={v => F('startsAt', startOf(v))} /></Field><Field label="Ends (optional)" hint="Leave empty to run until you stop it"><DatePick label="End date" value={isoD(e.endsAt)} min={isoD(e.startsAt) || undefined} onChange={v => F('endsAt', endOf(v))} /></Field></div>
    </Drawer>}
    {del && <Ask title={`Remove "${del.name}"?`} text={`${ownerName(s, del)}'s offer stops applying to new orders and bookings immediately. Existing contracts keep their price.`} label="Remove" danger onYes={() => { A.offer.remove(del.id); toast('Removed'); setDel(null); }} onNo={() => setDel(null)} />}
  </div>);
}

export function Promos({ s }) {
  const [tab, setTab] = useState('campaigns');
  return (<div className="av-stack"><div className="av-toolbar"><Seg value={tab} onChange={setTab} items={[['campaigns', 'Campaigns and offers', (s.offers || []).filter(o => offerState(o) === 'live').length], ['codes', 'Promo codes']]} /></div>{tab === 'campaigns' ? <Campaigns s={s} /> : <PromoCodes s={s} />}</div>);
}

function TaxCard({ c }) {
  const [t, setT] = useState({ vatPct: String(c.vatPct ?? 7.5), USD: String((c.rates || {}).USD || ''), GBP: String((c.rates || {}).GBP || ''), EUR: String((c.rates || {}).EUR || '') });
  const num = x => +String(x).replace(/[^0-9.]/g, '') || 0, bad = num(t.vatPct) > 30 || ['USD', 'GBP', 'EUR'].some(k => num(t[k]) <= 0);
  const save = () => { const r = A.adm.setCfg({ vatPct: num(t.vatPct), rates: { USD: num(t.USD), GBP: num(t.GBP), EUR: num(t.EUR) } }, 'Tax and currency update'); toast(r && r.error ? r.error : r && r.pending ? 'Sent for a second admin to approve' : 'Saved', r && r.error ? 'error' : undefined); };
  const F = (k, l, hint) => <label className="av-field"><span>{l}</span><input className="av-input" inputMode="decimal" value={t[k]} onChange={e => setT({ ...t, [k]: e.target.value })} aria-label={l} />{hint && <small>{hint}</small>}</label>;
  return (<Card title="Tax and currency" sub="VAT is shown as included in the FoodVerse fee. Rates are for display only; customers always pay in naira.">
    {F('vatPct', 'VAT rate on FoodVerse fees (%)', 'Confirm the rate with your accountant. This only changes what receipts show.')}
    {F('USD', 'Naira per US dollar')}{F('GBP', 'Naira per pound')}{F('EUR', 'Naira per euro')}
    <div className="row" style={{ marginTop: 8 }}><Btn kind="pri" disabled={bad} onClick={save}>Save tax and rates</Btn></div></Card>);
}

function CfgHistory({ s }) {
  const h = s.admin.cfgHistory || [];
  return (<Card title="Change history" sub="Every setting change with what it was before, who made it and why" pad={false}>
    {!h.length && <div className="av-empty">No changes yet.</div>}
    <ul className="av-list tight">{h.slice(0, 8).map(x => <li key={x.id}><div className="row-static"><span className="grow"><b>{Object.keys(x.after).map(k => `${k}: ${JSON.stringify(x.before[k])} → ${JSON.stringify(x.after[k])}`).join(' · ')}</b><em>{x.by} · {x.reason || 'no reason given'}</em></span><time>{ago(x.ts)}</time></div></li>)}</ul></Card>);
}

/* Asks the live server whether road routing and the call relay are set up and reachable. It cannot test a real call on a phone. */
function ServicesCard() {
  const [r, setR] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), live = srvOn() && !!tokenOf('admin');
  const run = async () => { setBusy(true); setErr(''); try { setR(await req('GET', '/admin/services-check', null, 'admin')); } catch (e) { setErr(e.message); } setBusy(false); };
  return (<Card title="Outside services" sub="Database, payments, push, routing and calls"><div className="col" style={{ gap: 8 }} data-testid="services-card">
    {!live ? <div className="av-hint">Turn on the live server to check these. Setup steps are in DEPLOY-SERVICES.md.</div> : <>
      <Btn sm onClick={run} disabled={busy}>{busy ? 'Checking…' : 'Check now'}</Btn>{err && <div className="av-note amber">{err}</div>}
      {r && <ul className="av-plain"><li><span>Road routing</span><b>{r.routing.answering ? 'Working' : r.routing.configured ? 'Set, not answering' : 'Not set (estimates)'}</b></li><li><span>Call relay (TURN)</span><b>{r.calls.turn ? (r.calls.reachable.every(x => x.ok) ? 'Port answers' : 'Port not answering') : 'Not set'}</b></li></ul>}
      {r && <div className="av-hint">{r.routing.note} {r.calls.note}</div>}
      {r && r.database && <ul className="av-plain" data-testid="services-live"><li><span>Database</span><b>{r.database.durable ? 'Postgres' : 'Local file'}{r.database.pingMs != null ? ' · ' + r.database.pingMs + ' ms' : ''}</b></li><li><span>Database keep-warm</span><b>{r.database.keepAlive && r.database.keepAlive.on ? (r.database.keepAlive.beatsToday + ' pings today · ' + r.database.keepAlive.warmMinToday + ' warm min') : 'Off'}</b></li><li><span>Payments</span><b>{r.payments.provider}{r.payments.mode ? ' · ' + r.payments.mode : ''}{r.payments.ok === false ? ' · refused' : ''}</b></li><li><span>Phone push keys</span><b>{r.push.configured ? 'Present' : 'Missing'}</b></li><li><span>App address</span><b>{r.app.corsOrigin || 'Not set'}</b></li></ul>}
      {r && r.database && <div className="av-hint">{r.database.note} {r.database.keepAlive && r.database.keepAlive.on ? 'Keep-warm pings run only while people use the app, up to ' + r.database.keepAlive.maxMinPerDay + ' minutes a day, using their own tiny self-cleaning table. ' : ''}{r.payments.note} {r.push.note} {r.app.note}</div>}</>}
  </div></Card>);
}


/* The courier rate card: what a rider is paid for a delivery and what a customer is charged on an online chef job. Each save is a new numbered version that applies to new jobs only. */
function RateCardCard() {
  const { s } = useAdmin(), cur = A.rateCard.now(), hist = A.rateCard.history(), [c, setC] = useState(() => JSON.parse(JSON.stringify(cur))), [note, setNote] = useState(''), [err, setErr] = useState(''), [km, setKm] = useState(5), [tryTime, setTryTime] = useState('13:00'), [tryArea, setTryArea] = useState(''), [tryPort, setTryPort] = useState(2), [tryPick, setTryPick] = useState(0);
  const cnd = (k, f, v) => setC({ ...c, cond: { ...c.cond, [k]: { ...c.cond[k], [f]: typeof v === 'boolean' || f === 'from' || f === 'to' ? v : v === '' ? '' : Number(v) } } }), zone = (i, f, v) => setC({ ...c, cond: { ...c.cond, zones: c.cond.zones.map((z, j) => j !== i ? z : { ...z, [f]: f === 'name' ? v : f === 'match' ? v.split(',').map(x => x.trim()).filter(Boolean) : v === '' ? '' : Number(v) }) } });
  const set2 = (grp, k, v) => setC({ ...c, [grp]: { ...c[grp], [k]: v === '' ? '' : Number(v) } }), top = (k, v) => setC({ ...c, [k]: v === '' ? '' : Number(v) });
  const draft = { ...c, note }, bad = RC.checkCard(draft), tctx = { time: tryTime, area: tryArea, portions: Number(tryPort) }, q = bad.length ? null : RC.quote(draft, Number(km), tctx, Number(tryPick) > 0 ? Number(tryPick) : null), ch = bad.length ? null : RC.customerCharge(draft, Number(km), tctx), sp = q && ch ? RC.settleSplit(draft, ch.amt, q.total) : null;
  const save = () => { const r = A.rateCard.save({ pay: c.pay, customer: c.customer, roadFactor: c.roadFactor, estKm: c.estKm, subsidyCap: c.subsidyCap, pickupPerKm: c.pickupPerKm, pickupFreeKm: c.pickupFreeKm, cond: c.cond, vehicles: c.vehicles, incentives: c.incentives, note }); const done = r => { if (r && r.error) { setErr(r.error); return; } setErr(''); setNote(''); toast(r.pending ? 'Sent to another admin for approval. Nothing changes until they approve it.' : 'Rate card saved as version ' + r.v); }; if (r && typeof r.then === 'function') r.then(done); else done(r); };
  const F = (label, val, on, aria, step) => <Field label={label}><input className="av-input" type="number" step={step || 1} value={val} onChange={e => on(e.target.value)} aria-label={aria} /></Field>;
  return (<Card title="Courier rate card" sub={`Version ${cur.v} is in force. A saved change applies to new jobs only; jobs already quoted keep their version.`}><div className="col" style={{ gap: 10 }} data-testid="rate-card">
    <b className="sm">What a rider is paid (before bonuses)</b>
    <div className="av-formgrid">{F('Base pay (₦)', c.pay.base, v => set2('pay', 'base', v), 'Base pay')}{F('Pay per km (₦)', c.pay.perKm, v => set2('pay', 'perKm', v), 'Pay per km')}{F('Minimum for any job (₦)', c.pay.minPay, v => set2('pay', 'minPay', v), 'Minimum pay')}{F('Most one job pays (₦)', c.pay.maxPay, v => set2('pay', 'maxPay', v), 'Maximum pay')}{F('Distance counted up to (km)', c.pay.kmCap, v => set2('pay', 'kmCap', v), 'Distance cap')}</div>
    <b className="sm">What the customer is charged for delivery (online chef jobs)</b>
    <div className="av-formgrid">{F('Base charge (₦)', c.customer.base, v => set2('customer', 'base', v), 'Customer base')}{F('Charge per km (₦)', c.customer.perKm, v => set2('customer', 'perKm', v), 'Customer per km')}{F('Minimum charge (₦)', c.customer.min, v => set2('customer', 'min', v), 'Customer minimum')}{F('Maximum charge (₦)', c.customer.max, v => set2('customer', 'max', v), 'Customer maximum')}</div>
    <b className="sm">Distance and limits</b>
    <div className="av-formgrid">{F('Road factor (× straight line)', c.roadFactor, v => top('roadFactor', v), 'Road factor', 0.05)}{F('Distance used when a location is missing (km)', c.estKm, v => top('estKm', v), 'Estimate distance', 0.5)}{F('Most FoodVerse tops up a job (₦)', c.subsidyCap, v => top('subsidyCap', v), 'Top-up cap')}</div>
    <b className="sm">Rider to kitchen (the empty trip before pickup)</b>
    <div className="av-formgrid">{F('Pay per km after the free distance (₦)', c.pickupPerKm, v => top('pickupPerKm', v), 'Pickup per km')}{F('Free distance to the kitchen (km)', c.pickupFreeKm, v => top('pickupFreeKm', v), 'Pickup free km', 0.5)}</div>
    <b className="sm">Vehicle (percent of the distance pay, added when the rider takes the job; FoodVerse funds it, the customer is not charged)</b>
    <div className="av-formgrid" data-testid="vehicles">{['Bicycle', 'Motorbike', 'Tricycle', 'Car'].map(v => <React.Fragment key={v}>{F(v + ' (%)', c.vehicles[v], x => setC({ ...c, vehicles: { ...c.vehicles, [v]: x === '' ? '' : Number(x) } }), v + ' adjustment')}</React.Fragment>)}</div>
    <b className="sm">Weekly target bonus (paid by FoodVerse once per tier per window)</b>
    <div className="col" style={{ gap: 8 }} data-testid="incentives">
      <div className="av-formgrid"><label className="av-check"><input type="checkbox" checked={!!c.incentives.weekly.on} onChange={e => setC({ ...c, incentives: { weekly: { ...c.incentives.weekly, on: e.target.checked } } })} aria-label="Weekly target on" />Weekly target on</label>{F('Window (days)', c.incentives.weekly.days, x => setC({ ...c, incentives: { weekly: { ...c.incentives.weekly, days: x === '' ? '' : Number(x) } } }), 'Window days')}</div>
      {c.incentives.weekly.tiers.map((t, i) => <div key={i} className="av-formgrid">{F('Tier ' + (i + 1) + ' deliveries', t.deliveries, x => setC({ ...c, incentives: { weekly: { ...c.incentives.weekly, tiers: c.incentives.weekly.tiers.map((y, j) => j === i ? { ...y, deliveries: x === '' ? '' : Number(x) } : y) } } }), 'Tier ' + (i + 1) + ' deliveries')}{F('Bonus (₦)', t.bonus, x => setC({ ...c, incentives: { weekly: { ...c.incentives.weekly, tiers: c.incentives.weekly.tiers.map((y, j) => j === i ? { ...y, bonus: x === '' ? '' : Number(x) } : y) } } }), 'Tier ' + (i + 1) + ' bonus')}<Btn sm onClick={() => setC({ ...c, incentives: { weekly: { ...c.incentives.weekly, tiers: c.incentives.weekly.tiers.filter((_, j) => j !== i) } } })}>Remove</Btn></div>)}
      <Btn sm onClick={() => setC({ ...c, incentives: { weekly: { ...c.incentives.weekly, tiers: [...c.incentives.weekly.tiers, { deliveries: (c.incentives.weekly.tiers.slice(-1)[0] || { deliveries: 0 }).deliveries + 10, bonus: 1000 }] } } })}>Add a tier</Btn>
    </div>
    <b className="sm">Conditions that add to the rider's pay and to the customer's charge</b>
    <div className="col" style={{ gap: 8 }} data-testid="conditions">
      <div className="av-formgrid"><label className="av-check"><input type="checkbox" checked={!!c.cond.night.on} onChange={e => cnd('night', 'on', e.target.checked)} aria-label="Night on" />Night delivery</label><Field label="From"><input className="av-input" value={c.cond.night.from} onChange={e => cnd('night', 'from', e.target.value)} aria-label="Night from" /></Field><Field label="To"><input className="av-input" value={c.cond.night.to} onChange={e => cnd('night', 'to', e.target.value)} aria-label="Night to" /></Field>{F('Rider adds (₦)', c.cond.night.pay, v => cnd('night', 'pay', v), 'Night pay')}{F('Customer adds (₦)', c.cond.night.charge, v => cnd('night', 'charge', v), 'Night charge')}</div>
      <div className="av-formgrid"><label className="av-check"><input type="checkbox" checked={!!c.cond.rain.on} onChange={e => cnd('rain', 'on', e.target.checked)} aria-label="Rain on" />Bad weather (turn on when it applies)</label>{F('Rider adds (₦)', c.cond.rain.pay, v => cnd('rain', 'pay', v), 'Rain pay')}{F('Customer adds (₦)', c.cond.rain.charge, v => cnd('rain', 'charge', v), 'Rain charge')}</div>
      <div className="av-formgrid"><label className="av-check"><input type="checkbox" checked={!!c.cond.heavy.on} onChange={e => cnd('heavy', 'on', e.target.checked)} aria-label="Heavy on" />Large order</label>{F('From portions', c.cond.heavy.portions, v => cnd('heavy', 'portions', v), 'Heavy portions')}{F('Rider adds (₦)', c.cond.heavy.pay, v => cnd('heavy', 'pay', v), 'Heavy pay')}{F('Customer adds (₦)', c.cond.heavy.charge, v => cnd('heavy', 'charge', v), 'Heavy charge')}</div>
      {c.cond.zones.map((z, i) => <div key={i} className="av-formgrid"><Field label={'Area ' + (i + 1) + ' name'}><input className="av-input" value={z.name} onChange={e => zone(i, 'name', e.target.value)} aria-label={'Area ' + (i + 1) + ' name'} /></Field><Field label="Address contains (comma between)"><input className="av-input" value={(z.match || []).join(', ')} onChange={e => zone(i, 'match', e.target.value)} aria-label={'Area ' + (i + 1) + ' places'} /></Field>{F('Rider adds (₦)', z.pay, v => zone(i, 'pay', v), 'Area ' + (i + 1) + ' pay')}{F('Customer adds (₦)', z.charge, v => zone(i, 'charge', v), 'Area ' + (i + 1) + ' charge')}<Btn sm onClick={() => setC({ ...c, cond: { ...c.cond, zones: c.cond.zones.filter((_, j) => j !== i) } })}>Remove</Btn></div>)}
      <Btn sm onClick={() => setC({ ...c, cond: { ...c.cond, zones: [...c.cond.zones, { name: 'New area', match: [], pay: 100, charge: 100 }] } })}>Add an area</Btn>
    </div>
    <Field label="Why this change (kept in the history)"><input className="av-input" value={note} maxLength={120} onChange={e => setNote(e.target.value)} aria-label="Rate card note" /></Field>
    <div className="av-note" data-testid="rate-try"><b>Try a distance</b>
      <div className="row" style={{ gap: 8, alignItems: 'center', margin: '6px 0', flexWrap: 'wrap' }}><input className="av-input" style={{ width: 90 }} type="number" min="0" step="0.5" value={km} onChange={e => setKm(e.target.value)} aria-label="Try distance km" /><span className="muted">km by road</span><input className="av-input" style={{ width: 80 }} value={tryTime} onChange={e => setTryTime(e.target.value)} aria-label="Try time" /><input className="av-input" style={{ width: 170 }} placeholder="Address, like Lekki" value={tryArea} onChange={e => setTryArea(e.target.value)} aria-label="Try address" /><input className="av-input" style={{ width: 80 }} type="number" value={tryPort} onChange={e => setTryPort(e.target.value)} aria-label="Try portions" /><input className="av-input" style={{ width: 110 }} type="number" step="0.5" placeholder="Rider to kitchen km" value={tryPick || ''} onChange={e => setTryPick(e.target.value)} aria-label="Try pickup km" /></div>
      {q && ch && sp ? <div className="col" style={{ gap: 2 }}>
        {q.parts.map((l, i) => <div key={i} className="row between sm"><span className="muted">{l.label}</span><span className="num">{l.amt < 0 ? '−' : ''}{naira(Math.abs(l.amt))}</span></div>)}
        <div className="row between sm"><b>Rider pay</b><b className="num" data-testid="try-pay">{naira(q.total)}</b></div>
        <div className="row between sm"><b>Customer charge</b><b className="num" data-testid="try-charge">{naira(ch.amt)}</b></div>
        <div className="row between sm"><span className="muted">{sp.margin >= 0 && ch.amt >= q.total ? 'FoodVerse keeps' : 'FoodVerse tops up'}</span><b className="num" data-testid="try-margin">{naira(ch.amt >= q.total ? ch.amt - q.total : Math.min(q.total - ch.amt, c.subsidyCap))}</b></div>
        {q.total > ch.amt + (c.subsidyCap || 0) && <div className="xs" style={{ color: 'var(--spice)' }}>The rider's pay would be limited to {naira(ch.amt + (c.subsidyCap || 0))} here. Raise the customer charge or the top-up cap.</div>}
      </div> : <div className="xs muted">Fix the values above to see the figures.</div>}
    </div>
    {err && <div className="av-note amber" role="alert">{err}</div>}
    {!err && bad.length > 0 && <div className="av-note amber" role="alert">{bad[0]}</div>}
    <Btn kind="pri" sm onClick={save}>Save as a new version</Btn>
    {hist.length > 0 && <div className="col" style={{ gap: 4 }} data-testid="rate-history"><b className="sm">Versions</b>{hist.slice(0, 6).map(h => <div key={h.v} className="row between xs"><span>v{h.v} · {h.from ? dt(h.from) : 'built-in'}{h.note ? ' · ' + h.note : ''}</span><span className="num muted">₦{h.pay.base} + ₦{h.pay.perKm}/km</span></div>)}</div>}
    <div className="av-hint">Distances are straight-line GPS distance times the road factor. That is an estimate, not road routing. Pay is quoted before a rider accepts; any gap between a quote and the customer's charge is paid by FoodVerse up to the top-up cap, and a charge above the pay is delivery margin.</div>
  </div></Card>);
}

/* The bonus rules a courier can earn on top of delivery pay. Riders see these rules on their Earnings screen. */
function CourierPayCard() {
  const { s } = useAdmin(), cur = A.courierPay.get(), [c, setC] = useState(cur), [err, setErr] = useState('');
  const num = (k, v) => setC({ ...c, [k]: v === '' ? '' : Number(v) }), win = (i, k, v) => setC({ ...c, peak: c.peak.map((w, j) => (j === i ? { ...w, [k]: k === 'amt' ? Number(v) : v } : w)) });
  const save = () => { const r = A.courierPay.set(c); if (r && r.error) { setErr(r.error); return; } setErr(''); toast('Courier bonus rules saved'); };
  return (<Card title="Courier bonus rules" sub="What riders can earn on top of delivery pay. Tips always go to the rider in full."><div className="col" style={{ gap: 8 }} data-testid="courier-pay-card">
    <label className="av-check"><input type="checkbox" checked={c.on !== false} onChange={e => setC({ ...c, on: e.target.checked })} />Bonuses on</label>
    {c.peak.map((w, i) => <div key={i} className="av-formgrid"><Field label={'Peak window ' + (i + 1) + ' from'}><input className="av-input" value={w.from} onChange={e => win(i, 'from', e.target.value)} aria-label={'Peak ' + (i + 1) + ' from'} /></Field><Field label="to"><input className="av-input" value={w.to} onChange={e => win(i, 'to', e.target.value)} aria-label={'Peak ' + (i + 1) + ' to'} /></Field><Field label="Bonus (₦)"><input className="av-input" type="number" value={w.amt} onChange={e => win(i, 'amt', e.target.value)} aria-label={'Peak ' + (i + 1) + ' bonus'} /></Field></div>)}
    <div className="av-formgrid"><Field label="Free waiting at the kitchen (min)"><input className="av-input" type="number" value={c.waitGrace} onChange={e => num('waitGrace', e.target.value)} aria-label="Waiting grace" /></Field><Field label="Waiting pay per minute (₦)"><input className="av-input" type="number" value={c.waitPerMin} onChange={e => num('waitPerMin', e.target.value)} aria-label="Waiting per minute" /></Field><Field label="Waiting pay cap (₦)"><input className="av-input" type="number" value={c.waitCap} onChange={e => num('waitCap', e.target.value)} aria-label="Waiting cap" /></Field></div>
    <div className="av-formgrid"><Field label="Milestone every (deliveries)"><input className="av-input" type="number" value={c.milestoneEvery} onChange={e => num('milestoneEvery', e.target.value)} aria-label="Milestone every" /></Field><Field label="Milestone bonus (₦)"><input className="av-input" type="number" value={c.milestoneAmt} onChange={e => num('milestoneAmt', e.target.value)} aria-label="Milestone bonus" /></Field></div>
    {err && <div className="av-note amber" role="alert">{err}</div>}<Btn kind="pri" sm onClick={save}>Save bonus rules</Btn>
    <div className="av-hint">Times are Lagos time. Waiting pay counts only the time a rider waits past the moment the kitchen said the food would be ready. Amounts are starting values you set; changes are logged.</div></div></Card>);
}
