import React, { useState, useRef, useEffect } from 'react';
import { useStore, A, offersFor, isSuspended, listed, dishOf, restOf, cartTotals, groupFigures } from '../store';
import { ask, MODES, STARTERS } from '../engine/assistant';
import { RESTAURANTS } from '../data/seed';
import { Page, Pill, Chip, Field, TextInput, Empty, Banner, Divider, Sheet, Art, Ic, Stepper, useNav, toast, naira } from '../core/ui';
import { DishRow, restOpen, restPaused, restSay } from './foodkit';

/* ---------------- Ask AI (rule-based, on-device) ---------------- */
let HIST = [];   // survives navigating away within a session
export function AskFab() {
  const nav = useNav();
  return <div style={{ position: 'sticky', bottom: 0, display: 'flex', justifyContent: 'flex-end', padding: '0 16px', pointerEvents: 'none', height: 0, overflow: 'visible', zIndex: 5 }}><button type="button" className="btn" aria-label="Ask AI" style={{ width: 'auto', height: 48, padding: '0 18px', pointerEvents: 'auto', transform: 'translateY(-48px)', boxShadow: 'var(--e3)', gap: 8 }} onClick={() => nav.go('ask')}><Ic n="spark" s={18} />Ask AI</button></div>;
}
function AiChat() {
  const nav = useNav(), s = useStore(), [mode, setMode] = useState('food'), [msgs, setMsgs] = useState(HIST), [q, setQ] = useState(''), [busy, setBusy] = useState(false), end = useRef(null);
  useEffect(() => { HIST = msgs; end.current && end.current.scrollIntoView({ block: 'end' }); }, [msgs, busy]);
  const run = a => {
    const { go, params, reorder, promo, group } = a;
    if (group) { if (!s.group) A.group.start(); return nav.go('group'); }
    if (reorder) { A.reorder(reorder); toast('Added to your cart'); return nav.reset('cart'); }
    if (promo) { const r = A.promo(promo); return toast(r.error || `${promo} applied`, r.error ? 'error' : undefined); }
    if (go) nav.go(go, params);
  };
  const send = text => {
    const v = (text ?? q).trim(); if (!v || busy) return; setQ(''); setBusy(true);
    setMsgs(m => [...m, { me: true, text: v }]);
    setTimeout(() => { const r = ask(v, s, mode); setMsgs(m => [...m, { ...r }]); setBusy(false); }, 450);
  };
  const clear = () => { HIST = []; setMsgs([]); };
  return (
    <Page title="Ask AI" sub="Runs on your phone. No data leaves it." back right={msgs.length > 0 && <button type="button" className="link sm" onClick={clear}>Clear</button>}
      footer={<form onSubmit={e => { e.preventDefault(); send(); }} className="row" style={{ gap: 8 }}><div className="grow"><TextInput value={q} onChange={e => setQ(e.target.value)} placeholder={mode === 'orders' ? 'Ask about an order or a promo' : mode === 'nutrition' ? 'Ask about protein, calories…' : 'High protein lunch, no shellfish'} aria-label="Message" /></div><button type="submit" className="btn" style={{ width: 52, padding: 0 }} aria-label="Send" disabled={!q.trim() || busy}><Ic n="next" s={20} /></button></form>}>
      <div className="pad col" style={{ gap: 12 }}>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Chat mode">{MODES.map(([k, l]) => <Chip key={k} on={mode === k} onClick={() => setMode(k)} icon={false}>{l}</Chip>)}</div>
        {!msgs.length && <div className="col" style={{ gap: 8 }}><div className="card" style={{ padding: 14 }}><b>Hi {s.user.name.split(' ')[0]}.</b><div className="sm muted" style={{ marginTop: 4 }}>Pick a mode, then ask in plain words. I use your allergies and goals{(s.user.allergens || []).length ? `, and I keep ${s.user.allergens.join(', ').toLowerCase()} out of my picks` : ''}.</div></div>
          <div className="xs muted" style={{ fontWeight: 600 }}>Try</div>{STARTERS[mode].map(t => <button key={t} type="button" className="card row between" style={{ padding: '12px 14px', textAlign: 'left' }} onClick={() => send(t)}><span className="sm">{t}</span><Ic n="right" s={16} c="var(--ink3)" /></button>)}</div>}
        {msgs.map((m, i) => m.me
          ? <div key={i} style={{ alignSelf: 'flex-end', maxWidth: '82%', background: 'var(--btn)', color: 'var(--btn-ink)', padding: '10px 14px', borderRadius: '18px 18px 4px 18px' }}>{m.text}</div>
          : <div key={i} className="col" style={{ gap: 8, alignSelf: 'flex-start', maxWidth: '94%' }}>
            <div className="card" style={{ padding: '10px 14px', borderRadius: '18px 18px 18px 4px', whiteSpace: 'pre-line' }}>{m.text}</div>
            {m.dishes.map(id => { const d = dishOf(s, id); return d ? <DishRow key={id} d={d} s={s} /> : null; })}
            {m.actions.length > 0 && <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{m.actions.map(([l, a]) => <button key={l} type="button" className="pill leaf" style={{ height: 34, border: 0, cursor: 'pointer' }} onClick={() => run(a)}>{l}</button>)}</div>}
          </div>)}
        {busy && <div className="muted sm" aria-live="polite">Thinking…</div>}
        <div ref={end} />
      </div>
    </Page>
  );
}

/* ---------------- Browse: restaurants and dishes ---------------- */
function Browse() {
  const nav = useNav(), s = useStore(), [tab, setTab] = useState('rest'), [q, setQ] = useState(''), [f, setF] = useState('All'), [cat, setCat] = useState('All');
  const hasOffer = r => offersFor(s, 'food', r.id).some(o => o.target === r.id);
  const rs = RESTAURANTS.filter(r => listed(s, r) && !isSuspended(s, 'rest:' + r.id) && (r.name + r.cuisine + r.area).toLowerCase().includes(q.trim().toLowerCase()) && (f === 'All' || (f === 'Open now' && restOpen(s, r.id)) || (f === 'Offers' && hasOffer(r)) || (f === 'Under 30 min' && r.time <= 30) || (f === 'Top rated' && r.rating >= 4.7))).sort((a, b) => (restOpen(s, b.id) - restOpen(s, a.id)) || b.rating - a.rating);
  const cats = ['All', ...new Set(s.menu.filter(d => d.on).map(d => d.cat))];
  const ds = s.menu.filter(d => d.on && (cat === 'All' || d.cat === cat) && (d.name + d.desc).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Page title="Browse" sub="All restaurants and dishes" back>
      <div className="pad col" style={{ gap: 12 }}>
        <div className="segc" role="group" aria-label="Browse by">{[['rest', 'Restaurants'], ['dish', 'Dishes']].map(([v, l]) => <button type="button" key={v} aria-pressed={tab === v} onClick={() => setTab(v)}>{l}</button>)}</div>
        <TextInput icon="search" value={q} onChange={e => setQ(e.target.value)} placeholder={tab === 'rest' ? 'Search restaurants, cuisine or area' : 'Search dishes'} aria-label="Search" />
        <div className="chips" style={{ margin: '0 -20px' }}>{(tab === 'rest' ? ['All', 'Open now', 'Offers', 'Under 30 min', 'Top rated'] : cats).map(c => <Chip key={c} on={(tab === 'rest' ? f : cat) === c} onClick={() => (tab === 'rest' ? setF(c) : setCat(c))} icon={false}>{c}</Chip>)}</div>
        {tab === 'rest' && <>{!rs.length && <Empty icon="store" title="No restaurants match" text="Try another filter." />}{rs.map(r => { const o = restOpen(s, r.id), paused = restPaused(s, r.id); return (
          <button key={r.id} type="button" className="card row" style={{ padding: 10, gap: 12, textAlign: 'left', opacity: o ? 1 : .65 }} onClick={() => nav.go('restaurant', { id: r.id })} aria-label={`Open ${r.name}`} aria-description={restSay(r, s)}>
            <div style={{ width: 72, height: 72, borderRadius: 16, overflow: 'hidden', flex: 'none' }}><Art k={r.art} h={72} /></div>
            <div className="grow" style={{ minWidth: 0 }}><b>{r.name}</b><div className="xs muted">{r.cuisine} · {r.area}</div><div className="xs muted">★ {r.rating} · {r.time} min · {r.dist}</div><div className="row" style={{ gap: 4, marginTop: 4 }}>{!o && <Pill kind="danger">{paused ? 'Paused' : 'Closed'}</Pill>}{hasOffer(r) && <Pill kind="ok">Offer</Pill>}</div></div><Ic n="right" s={16} c="var(--ink3)" /></button>); })}</>}
        {tab === 'dish' && <>{!ds.length && <Empty icon="utensils" title="No dishes match" text="Try another search." />}{ds.map(d => <DishRow key={d.id} d={d} s={s} />)}</>}
      </div>
    </Page>
  );
}

/* ---------------- group order ---------------- */
const SPLITS = [['equal', 'Split equally'], ['own', 'Each pays own'], ['host', 'Host pays all'], ['custom', 'Custom amounts']];
/* One friend's share when the host sets custom amounts: asked, accepted, or a different amount they can afford */
function Pledge({ m, mode = 'local' }) {   // local: demo on one phone · host: real group, host's view · friend: your own row on your own phone
  const [v, setV] = useState(''), [ask, setAsk] = useState(''), p = m.pledge, say = r => r && r.error && toast(r.error, 'error');
  if (!p) return <div className="xs muted">No amount asked yet.</div>;
  const st = { asked: ['Asked', 'warn'], countered: [p.asked == null ? 'Offered' : 'Different amount', 'info'], accepted: ['Agreed', 'ok'] }[p.state];
  const inp = { width: '100%', background: 'transparent', border: 0, color: 'inherit', font: 'inherit' }, sm = { width: 'auto', padding: '8px 14px' };
  return (<div className="col" style={{ gap: 8, marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--line)' }}>
    <div className="row between"><span className="xs muted">{p.state === 'countered' && p.asked != null ? 'Asked ' + naira(p.asked) + ', can pay' : p.state === 'asked' ? 'Asked to pay' : 'Will pay'}</span><span className="row" style={{ gap: 6 }}><b className="num">{naira(p.amt)}</b><Pill kind={st[1]}>{st[0]}</Pill></span></div>
    {mode !== 'friend' && p.state === 'countered' && <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button type="button" className="btn" style={sm} onClick={() => say(A.group.decide(m.n, true))}>Accept {naira(p.amt)}</button><span className="xs muted">or ask for another amount below</span></div>}
    {mode !== 'friend' && <div className="row" style={{ gap: 8 }}><div className="input grow" style={{ height: 40 }}><input inputMode="numeric" value={ask} onChange={e => setAsk(e.target.value)} placeholder="Ask for another amount (₦)" aria-label={'Ask ' + m.n + ' for an amount'} style={inp} /></div><button type="button" className="btn ghost" style={sm} onClick={() => { const r = A.group.ask(m.n, ask); say(r); if (!r.error) setAsk(''); }}>Ask</button></div>}
    {p.state === 'asked' && mode !== 'host' && <div className="col" style={{ gap: 6, padding: 10, borderRadius: 12, background: 'var(--info-bg)' }}><div className="xs">{mode === 'friend' ? <b>Your host asks you for {naira(p.amt)}. Accept it, or pay the amount that suits you.</b> : <><b>Demo: reply as {m.n}.</b> Friends reply on their own phones in a real order.</>}</div><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button type="button" className="btn" style={sm} onClick={() => say(A.group.respond(m.n, 'accept'))}>Accept {naira(p.amt)}</button><div className="input grow" style={{ height: 40, minWidth: 120 }}><input inputMode="numeric" value={v} onChange={e => setV(e.target.value)} placeholder="Pay a different amount (₦)" aria-label={m.n + ' pays a different amount'} style={inp} /></div><button type="button" className="btn ghost" style={sm} onClick={() => { const r = A.group.respond(m.n, v); say(r); if (!r.error) setV(''); }}>Send</button></div></div>}
  </div>);
}
function Group() {
  const nav = useNav(), s = useStore(), g = s.group, srv = !!(g && g.server), host = !srv || !!(g && g.amHost), [name, setName] = useState(''), [dish, setDish] = useState(''), [err, setErr] = useState(''), [offer, setOffer] = useState(''), [who, setWho] = useState(''), [portions, setPortions] = useState(1);
  useEffect(() => { if (!srv) return undefined; A.group.sync(); const t = setInterval(() => A.group.sync(), 4000); return () => clearInterval(t); }, [srv]);
  if (!g) return <Page title="Group order" back><Empty icon="users" title="No group order" text="Start one from your cart, or ask the assistant." action="Back to cart" onAction={() => nav.reset('cart')} /></Page>;
  const r = restOf(g.rest), menu = s.menu.filter(d => d.on && d.rest === g.rest);
  const lines = []; g.mem.forEach(m => m.lines.forEach(l => { const x = lines.find(y => y.id === l.id); x ? x.q += l.q : lines.push({ id: l.id, q: l.q, key: l.id + '||', extras: [], spice: 'Medium', note: '' }); }));
  const t = cartTotals({ ...s, cart: { rest: g.rest, promo: null, lines } });
  const sub = m => m.lines.reduce((x, l) => x + (dishOf(s, l.id)?.price || 0) * l.q, 0), all = g.mem.reduce((x, m) => x + sub(m), 0) || 1;
  const fig = g.split === 'custom' ? groupFigures(g, t.total) : null;
  const amt = (m, i) => g.split === 'custom' ? (m.host ? fig.host : (m.pledge ? m.pledge.amt : 0)) : g.split === 'host' ? (i === 0 ? t.total : 0) : g.split === 'equal' ? t.total / g.mem.length : t.total * sub(m) / all;
  const share = () => { const txt = `Join my FoodVerse group order at ${r.short}. Code: ${g.code}`; try { navigator.share ? navigator.share({ title: 'FoodVerse group order', text: txt }).catch(() => {}) : Promise.resolve(navigator.clipboard.writeText(txt).then(() => toast(`Invite copied: ${g.code}`))).catch(() => {}); } catch (e) { toast(`Invite code: ${g.code}`); } };
  const guests = g.mem.filter(m => !m.host);
  const add = () => { const x = A.group.add(who || name, dish || (menu[0] || {}).id, who ? undefined : (offer.trim() ? offer : undefined), !who, portions); if (x.error) return setErr(x.error); setErr(''); setName(''); setOffer(''); setWho(''); setPortions(1); toast(offer.trim() ? 'Added. Your host was told what you can pay.' : 'Added to the group'); };
  const sim = () => { const n = ['Chioma', 'Emeka', 'Zainab', 'Tunde'].find(x => !g.mem.some(m => m.n === x)); if (!n) return toast('Everyone has joined'); const d = menu[(g.mem.length * 2 + 1) % menu.length]; A.group.add(n, d.id); toast(`${n} joined and picked ${d.name}`); };
  const mine = (g.mem.find(m => m.you) || { lines: [] }), qty = id => (mine.lines.find(l => l.id === id) || { q: 0 }).q, setQty = (id, q) => { const rest = mine.lines.filter(l => l.id !== id); A.group.setLines(q > 0 ? [...rest, { id, q }] : rest); };
  const go = () => { const x = A.group.checkout(); if (x.error) return toast(x.error, 'error'); nav.replace('checkout'); };
  return (
    <Page title="Group order" sub={r.name} back footer={host ? <button type="button" className="btn" onClick={go}>Continue to checkout · {naira(t.total)}</button> : <div className="xs muted" style={{ textAlign: 'center' }}>{g.status === 'placed' ? 'The order was placed. Your share is above.' : g.status === 'cancelled' ? 'The host cancelled this group order.' : 'Your host places the order once everyone agrees.'}</div>}>
      <div className="pad col" style={{ gap: 12 }}>
        <div className="card" style={{ padding: 14, background: 'var(--info-bg)', boxShadow: 'none' }}><div className="xs muted">Invite code</div><div className="num d" style={{ fontSize: 26, fontWeight: 800, letterSpacing: '.08em' }}>{g.code}</div><div className="row" style={{ gap: 8, marginTop: 10 }}><button type="button" className="btn" style={{ width: 'auto', padding: '8px 16px' }} onClick={share}>Share invite</button><button type="button" className="btn ghost" style={{ width: 'auto', padding: '8px 16px' }} onClick={sim}>Simulate a friend joining</button></div><div className="xs muted" style={{ marginTop: 8 }}>Demo build: friends join on this phone. Real invites need accounts on their own devices.</div></div>
        {g.mem.map((m, i) => { const hide = m.priv && !host && !m.you, canEdit = !srv && host && !m.host; return <div key={m.n} className="card" style={{ padding: 12 }} data-testid="member-card"><div className="row between"><b>{m.n}{m.priv && <span className="xs muted" title="Other friends cannot see this pick"> · private</span>}</b>{!hide && <b className="num" style={{ color: 'var(--brand2)' }}>{naira(Math.round(srv && !host && m.you ? (g.myShare || 0) : amt(m, i)))}</b>}</div>
          {hide ? <div className="xs muted" data-testid="private-pick">Private pick. Only the host can see what this person chose.</div> : canEdit ? (m.lines.length ? m.lines.map(l => <div key={l.id} className="row between" style={{ marginTop: 4 }}><span className="xs grow">{dishOf(s, l.id)?.name || l.id}</span><Stepper value={l.q} onChange={q => A.group.setQty(m.n, l.id, q)} min={0} max={20} label={'Portions of ' + (dishOf(s, l.id)?.name || 'dish') + ' for ' + m.n} /></div>) : <div className="xs muted">No items yet</div>) : <div className="xs muted">{m.lines.length ? m.lines.map(l => `${l.q}× ${dishOf(s, l.id)?.name || l.id}`).join(', ') : 'No items yet'}</div>}
          {!srv && !m.host && host && <label className="row xs" style={{ gap: 8, marginTop: 6 }}><input type="checkbox" checked={!!m.priv} onChange={e => A.group.setPrivate(m.n, e.target.checked)} data-testid="priv-toggle" /> Keep this pick private from other friends (you, the host, still see it)</label>}
          {g.split === 'custom' && !m.host && (!srv || host || m.you) && <Pledge m={m} mode={!srv ? 'local' : host ? 'host' : 'friend'} />}{!m.host && host && <button type="button" className="link xs" onClick={() => A.group.remove(m.n)}>Remove</button>}</div>; })}
        {srv && host && <div className="card" style={{ padding: 14, boxShadow: 'none', background: 'var(--info-bg)' }}><b>Friends join from their own phones.</b><div className="xs muted">Send them the code above. In the app they tap Cart, then Join a group order. They pick dishes and you see them here.</div></div>}
        {!host && <div className="card col" style={{ padding: 14, gap: 8 }}><b>Your dishes</b><label className="row xs" style={{ gap: 8 }}><input type="checkbox" checked={!!mine.priv} onChange={e => A.group.setPrivate(mine.n, e.target.checked)} data-testid="priv-toggle" /> Keep my picks private from other friends. The host still sees them, because they place the order.</label>{menu.map(d => <div key={d.id} className="row between"><span className="grow">{d.name}<span className="xs muted"> · {naira(d.price)}</span></span><Stepper value={qty(d.id)} onChange={q => setQty(d.id, q)} min={0} max={20} label={'Portions of ' + d.name} /></div>)}</div>}
        {!srv && <div className="card col" style={{ padding: 14, gap: 10 }}><b>Add a guest's pick</b>
          <div className="xs muted">A guest added here is only a label on this order. Nothing links the name to a FoodVerse account, so two people called Chioma stay two separate guests. To bring in a real person, share the code and they join from their own phone, matched by their account.</div>
          {guests.length > 0 && <Field label="Who is this for?"><div className="input"><select value={who} onChange={e => { setWho(e.target.value); setErr(''); }} style={{ width: '100%', background: 'transparent', border: 0, color: 'inherit', font: 'inherit', height: 44 }}><option value="">A new guest</option>{guests.map(m => <option key={m.n} value={m.n}>{m.n} (add another dish)</option>)}</select></div></Field>}
          {!who && <Field label="Guest label" error={err} hint="Any name that helps you tell guests apart. A repeat name is numbered automatically."><TextInput value={name} onChange={e => { setName(e.target.value); setErr(''); }} placeholder="e.g. Chioma from work" /></Field>}
          {who && err && <Banner kind="warn" icon="alert">{err}</Banner>}
          <Field label="Dish"><div className="input"><select value={dish || (menu[0] || {}).id} onChange={e => setDish(e.target.value)} style={{ width: '100%', background: 'transparent', border: 0, color: 'inherit', font: 'inherit', height: 44 }}>{menu.map(d => <option key={d.id} value={d.id}>{d.name} · {naira(d.price)}</option>)}</select></div></Field>
          <Field label="Portions" hint="How many of this dish they want. You can change it later on their card."><Stepper value={portions} onChange={setPortions} min={1} max={20} label="Portions" /></Field>
          {!who && <Field label="What can they pay? (optional)" hint="If they already know how much they can put in, enter it. You will be asked to accept it."><TextInput inputMode="numeric" value={offer} onChange={e => setOffer(e.target.value)} placeholder="e.g. 50000" /></Field>}
          <button type="button" className="btn ghost" onClick={add}>Add to group</button></div>}
        {host ? <Field label="Who pays?"><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{SPLITS.map(([v, l]) => <Chip key={v} on={g.split === v} onClick={() => A.group.setSplit(v)} icon={false}>{l}</Chip>)}</div></Field> : <div className="xs muted">Split: <b>{(SPLITS.find(x => x[0] === g.split) || [])[1]}</b>, chosen by the host.</div>}
        {fig && <div className="card col sm" style={{ padding: 14, gap: 6 }}><b>Who pays what</b><div className="row between"><span className="muted">Friends have agreed or offered</span><span className="num">{naira(fig.sum)}</span></div><div className="row between"><span className="muted">You cover the rest</span><b className="num">{naira(fig.host)}</b></div>{fig.over > 0 && <Banner kind="warn" icon="alert">Friends have pledged {naira(fig.over)} more than the bill. Lower someone's amount.</Banner>}{fig.pending.length > 0 && <div className="xs muted">Waiting on {fig.pending.map(m => m.n).join(', ')} to agree.</div>}</div>}
        {g.split === 'host' ? <div className="card col sm" style={{ padding: 14, gap: 4 }} data-testid="pot-card"><b>Group wallet</b><div className="xs muted">{host ? 'You chose to pay all of this order yourself, so no group wallet is used.' : 'The host is paying all of this order. You do not need to add anything.'}</div></div> : g.pot && (() => {
          const fo = m => (srv ? (m.funded || 0) : ((g.pot.funds || {})[m.n] || 0)), held = srv ? (g.pot.held || 0) : Object.values(g.pot.funds || {}).reduce((x, y) => x + y, 0), me = g.mem.find(m => m.you) || {}, say = r => { if (r && r.then) return r; if (r && r.error) toast(r.error, 'error'); else if (r && r.ok) toast('Group wallet updated'); return r; };
          return <div className="card col" style={{ padding: 14, gap: 10 }} data-testid="pot-card"><div className="row between"><div><div className="xs muted">Group wallet</div><b data-testid="pot-name">{g.pot.name}</b></div><div style={{ textAlign: 'right' }}><div className="xs muted">Held</div><b className="num" data-testid="pot-held">{naira(held)} of {naira(t.total)}</b></div></div>
            <div className="xs muted">Everyone adds their own share here. The order is paid from this wallet, so nobody has to front the money. You get it back if the group is cancelled or the order is refunded.</div>
            {g.mem.map((m, i) => { const hide = m.priv && !host && !m.you, need = hide ? 0 : A.group.shareOf(m.n), got = fo(m), left = Math.max(0, need - got), mineRow = !srv || m.you, bal = srv || m.host ? ((s.wallet || {}).balance || 0) : ((g.gw && g.gw[m.n] != null) ? g.gw[m.n] : 30000), shortBy = left - bal;
              return <div key={m.n} className="row wrap between" style={{ minWidth: 0 }} data-testid="pot-row"><span className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}><b>{m.n}</b>{!hide && (srv && !host && !m.you ? null : <span className="xs muted"> · share {naira(need)}</span>)}</span>
              {hide || (srv && !host && !m.you) ? (m.ready ? <span className="xs" style={{ color: 'var(--ok, #1a7f4b)' }}><b>Ready</b></span> : <span className="xs muted">Not added yet</span>) : need === 0 ? <span className="xs muted">Nothing to add</span> : left === 0 ? <span className="xs" style={{ color: 'var(--ok, #1a7f4b)' }}><b>Added {naira(got)}</b></span> : <span className="xs muted">Needs {naira(left)}</span>}
              {mineRow && left > 0 && <button type="button" className="btn ghost av-btn" style={{ width: 'auto', maxWidth: '100%', padding: '6px 12px', whiteSpace: 'normal' }} data-testid="pot-add" onClick={async () => say(await A.group.fund(m.n))}>{srv || m.host ? 'Add my share' : 'Pay for ' + m.n.split(' ')[0] + ' (demo)'}</button>}
              {mineRow && left > 0 && shortBy > 0 && <div className="xs col" style={{ flexBasis: '100%', gap: 6 }} data-testid="pot-short"><span className="muted">{srv || m.host ? 'Your wallet has' : m.n.split(' ')[0] + "'s demo wallet has"} {naira(bal)}. {naira(shortBy)} short.</span><button type="button" className="btn av-btn" style={{ width: 'auto', padding: '6px 12px', alignSelf: 'flex-start' }} data-testid="pot-bank" onClick={async () => say(await A.group.fundBank(m.n))}>Pay {naira(left)} using my bank account</button></div>}
              {mineRow && got > 0 && <button type="button" className="link xs" data-testid="pot-back" onClick={async () => say(await A.group.unfund(m.n))}>Take back</button>}</div>; })}
            {!srv && <div className="xs faint">Demo build: your share comes from your demo wallet and each friend has their own demo wallet. If a wallet is short, the bank option adds the missing amount first. Nothing real moves.</div>}
            {srv && !me.funded && <div className="xs muted">Add your share from your FoodVerse wallet. Top up the wallet first if it is short.</div>}</div>; })()}
        {(g.feed || []).length > 0 && <div className="card col" style={{ padding: 14, gap: 6 }}><b className="sm">{srv ? 'Updates' : 'Messages sent'}</b>{g.feed.slice(0, 5).map((f, i) => <div key={i} className="xs muted"><b>{srv ? new Date(f.ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : f.to === 'host' ? 'To you' : 'To ' + f.to}:</b> {f.text}</div>)}</div>}
        <details className="av-explain card" style={{ padding: 14 }} data-testid="group-pay-help"><summary>How paying works</summary>
          <p><b>A shared group wallet.</b> Every group order gets its own temporary wallet, named after the group. Each person adds their own share to it from their own wallet, or from their bank account if the wallet is short. The order is paid from the group wallet, never from the host's own money, and it can only be placed once every share is in.</p>
          <p><b>Nobody pays the host.</b> No cash or transfer to the host is needed. The host only adds their own share, and the tip, if any, is theirs.</p>
          <p><b>If you change your mind.</b> You can take your money back before the order is placed. If the group is cancelled, expires, or the order is declined or cancelled, everyone is refunded their share. Anything you added above your real share is returned when the order is placed.</p>
          <p><b>"I pay all" keeps it simple.</b> Choose it when you are treating everyone: no group wallet, you pay the whole bill.</p>
          <p><b>If the amounts do not match the bill.</b> Friends who pledge more than the bill: checkout is blocked until someone lowers it. Pledges that add up to less: the host's share is the rest. Someone who has not agreed yet: checkout waits. If the host changes the dishes after friends agreed, agreed amounts stay fixed and the host's part moves, so check "Who pays what" before you continue.</p></details>
        <div className="card col sm" style={{ padding: 14, gap: 6 }}><div className="row between"><span className="muted">Food</span><span className="num">{naira(t.sub)}</span></div><div className="row between"><span className="muted">Delivery</span><span className="num">{naira(t.fee)}</span></div><Divider /><div className="row between"><b>Group total</b><b className="num">{naira(t.total)}</b></div></div>
        <button type="button" className="link" style={{ alignSelf: 'center' }} onClick={() => { A.group.cancel(); nav.reset('cart'); }}>{host ? 'Cancel group order' : 'Leave group order'}</button>
      </div>
    </Page>
  );
}

/* Join a friend's group order from your own phone */
export function JoinGroup({ onClose, onJoined }) {
  const [code, setCode] = useState(''), [offer, setOffer] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setErr(''); const r = await A.group.join(code, offer); setBusy(false); if (r.error) return setErr(r.error); toast('You joined the group order'); onJoined(); };
  return (<Sheet close={onClose} label="Join a group order"><div className="row between" style={{ marginBottom: 8 }}><h2 className="d">Join a group order</h2><button type="button" className="link" onClick={onClose} aria-label="Close">Close</button></div><div className="col" style={{ gap: 12 }}>
    <Field label="Code from your friend" error={err}><TextInput value={code} onChange={e => { setCode(e.target.value.toUpperCase()); setErr(''); }} placeholder="e.g. FV36UZ" autoCapitalize="characters" /></Field>
    <Field label="How much can you put in? (optional)" hint="Say it now, or wait to be asked. Your host accepts it or asks for a different amount."><TextInput inputMode="numeric" value={offer} onChange={e => setOffer(e.target.value)} placeholder="e.g. 50000" /></Field>
    <button type="button" className="btn" disabled={busy || code.trim().length < 4} onClick={go}>{busy ? 'Joining…' : 'Join'}</button><button type="button" className="btn ghost" onClick={onClose}>Cancel</button><div className="xs muted">You are matched to the order by your own FoodVerse account, not by your name. Your host pays the bill and tells you what you owe.</div></div></Sheet>);
}

export const CUSTOMER2_SCREENS = { ask: AiChat, browse: Browse, group: Group };
