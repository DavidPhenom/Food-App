import React, { useState } from 'react';
import { useStore, A, restOf, myOrders } from '../store';
import { ALLERGENS, GOALS } from '../data/seed';
import { Page, Pill, Chip, Toggle, Seg, Field, TextInput, PasswordInput, Section, Empty, ListRow, List, Banner, Divider, Sheet, Confirm, Stars, StarInput, Ic, Avatar, useNav, toast, naira, saveFile, copyText } from '../core/ui';
import { ago, clock, luhn } from '../core/format';
import { FD, Text, DishRow, ORDER_STATUS, FINISHED } from './foodkit';

const Stat = ({ v, l }) => <div className="card grow" style={{ padding: '12px 10px', textAlign: 'center' }}><div className="num" style={{ fontWeight: 800, fontSize: 19 }}>{v}</div><div className="xs muted">{l}</div></div>;

/* ---------------- orders ---------------- */
function Orders() {
  const nav = useNav(), s = useStore(), [tab, setTab] = useState('active');
  const all = myOrders(s), act = all.filter(o => !FINISHED.includes(o.status)), past = all.filter(o => FINISHED.includes(o.status));
  const list = tab === 'active' ? act : past;
  return (
    <Page title="Orders">
      <div className="pad col" style={{ gap: 12 }}>
        <Seg options={[{ v: 'orders', label: 'Food' }, { v: 'bookings', label: 'Chefs' }, { v: 'caterings', label: 'Catering' }]} value="orders" onChange={v => v !== 'orders' && nav.reset(v)} />
        <Seg options={[{ v: 'active', label: `Active (${act.length})` }, { v: 'past', label: `Past (${past.length})` }]} value={tab} onChange={setTab} />
        {!list.length && <Empty icon="receipt" title={tab === 'active' ? 'No active orders' : 'No past orders'} text="Your food orders show up here." action="Browse food" onAction={() => nav.reset('home')} />}
        {list.map(o => <button key={o.id} type="button" className="card col" style={{ padding: 14, gap: 8, textAlign: 'left' }} onClick={() => nav.go(FINISHED.includes(o.status) ? 'orderdetail' : 'tracking', { order: o.id })} aria-label={`Open order ${o.id}`}>
          <div className="row between"><b>{restOf(o.rest).name}</b><Pill kind={ORDER_STATUS[o.status][1]}>{ORDER_STATUS[o.status][0]}</Pill></div>
          <div className="xs muted">#{o.id} · {ago(o.t0)}</div>
          <div className="sm">{o.items.map(i => `${i.q}× ${i.name}`).join(', ')}</div>
          <div className="row between"><span className="xs muted">{o.rating ? <Stars v={typeof o.rating === 'number' ? o.rating : o.rating.stars} s={12} /> : o.status === 'delivered' ? 'Not rated yet' : ''}</span><b className="num">{naira(o.total)}</b></div>
        </button>)}
      </div>
    </Page>
  );
}

function OrderDetail() {
  const nav = useNav(), s = useStore(), o = s.orders.find(x => x.id === nav.params.order);
  if (!o) return <Page title="Order" back><Empty icon="receipt" title="Order not found" /></Page>;
  const rate = typeof o.rating === 'number' ? { stars: o.rating } : o.rating;
  const receipt = () => saveFile(`receipt-${o.id}.txt`, `FoodVerse receipt ${o.id}\n${restOf(o.rest).name}\n\n` + o.items.map(i => `${i.q} x ${i.name}  ${naira(i.q * i.price)}`).join('\n') + `\n\nSubtotal ${naira(o.sub)}\nDelivery ${naira(o.fee)}\nTip ${naira(o.tip)}\nDiscount -${naira(o.disc)}\nTotal ${naira(o.total)}\nPaid with ${o.pay}\n`, 'Receipt saved');
  return (
    <Page title={`#${o.id}`} sub={restOf(o.rest).name} back>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card row between" style={{ padding: 14 }}><Pill kind={ORDER_STATUS[o.status][1]}>{ORDER_STATUS[o.status][0]}</Pill><span className="xs muted">{clock(o.t0)} · {ago(o.t0)}</span></div>
        <div className="card" style={{ padding: 16 }}>
          {o.items.map((i, k) => <div key={k} className="row between sm" style={{ padding: '6px 0' }}><span>{i.q}× {i.name}</span><span className="num">{naira(i.q * i.price)}</span></div>)}
          <Divider style={{ margin: '8px 0' }} />
          {[['Subtotal', o.sub], ['Delivery', o.fee], o.tip ? ['Tip', o.tip] : null, o.disc ? ['Promo', -o.disc] : null].filter(Boolean).map(([l, v]) => <div key={l} className="row between sm"><span className="muted">{l}</span><span className="num">{v < 0 ? '-' : ''}{naira(Math.abs(v))}</span></div>)}
          <div className="row between" style={{ marginTop: 8 }}><b>Total</b><b className="num" style={{ fontSize: 17 }}>{naira(o.total)}</b></div>
        </div>
        <div className="card col sm" style={{ padding: 16, gap: 7 }}><div className="row between"><span className="muted">Delivered to</span><b style={{ textAlign: 'right', maxWidth: 220 }}>{o.dropArea}</b></div><div className="row between"><span className="muted">Paid with</span><b>{o.pay}</b></div>{o.allergy && <div className="row between"><span className="muted">Allergy note sent</span><b>{o.allergy}</b></div>}</div>
        {o.status === 'delivered' && (rate ? <div className="card" style={{ padding: 14 }}><div className="row between"><b>Your rating</b><Stars v={rate.stars} /></div>{rate.text && <p className="sm muted" style={{ marginTop: 6 }}>{rate.text}</p>}</div> : <button type="button" className="btn" onClick={() => nav.go('rate', { order: o.id })}><Ic n="star" s={18} />Rate this order</button>)}
        <button type="button" className="btn sec" onClick={() => { A.reorder(o.id); toast('Added to your cart'); nav.reset('cart'); }}><Ic n="refresh" s={18} />Order again</button>
        <div className="row" style={{ gap: 8 }}><button type="button" className="btn sec sm" style={{ flex: 1 }} onClick={receipt}><Ic n="download" s={16} />Receipt</button><button type="button" className="btn sec sm" style={{ flex: 1 }} onClick={() => nav.go('help')}><Ic n="help" s={16} />Get help</button></div>
      </div>
    </Page>
  );
}

const TAGS = ['Tasty', 'Hot on arrival', 'Allergy note respected', 'Good portion', 'Fast delivery'];
function Rate() {
  const nav = useNav(), s = useStore(), o = s.orders.find(x => x.id === nav.params.order);
  const [stars, setStars] = useState(0), [tags, setTags] = useState([]), [text, setText] = useState('');
  if (!o) return <Page title="Rate" back><Empty icon="star" title="Nothing to rate" /></Page>;
  const submit = () => { A.rateOrder(o.id, { stars, text: [tags.join(', '), text.trim()].filter(Boolean).join('. ') }); toast('Thanks for your rating'); nav.replace('orderdetail', { order: o.id }); };
  return (
    <Page title="Rate your order" back footer={<button type="button" className="btn" disabled={!stars} onClick={submit}>Submit rating</button>}>
      <div className="pad col" style={{ gap: 16, alignItems: 'center', textAlign: 'center' }}>
        <div><h2 className="d">{restOf(o.rest).name}</h2><div className="sm muted">#{o.id}</div></div>
        <StarInput value={stars} onChange={setStars} />
        <div className="row" style={{ flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>{TAGS.map(x => <Chip key={x} on={tags.includes(x)} onClick={() => setTags(tags.includes(x) ? tags.filter(y => y !== x) : [...tags, x])}>{x}</Chip>)}</div>
        <div style={{ width: '100%' }}><Text value={text} onChange={setText} rows={4} placeholder="Anything else?" label="Comment" /></div>
      </div>
    </Page>
  );
}

/* ---------------- profile ---------------- */
function Profile() {
  const nav = useNav(), s = useStore(), u = s.user, [ed, setEd] = useState(false), [out, setOut] = useState(false);
  const [name, setName] = useState(u.name), [phone, setPhone] = useState(u.phone), [err, setErr] = useState({});
  const init = u.name.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase();
  const orders = myOrders(s).filter(o => o.status === 'delivered').length;
  const save = () => { const e = {}; if (name.trim().length < 2) e.name = 'Enter your name.'; if (!/^\+?[0-9 ]{10,16}$/.test(phone.trim())) e.phone = 'Enter a valid phone number.'; setErr(e); if (Object.keys(e).length) return; A.updateUser({ name: name.trim(), phone: phone.trim() }); setEd(false); toast('Profile updated'); };
  return (
    <Page title="Profile" right={<button type="button" className="iconbtn" aria-label="Notifications" onClick={() => nav.go('notifications')}><Ic n="bell" /></button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card row" style={{ padding: 16, gap: 14 }}><Avatar init={init} hue={152} s={58} /><div className="grow" style={{ minWidth: 0 }}><b style={{ fontSize: 17 }}>{u.name}</b><div className="xs muted">{u.email}</div><div className="xs muted">{u.phone}</div></div><button type="button" className="iconbtn" aria-label="Edit profile" onClick={() => { setName(u.name); setPhone(u.phone); setErr({}); setEd(true); }}><Ic n="pencil" s={18} /></button></div>
        <div className="row" style={{ gap: 8 }}><Stat v={orders} l="Orders" /><Stat v={u.favourites.length} l="Favourites" /><Stat v={s.bookings.filter(b => b.mine).length} l="Chef bookings" /></div>
        <div className="card" style={{ padding: 16 }}>
          <div className="row between"><b style={{ fontFamily: FD, fontSize: 17 }}>My food profile</b><button type="button" className="link" onClick={() => nav.go('prefs')}>Edit</button></div>
          <div className="xs muted" style={{ margin: '10px 0 6px', fontWeight: 600 }}>Allergies</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{u.allergens.length ? u.allergens.map(a => <Pill key={a} kind="danger" icon="alert">{a}{u.severity && u.severity[a] === 'severe' ? ' (severe)' : ''}</Pill>) : <span className="sm muted">None listed</span>}</div>
          <div className="xs muted" style={{ margin: '12px 0 6px', fontWeight: 600 }}>Goals</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{u.goals.length ? u.goals.map(g => <Pill key={g} kind="ok">{g}</Pill>) : <span className="sm muted">None set</span>}</div>
        </div>
        <List>
          <ListRow icon="heart" title="Favourites" sub={`${u.favourites.length} saved`} onClick={() => nav.go('favourites')} />
          <ListRow icon="pin" title="Addresses" sub={`${u.addresses.length} saved`} onClick={() => nav.go('addresses')} />
          <ListRow icon="wallet" title="Payment methods" sub={`${u.payments.length} saved`} onClick={() => nav.go('payments')} />
          <ListRow icon="contract" title="Chef-hire rulebook" sub="Rules applied to every booking" onClick={() => nav.go('rulebook')} />
        </List>
        <List><ListRow icon="gear" title="Settings" onClick={() => nav.go('settings')} /><ListRow icon="help" title="Help and support" onClick={() => nav.go('help')} /></List>
        <List><ListRow icon="out" title="Sign out" danger chevron={false} onClick={() => setOut(true)} /></List>
      </div>
      {ed && <Sheet close={() => setEd(false)} label="Edit profile"><h2 className="d" style={{ marginBottom: 10 }}>Edit profile</h2><div className="col" style={{ gap: 12 }}><Field label="Full name" error={err.name}><TextInput value={name} onChange={e => setName(e.target.value)} aria-label="Full name" /></Field><Field label="Phone" error={err.phone}><TextInput type="tel" value={phone} onChange={e => setPhone(e.target.value)} aria-label="Phone" /></Field></div><button type="button" className="btn" style={{ marginTop: 14 }} onClick={save}>Save</button></Sheet>}
      {out && <Confirm title="Sign out?" text="You can sign back in any time." confirm="Sign out" onConfirm={() => A.logout()} onClose={() => setOut(false)} />}
    </Page>
  );
}

function Prefs() {
  const nav = useNav(), s = useStore(), u = s.user;
  const [al, setAl] = useState(u.allergens), [sev, setSev] = useState({ ...u.severity }), [goals, setGoals] = useState(u.goals), [hh, setHh] = useState(u.household || ''), [likes, setLikes] = useState(u.likes || ''), [dis, setDis] = useState(u.dislikes || ''), [learn, setLearn] = useState(!!u.learning);
  const toggle = a => setAl(al.includes(a) ? al.filter(x => x !== a) : [...al, a]);
  const goalNames = GOALS.map(g => g[0]);
  const toggleGoal = g => setGoals(g === 'No preference' ? [] : goals.includes(g) ? goals.filter(x => x !== g) : [...goals, g]);
  const save = () => { const sv = Object.fromEntries(al.map(a => [a, sev[a] || 'severe'])); A.setAllergens(al, sv); A.updateUser({ goals, household: hh.trim(), likes: likes.trim(), dislikes: dis.trim(), learning: learn }); toast('Preferences saved'); nav.back(); };
  return (
    <Page title="Food preferences" back footer={<button type="button" className="btn" onClick={save}>Save preferences</button>}>
      <div className="pad col" style={{ gap: 16 }}>
        <Field label="Allergies" hint="Flagged in red everywhere, and sent to restaurants and chefs."><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{ALLERGENS.map(a => <Chip key={a} warn on={al.includes(a)} onClick={() => toggle(a)}>{a}</Chip>)}</div></Field>
        {al.map(a => <div key={a} className="row between"><b>{a}</b><Seg style={{ width: 210 }} options={[{ v: 'severe', label: 'Severe' }, { v: 'sensitive', label: 'Sensitivity' }]} value={sev[a] || 'severe'} onChange={v => setSev({ ...sev, [a]: v })} /></div>)}
        <Field label="Goals"><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{goalNames.map(g => <Chip key={g} on={g === 'No preference' ? !goals.length : goals.includes(g)} onClick={() => toggleGoal(g)}>{g}</Chip>)}</div></Field>
        <Field label="Household"><TextInput value={hh} onChange={e => setHh(e.target.value)} placeholder="2 adults, 1 child" aria-label="Household" /></Field>
        <Field label="Likes"><TextInput value={likes} onChange={e => setLikes(e.target.value)} aria-label="Likes" /></Field>
        <Field label="Dislikes"><TextInput value={dis} onChange={e => setDis(e.target.value)} aria-label="Dislikes" /></Field>
        <div className="card row" style={{ padding: 14, gap: 12 }}><div className="grow"><b>Learn from my orders</b><div className="xs muted">Improves your match scores over time.</div></div><Toggle on={learn} set={setLearn} label="Learn from my orders" /></div>
      </div>
    </Page>
  );
}

/* ---------------- addresses ---------------- */
function Addresses() {
  const s = useStore(), list = s.user.addresses, [ed, setEd] = useState(null), [rm, setRm] = useState(null);
  const [f, setF] = useState({ label: '', line: '', notes: '', def: false }), [err, setErr] = useState({});
  const open = a => { setF(a ? { label: a.label, line: a.line, notes: a.notes || '', def: !!a.def } : { label: '', line: '', notes: '', def: !list.length }); setErr({}); setEd(a || {}); };
  const save = () => { const e = {}; if (!f.label.trim()) e.label = 'Name this place, like Home.'; if (f.line.trim().length < 10) e.line = 'Enter the full street address.'; setErr(e); if (Object.keys(e).length) return; const v = { label: f.label.trim(), line: f.line.trim(), notes: f.notes.trim(), def: f.def }; if (ed.id) A.updateAddress(ed.id, v); else A.addAddress(v); setEd(null); toast(ed.id ? 'Address updated' : 'Address added'); };
  return (
    <Page title="Addresses" back right={<button type="button" className="iconbtn" aria-label="Add address" onClick={() => open(null)}><Ic n="plus" /></button>}>
      <div className="pad col" style={{ gap: 12 }}>
        {!list.length && <Empty icon="pin" title="No addresses" text="Add where we should deliver." action="Add address" onAction={() => open(null)} />}
        {list.map(a => <div key={a.id} className="card col" style={{ padding: 14, gap: 8 }}>
          <div className="row between"><b>{a.label}</b>{a.def ? <Pill kind="ok">Default</Pill> : <button type="button" className="link xs" onClick={() => { A.updateAddress(a.id, { def: true }); toast('Default address changed'); }}>Make default</button>}</div>
          <div className="sm muted">{a.line}</div>{a.notes && <div className="xs faint">{a.notes}</div>}
          <div className="row" style={{ gap: 8 }}><button type="button" className="btn sec sm" onClick={() => open(a)}>Edit</button><button type="button" className="btn sm danger" onClick={() => setRm(a)}>Delete</button></div>
        </div>)}
      </div>
      {ed && <Sheet close={() => setEd(null)} tall label="Address"><h2 className="d" style={{ marginBottom: 10 }}>{ed.id ? 'Edit address' : 'New address'}</h2><div className="col" style={{ gap: 12 }}>
        <Field label="Label" error={err.label}><TextInput value={f.label} onChange={e => setF({ ...f, label: e.target.value })} placeholder="Home" aria-label="Label" /></Field>
        <Field label="Street address" error={err.line}><TextInput value={f.line} onChange={e => setF({ ...f, line: e.target.value })} placeholder="12 Adeola Odeku Street, Victoria Island, Lagos" aria-label="Street address" /></Field>
        <Field label="Delivery notes"><TextInput value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} placeholder="Gate code, landmarks" aria-label="Delivery notes" /></Field>
        <div className="row between"><span>Use as default</span><Toggle on={f.def} set={v => setF({ ...f, def: v })} label="Use as default" /></div></div><button type="button" className="btn" style={{ marginTop: 14 }} onClick={save}>Save address</button></Sheet>}
      {rm && <Confirm title={`Delete ${rm.label}?`} text="Chef bookings that use it keep working." confirm="Delete" danger onConfirm={() => { const rest = list.filter(x => x.id !== rm.id); A.removeAddress(rm.id); if (rm.def && rest[0]) A.updateAddress(rest[0].id, { def: true }); setRm(null); toast('Address deleted'); }} onClose={() => setRm(null)} />}
    </Page>
  );
}

/* ---------------- payments ---------------- */
const brand = n => (/^4/.test(n) ? 'Visa' : /^(5[1-5]|2[2-7])/.test(n) ? 'Mastercard' : /^5[0-9]{3}|^6/.test(n) ? 'Verve' : 'Card');
function Payments() {
  const s = useStore(), list = s.user.payments, [add, setAdd] = useState(false), [rm, setRm] = useState(null);
  const [num, setNum] = useState(''), [exp, setExp] = useState(''), [nm, setNm] = useState(''), [err, setErr] = useState({});
  const fmtNum = v => v.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
  const fmtExp = v => { const d = v.replace(/\D/g, '').slice(0, 4); return d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; };
  const save = () => {
    const e = {}, d = num.replace(/\D/g, '');
    if (!luhn(d)) e.num = 'That card number is not valid.';
    const m = exp.match(/^(\d\d)\/(\d\d)$/); const now = new Date(); if (!m || +m[1] < 1 || +m[1] > 12 || (2000 + +m[2]) * 12 + +m[1] < now.getFullYear() * 12 + now.getMonth() + 1) e.exp = 'Enter a future date as MM/YY.';
    if (nm.trim().length < 3) e.nm = 'Enter the name on the card.';
    setErr(e); if (Object.keys(e).length) return;
    const b = brand(d); A.addPayment({ kind: 'card', brand: b, last4: d.slice(-4), exp, label: `${b} ending ${d.slice(-4)}`, sub: nm.trim(), def: !list.some(p => p.def) });
    setAdd(false); setNum(''); setExp(''); setNm(''); toast('Card added');
  };
  return (
    <Page title="Payment methods" back right={<button type="button" className="iconbtn" aria-label="Add card" onClick={() => { setErr({}); setAdd(true); }}><Ic n="plus" /></button>}>
      <div className="pad col" style={{ gap: 12 }}>
        {!list.length && <Empty icon="wallet" title="No payment methods" action="Add a card" onAction={() => setAdd(true)} />}
        {list.map(p => <div key={p.id} className="card row" style={{ padding: 14, gap: 12 }}>
          <div className="ico-tile"><Ic n={p.kind === 'card' ? 'wallet' : p.kind === 'ussd' ? 'phone' : 'bank'} s={19} /></div>
          <div className="grow"><b>{p.label}</b><div className="xs muted">{p.sub}{p.exp ? ` · expires ${p.exp}` : ''}</div></div>
          <div className="col" style={{ alignItems: 'flex-end', gap: 4 }}>{p.def ? <Pill kind="ok">Default</Pill> : <button type="button" className="link xs" onClick={() => { A.setDefaultPayment(p.id); toast('Default payment changed'); }}>Make default</button>}{p.kind === 'card' && <button type="button" className="xs" style={{ color: 'var(--danger)', fontWeight: 600 }} onClick={() => setRm(p)}>Remove</button>}</div>
        </div>)}
        <Banner kind="info" icon="lock">Card details are never stored in full. This prototype keeps only the last four digits.</Banner>
      </div>
      {add && <Sheet close={() => setAdd(false)} tall label="Add card"><h2 className="d" style={{ marginBottom: 10 }}>Add a card</h2><div className="col" style={{ gap: 12 }}>
        <Field label="Card number" error={err.num}><TextInput inputMode="numeric" value={num} onChange={e => setNum(fmtNum(e.target.value))} placeholder="4242 4242 4242 4242" aria-label="Card number" /></Field>
        <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}><div className="grow"><Field label="Expiry" error={err.exp}><TextInput inputMode="numeric" value={exp} onChange={e => setExp(fmtExp(e.target.value))} placeholder="MM/YY" aria-label="Expiry" /></Field></div></div>
        <Field label="Name on card" error={err.nm}><TextInput value={nm} onChange={e => setNm(e.target.value)} aria-label="Name on card" /></Field></div><button type="button" className="btn" style={{ marginTop: 14 }} onClick={save}>Add card</button></Sheet>}
      {rm && <Confirm title={`Remove ${rm.label}?`} confirm="Remove" danger onConfirm={() => { A.removePayment(rm.id); setRm(null); toast('Card removed'); }} onClose={() => setRm(null)} />}
    </Page>
  );
}

function Favourites() {
  const nav = useNav(), s = useStore(), list = s.user.favourites.map(id => s.menu.find(d => d.id === id)).filter(Boolean);
  return (
    <Page title="Favourites" back>
      <div className="pad col" style={{ gap: 10 }}>
        {!list.length && <Empty icon="heart" title="No favourites yet" text="Tap the heart on any dish to save it." action="Browse food" onAction={() => nav.reset('home')} />}
        {list.map(d => <DishRow key={d.id} d={d} s={s} />)}
      </div>
    </Page>
  );
}

/* ---------------- settings ---------------- */
function Settings() {
  const nav = useNav(), s = useStore(), u = s.user, n = u.notif || { orders: true, safety: true, offers: false };
  const [pw, setPw] = useState(false), [del, setDel] = useState(false), [o, setO] = useState(''), [nw, setNw] = useState(''), [err, setErr] = useState('');
  const set = (k, v) => A.updateUser({ notif: { ...n, [k]: v } });
  const change = () => { const r = A.changePassword(o, nw); if (r.error) return setErr(r.error); setPw(false); setO(''); setNw(''); setErr(''); toast('Password changed'); };
  return (
    <Page title="Settings" back>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card" style={{ padding: '6px 16px' }}>
          {[['orders', 'Order updates', 'Accepted, on the way, delivered'], ['safety', 'Safety alerts', 'Allergen warnings and chef contract steps'], ['offers', 'Offers and tips', 'Promo codes and new restaurants']].map(([k, t, d], i) => <div key={k} className="row" style={{ gap: 12, padding: '12px 0', borderTop: i ? '1px solid var(--line)' : 0 }}><div className="grow"><b className="sm">{t}</b><div className="xs muted">{d}</div></div><Toggle on={n[k]} set={v => set(k, v)} label={t} /></div>)}
        </div>
        <List><ListRow icon="lock" title="Change password" onClick={() => { setErr(''); setPw(true); }} /><ListRow icon="contract" title="Chef-hire rulebook" onClick={() => nav.go('rulebook')} /></List>
        <List><ListRow icon="trash" title="Delete account" danger chevron={false} onClick={() => setDel(true)} /></List>
        <div className="xs faint" style={{ textAlign: 'center' }}>FoodVerse working prototype</div>
      </div>
      {pw && <Sheet close={() => setPw(false)} label="Change password"><h2 className="d" style={{ marginBottom: 10 }}>Change password</h2><div className="col" style={{ gap: 12 }}><Field label="Current password"><PasswordInput value={o} onChange={e => { setO(e.target.value); setErr(''); }} aria-label="Current password" /></Field><Field label="New password" hint="At least 8 characters" error={err}><PasswordInput value={nw} onChange={e => { setNw(e.target.value); setErr(''); }} aria-label="New password" /></Field></div><button type="button" className="btn" style={{ marginTop: 14 }} disabled={!o || !nw} onClick={change}>Update password</button></Sheet>}
      {del && <Confirm title="Delete your account?" text="Your profile, saved addresses and rulebook are removed. This cannot be undone." confirm="Delete account" danger onConfirm={() => { A.deleteAccount(); toast('Account deleted'); }} onClose={() => setDel(false)} />}
    </Page>
  );
}

export const ACCOUNT_SCREENS = { orders: Orders, orderdetail: OrderDetail, rate: Rate, profile: Profile, prefs: Prefs, addresses: Addresses, payments: Payments, favourites: Favourites, settings: Settings };
export const ACCOUNT_MENU = [['orders', 'Orders'], ['orderdetail', 'Order detail', s => ({ order: (myOrders(s).find(o => FINISHED.includes(o.status)) || {}).id })], ['rate', 'Rate an order', s => ({ order: (myOrders(s).find(o => o.status === 'delivered') || {}).id })], ['profile', 'Profile'], ['prefs', 'Food preferences'], ['addresses', 'Addresses'], ['payments', 'Payment methods'], ['favourites', 'Favourites'], ['settings', 'Settings']];
export const ACCOUNT_NOTES = {
  orders: ['Active and past orders, with a switch to chef bookings.'],
  orderdetail: ['Itemised receipt, reorder in one tap, downloadable receipt and a route to help.'],
  rate: ['Stars plus quick tags. Ratings feed restaurant reviews.'],
  profile: ['Your food profile (allergies and goals) is visible at a glance and drives every match score.'],
  prefs: ['Allergies carry a severity. Severe ones become MUST FOLLOW clauses when you hire a chef.'],
  addresses: ['Add, edit, delete and set a default. Validation on required fields.'],
  payments: ['Card numbers are checked with the Luhn algorithm and expiry dates must be in the future.'],
  favourites: ['Saved dishes keep their allergen flags.'],
  settings: ['Notification preferences, password change and account deletion with confirmation.'],
};
