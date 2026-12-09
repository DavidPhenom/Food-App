import React, { useState } from 'react';
import { useStore, A, restId } from '../store';
import { Page, Pill, Field, TextInput, Box, Section, Empty, Banner, Sheet, toast } from '../core/ui';
const Btn = ({ kind, sm, ...p }) => <button type="button" className={'btn' + (kind === 'pri' ? ' pri' : '')} style={sm ? { padding: '8px 12px', minHeight: 40 } : undefined} {...p} />;
import * as TR from '../data/trace';
import { pl } from '../core/format';

/* Ingredient and batch tracing. The kitchen writes down each batch it receives and the ingredients in each dish.
   Every accepted order then records the batches it used. This is only as good as what is entered here. */
const TONE = { ok: 'ok', soon: 'warn', expired: 'danger', recalled: 'danger' };
export function Batches() {
  const s = useStore(), r = s.rest, lots = r.lots || [], recipes = r.recipes || {}, id = restId(s);
  const menu = s.menu.filter(d => d.rest === id), now = Date.now(), g = TR.gaps(menu, recipes, lots, s.orders.filter(o => o.rest === id), now);
  const [f, setF] = useState({ ingredient: '', supplier: '', lot: '', received: '', expiry: '', qty: '', unit: 'kg' }), [rec, setRec] = useState(null), [text, setText] = useState(''), [q, setQ] = useState('');
  const add = () => { const x = A.trace.addLot(f); if (x.error) return toast(x.error, 'error'); setF({ ...f, lot: '', qty: '' }); toast('Batch recorded'); };
  const hits = q.trim().length >= 2 ? A.trace.ordersFor({ lot: q, ingredient: q }) : [];
  const doRecall = () => { const x = A.trace.recall(rec.id, text); if (x.error) return toast(x.error, 'error'); toast(`Recalled. ${x.orders} ${pl(x.orders, 'order')}, ${x.customers} ${pl(x.customers, 'customer')} told`); setRec(null); setText(''); };
  return (
    <Page title="Ingredients and batches" back sub="Write down what came in and what goes into each dish, so a bad batch can be traced to the orders that used it">
      <div className="pad col" style={{ gap: 12 }}>
        <Banner kind="info">The app picks the batch that expires first for each order. It cannot see what was really taken off the shelf, so keep this up to date.</Banner>
        {(g.expiring.length > 0 || g.noRecipe.length > 0) && <Banner kind="warn">{g.expiring.length > 0 && <div>{g.expiring.length} {pl(g.expiring.length, 'batch', 'batches')} near or past {g.expiring.length === 1 ? 'its' : 'their'} date: {g.expiring.map(e => `${e.ingredient} ${e.lot}`).join(', ')}.</div>}{g.noRecipe.length > 0 && <div>{g.noRecipe.length} {pl(g.noRecipe.length, 'dish', 'dishes')} {g.noRecipe.length === 1 ? 'has' : 'have'} no ingredient list: {g.noRecipe.slice(0, 4).join(', ')}{g.noRecipe.length > 4 ? '…' : ''}.</div>}</Banner>}
        <Box title="Record a batch" hint="What came in, from whom, and its date.">
        <div className="col" style={{ gap: 8 }}>
          <Field label="Ingredient"><TextInput value={f.ingredient} onChange={e => setF({ ...f, ingredient: e.target.value })} placeholder="Rice" aria-label="Ingredient" /></Field>
          <Field label="Lot number on the pack"><TextInput value={f.lot} onChange={e => setF({ ...f, lot: e.target.value })} aria-label="Lot number" /></Field>
          <Field label="Supplier"><TextInput value={f.supplier} onChange={e => setF({ ...f, supplier: e.target.value })} aria-label="Supplier" /></Field>
          <div className="row" style={{ gap: 8 }}><div className="grow"><Field label="Received (2026-11-30)"><TextInput value={f.received} onChange={e => setF({ ...f, received: e.target.value })} aria-label="Received date" /></Field></div><div className="grow"><Field label="Use by (2026-12-30)"><TextInput value={f.expiry} onChange={e => setF({ ...f, expiry: e.target.value })} aria-label="Use by date" /></Field></div></div>
          <div className="row" style={{ gap: 8 }}><div className="grow"><Field label="Amount"><TextInput inputMode="decimal" value={f.qty} onChange={e => setF({ ...f, qty: e.target.value })} aria-label="Amount" /></Field></div><div className="grow"><Field label="Unit"><TextInput value={f.unit} onChange={e => setF({ ...f, unit: e.target.value })} aria-label="Unit" /></Field></div></div>
          <Btn kind="pri" onClick={add}>Record batch</Btn>
        </div></Box>
        <Box title={`Batches (${lots.length})`}>
        {lots.length === 0 && <Empty icon="box" title="No batches yet" text="Record the first delivery above." />}
        {lots.map(l => { const st = TR.lotState(l, now); return <div key={l.id} className="card col" style={{ padding: 12, gap: 4 }}>
          <div className="row between"><b>{l.ingredient} · {l.lot}</b><Pill kind={TONE[st]}>{TR.LOT_TEXT[st]}</Pill></div>
          <div className="xs muted">{[l.supplier, l.received && 'in ' + l.received, l.expiry && 'use by ' + l.expiry, l.qty != null && l.qty + ' ' + (l.unit || '')].filter(Boolean).join(' · ')}</div>
          <div className="xs muted">{A.trace.ordersFor({ lotId: l.id, lot: l.lot }).length} order(s) used this batch</div>
          <div className="row" style={{ gap: 8 }}>{l.status !== 'recalled' && <Btn sm onClick={() => { setRec(l); setText(`Please do not eat the ${l.ingredient.toLowerCase()} from your order. We are recalling lot ${l.lot}. Contact us if you have eaten it and feel unwell.`); }}>Recall this batch</Btn>}<Btn sm onClick={() => A.trace.removeLot(l.id)}>Remove</Btn></div>
        </div>; })}
        </Box>
        <Box title="Ingredients in each dish" hint="Separate with commas. Orders only trace the ingredients listed here.">
        {menu.map(d => <div key={d.id} className="card" style={{ padding: 12 }}><Field label={d.name}><TextInput defaultValue={(recipes[d.id] || []).join(', ')} onBlur={e => A.trace.setRecipe(d.id, e.target.value)} placeholder="Rice, tomato, pepper, oil" aria-label={'Ingredients of ' + d.name} /></Field></div>)}
        </Box>
        <Box title="Find orders by batch or ingredient">
        <TextInput icon="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Lot number or ingredient" aria-label="Find orders by lot or ingredient" />
        {q.trim().length >= 2 && <div className="xs muted">{hits.length} {pl(hits.length, 'order')}: {hits.slice(0, 8).map(o => o.id).join(', ')}{hits.length > 8 ? '…' : ''}</div>}
        </Box>
      </div>
      {rec && <Sheet close={() => setRec(null)} label="Recall this batch"><div className="col" style={{ gap: 10, padding: 16 }}><b>Recall {rec.ingredient} · {rec.lot}</b><div className="xs muted">The batch is marked recalled, new orders will not use it, and customers whose orders used it are told.</div><textarea className="input" rows={4} value={text} onChange={e => setText(e.target.value)} aria-label="Notice to customers" /><Btn kind="pri" onClick={doRecall}>Send notice and recall</Btn></div></Sheet>}
    </Page>
  );
}
