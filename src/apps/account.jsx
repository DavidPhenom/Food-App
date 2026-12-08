import { payCode } from './admin/data';
import { CONSENT } from '../data/csrm';
import { useNow } from '../core/now';
import { StorageCard } from '../core/storage';
import { toSignup } from './auth';
import { Wallet } from './walletui';
import { TwoStepBox } from './admin/security';
import React, { useState, useEffect } from 'react';
import { useStore, A, restOf, myOrders, ASPECTS } from '../store';
import { ALLERGENS, GOALS } from '../data/seed';
import { playAlert } from '../core/attention';
import { enablePush, disablePush } from '../core/push';
import { connectAccount, disconnectAccount, liveOn } from '../core/live';
import * as PF from '../data/profiles';
import { Page, Pill, Chip, Toggle, Seg, Field, TextInput, PasswordInput, Section, Empty, ListRow, List, Banner, Divider, Progress, SearchPick, Sheet, Confirm, Stars, StarInput, Ic, Avatar, useNav, toast, naira, saveFile, copyText, AllergenChips } from '../core/ui';
import { ago, clock, luhn, CURRENCIES, BANKS_NG, pl } from '../core/format';
import { useVoice } from '../core/access';
import { ThemeSheet, themeOf, AppearanceRow } from '../core/themes';
import { InstallCard } from '../core/pwaui';
import { BiometricBox } from './biometricbox';
import { FD, Text, DishRow, ORDER_STATUS, FINISHED } from './foodkit';

const Stat = ({ v, l }) => <div className="card grow" style={{ padding: '12px 10px', textAlign: 'center' }}><div className="num" style={{ fontWeight: 800, fontSize: 19 }}>{v}</div><div className="xs muted">{l}</div></div>;

/* ---------------- orders ---------------- */
function Orders() {
  useNow();
  const nav = useNav(), s = useStore(), [tab, setTab] = useState('active');
  const all = myOrders(s), act = all.filter(o => !FINISHED.includes(o.status)), past = all.filter(o => FINISHED.includes(o.status));
  const list = tab === 'active' ? act : past;
  if (s.session.guest) return <Page title="Orders"><Empty icon="receipt" title="Your orders live in your account" text="Create a free account when you are ready to order. Your cart is kept." action="Create account" onAction={toSignup} /></Page>;
  return (
    <Page title="Orders">
      <div className="pad col" style={{ gap: 12 }}>
        <Seg options={[{ v: 'orders', label: 'Food' }, { v: 'bookings', label: 'Chefs' }, { v: 'caterings', label: 'Catering' }]} value="orders" onChange={v => v !== 'orders' && nav.reset(v)} />
        <Seg options={[{ v: 'active', label: `Active (${act.length})` }, { v: 'past', label: `Past (${past.length})` }]} value={tab} onChange={setTab} />
        {!list.length && <Empty icon="receipt" title={tab === 'active' ? 'No active orders' : 'No past orders'} text="Your food orders show up here." action="Browse food" onAction={() => nav.reset('home')} />}
        {list.map(o => <button key={o.id} type="button" className="card col" style={{ padding: 14, gap: 8, textAlign: 'left' }} onClick={() => nav.go(FINISHED.includes(o.status) ? 'orderdetail' : 'tracking', { order: o.id })} aria-label={`Open order ${o.id}`}>
          <div className="row between"><b>{restOf(o.rest).name}</b><span className="row" style={{ gap: 6 }}>{o.notSent && <Pill kind="warn">Not sent</Pill>}<Pill kind={ORDER_STATUS[o.status][1]}>{ORDER_STATUS[o.status][0]}</Pill></span></div>
          <div className="xs muted">#{o.id} · {ago(o.t0)}</div>
          <div className="sm">{o.items.map(i => `${i.q}× ${i.name}`).join(', ')}</div>
          <div className="row between"><span className="xs muted">{o.rating ? <Stars v={typeof o.rating === 'number' ? o.rating : o.rating.stars} s={12} /> : o.status === 'delivered' ? 'Not rated yet' : ''}</span><b className="num">{naira(o.total)}</b></div>
        </button>)}
      </div>
    </Page>
  );
}

function OrderDetail() {
  useNow();
  const nav = useNav(), s = useStore(), o = s.orders.find(x => x.id === nav.params.order);
  if (!o) return <Page title="Order" back><Empty icon="receipt" title="Order not found" /></Page>;
  const rate = typeof o.rating === 'number' ? { stars: o.rating } : o.rating;
  const receipt = () => saveFile(`receipt-${o.id}.txt`, `FoodVerse receipt ${o.id}\nPayment code ${payCode(s, o.id)}\n${restOf(o.rest).name}\n\n` + o.items.map(i => `${i.q} x ${i.name}  ${naira(i.q * i.price)}`).join('\n') + `\n\nSubtotal ${naira(o.sub)}\nDelivery ${naira(o.fee)}\nTip ${naira(o.tip)}\nDiscount -${naira(o.disc)}\nTotal ${naira(o.total)}\nPaid with ${o.pay}\n`, 'Receipt saved');
  return (
    <Page title={`#${o.id}`} sub={restOf(o.rest).name} back>
      <div className="pad col" style={{ gap: 14 }}>
        {payCode(s, o.id) && <div className="xs muted">Payment code <b className="num">{payCode(s, o.id)}</b></div>}
        <div className="card row between" style={{ padding: 14 }}><Pill kind={ORDER_STATUS[o.status][1]}>{ORDER_STATUS[o.status][0]}</Pill><span className="xs muted">{clock(o.t0)} · {ago(o.t0)}</span></div>
        <div className="card" style={{ padding: 16 }}>
          {o.items.map((i, k) => <div key={k} className="row between sm" style={{ padding: '6px 0' }}><span>{i.q}× {i.name}</span><span className="num">{naira(i.q * i.price)}</span></div>)}
          <Divider style={{ margin: '8px 0' }} />
          {[['Subtotal', o.sub], ['Delivery', o.fee], o.tip ? ['Tip', o.tip] : null, o.disc ? ['Promo', -o.disc] : null].filter(Boolean).map(([l, v]) => <div key={l} className="row between sm"><span className="muted">{l}</span><span className="num">{v < 0 ? '-' : ''}{naira(Math.abs(v))}</span></div>)}
          <div className="row between" style={{ marginTop: 8 }}><b>Total</b><b className="num" style={{ fontSize: 17 }}>{naira(o.total)}</b></div>
        </div>
        <div className="card col sm" style={{ padding: 16, gap: 7 }}><div className="row between"><span className="muted">Delivered to</span><b style={{ textAlign: 'right', maxWidth: 220 }}>{o.dropArea}</b></div><div className="row between"><span className="muted">Paid with</span><b>{o.pay}</b></div>{o.allergy && <div className="row between"><span className="muted">Allergy note sent</span><b>{o.allergy}</b></div>}</div>
        {o.status === 'delivered' && (rate ? <div className="card col" style={{ padding: 14, gap: 8 }}><div className="row between"><b>Restaurant</b><Stars v={rate.stars} /></div>{rate.text && <p className="sm muted">{rate.text}</p>}{rate.aspects && Object.keys(rate.aspects).length > 0 && <div className="xs muted">{ASPECTS.filter(([k]) => rate.aspects[k]).map(([k, l]) => l + ' ' + rate.aspects[k] + '/5').join(' · ')}</div>}{rate.reply && <div className="card" style={{ padding: 10 }}><b className="xs">Restaurant reply</b><p className="sm muted">{rate.reply.text}</p></div>}{rate.courier && <div className="row between"><b>Courier</b><Stars v={rate.courier.stars} /></div>}{rate.courier && rate.courier.text && <p className="sm muted">{rate.courier.text}</p>}{rate.platform && <div className="row between"><b>FoodVerse</b><Stars v={rate.platform.stars} /></div>}{rate.platform && rate.platform.text && <p className="sm muted">{rate.platform.text}</p>}</div> : <button type="button" className="btn" onClick={() => nav.go('rate', { order: o.id })}><Ic n="star" s={18} />Rate this order</button>)}
        <button type="button" className="btn sec" onClick={() => { A.reorder(o.id); toast('Added to your cart'); nav.reset('cart'); }}><Ic n="refresh" s={18} />Order again</button>
        <div className="row" style={{ gap: 8 }}><button type="button" className="btn sec sm" style={{ flex: 1 }} onClick={receipt}><Ic n="download" s={16} />Receipt</button><button type="button" className="btn sec sm" style={{ flex: 1 }} onClick={() => nav.go('help')}><Ic n="help" s={16} />Get help</button></div>
      </div>
    </Page>
  );
}

const TAGS = ['Tasty', 'Hot on arrival', 'Allergy note respected', 'Good portion'];
const CTAGS = ['Polite', 'On time', 'Careful with the food', 'Easy to find me'];
const PTAGS = ['Easy to order', 'Fair price and fees', 'Support helped', 'Tracking was accurate'];
function Rate() {
  const nav = useNav(), s = useStore(), o = s.orders.find(x => x.id === nav.params.order);
  const [asp, setAsp] = useState({}), [r, setR] = useState({ kit: { stars: 0, tags: [], text: '' }, cou: { stars: 0, tags: [], text: '' }, app: { stars: 0, tags: [], text: '' } });
  if (!o) return <Page title="Rate" back><Empty icon="star" title="Nothing to rate" /></Page>;
  const up = (k, patch) => setR(x => ({ ...x, [k]: { ...x[k], ...patch } }));
  const pack = x => ({ stars: x.stars, text: [x.tags.join(', '), x.text.trim()].filter(Boolean).join('. ') });
  const submit = () => { A.rateOrder(o.id, { aspects: asp, ...pack(r.kit), ...(r.cou.stars ? { courier: pack(r.cou) } : {}), ...(r.app.stars ? { platform: pack(r.app) } : {}) }); toast('Thanks for your ratings'); nav.replace('orderdetail', { order: o.id }); };
  const block = ({ k, title, sub, tags, ph }) => (<div className="card col" style={{ padding: 16, gap: 12, alignItems: 'center', textAlign: 'center', width: '100%' }}>
    <div><b className="d" style={{ fontSize: 17 }}>{title}</b><div className="sm muted">{sub}</div></div>
    <StarInput value={r[k].stars} onChange={v => up(k, { stars: v })} />
    {r[k].stars > 0 && <><div className="row" style={{ flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>{tags.map(x => <Chip key={x} on={r[k].tags.includes(x)} onClick={() => up(k, { tags: r[k].tags.includes(x) ? r[k].tags.filter(y => y !== x) : [...r[k].tags, x] })}>{x}</Chip>)}</div>
      <div style={{ width: '100%' }}><Text value={r[k].text} onChange={v => up(k, { text: v })} rows={3} placeholder={ph} label={title + ' comment'} /></div></>}
  </div>);
  return (
    <Page title="Rate your order" back footer={<button type="button" className="btn" disabled={!r.kit.stars} onClick={submit}>Submit ratings</button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="muted sm" style={{ textAlign: 'center' }}>#{o.id}. Rate each part separately. Only the restaurant rating is required.</div>
        {block({ k: "kit", title: restOf(o.rest).name, sub: "The food and the kitchen", tags: TAGS, ph: "Anything else about the food?" })}
        {r.kit.stars > 0 && <div className="card col" style={{ padding: 14, gap: 8 }}><b className="sm">Optional: rate parts of this order</b>{ASPECTS.map(([k, l]) => <label key={k} className="row between sm">{l}<select aria-label={l} value={asp[k] || ''} onChange={e => setAsp({ ...asp, [k]: e.target.value ? Number(e.target.value) : undefined })} style={{ padding: 6, borderRadius: 8 }}><option value="">Skip</option>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} of 5</option>)}</select></label>)}</div>}
        {o.courier ? block({ k: "cou", title: o.courier.name, sub: "Your courier", tags: CTAGS, ph: "Anything about the delivery?" }) : null}
        {block({ k: "app", title: "FoodVerse", sub: "The app, price, fees and support", tags: PTAGS, ph: "How can we do better?" })}
      </div>
    </Page>
  );
}

/* ---------------- profile ---------------- */
function ProfileStrength({ u, nav }) {
  const sev = u.severity || {}, p = u.prefs || {};
  const checks = [
    ['Add your allergies', 'Dishes with them are flagged on every screen.', (u.allergens || []).length > 0, 'prefs'],
    ['Say how severe each allergy is', 'Severe ones get the strongest warning.', (u.allergens || []).length > 0 && u.allergens.every(a => sev[a]), 'prefs'],
    ['Pick your goals', 'Match scores and picks use them.', (u.goals || []).length > 0, 'prefs'],
    ['Add taste and budget', 'Spice, household size and budget sharpen picks.', !!(p.spice && p.budget), 'prefs'],
    ['Add gate or landmark notes to an address', 'Couriers find you faster.', (u.addresses || []).some(a => a.notes), 'addresses'],
    ['Add a payment method', 'Checkout takes one tap.', (u.payments || []).length > 0, 'payments'],
    ['Save a favourite dish', 'Quick reorder from Favourites.', (u.favourites || []).length > 0, 'favourites'],
  ], done = checks.filter(x => x[2]).length, todo = checks.filter(x => !x[2]), pct = Math.round(done / checks.length * 100);
  return (
    <div className="card" style={{ padding: 16 }}>
      <div className="row between"><b style={{ fontFamily: FD, fontSize: 17 }}>Profile strength</b><span className="num" style={{ fontWeight: 800, color: pct === 100 ? 'var(--ok)' : 'var(--brand2)' }}>{pct}%</span></div>
      <Progress v={pct / 100} style={{ margin: '10px 0' }} />
      {!todo.length ? <div className="sm muted">Your profile is complete. Picks and warnings are as accurate as they can be.</div> : <div className="col" style={{ gap: 2 }}>
        <div className="xs muted" style={{ fontWeight: 600, marginBottom: 4 }}>Possible improvements</div>
        {todo.slice(0, 3).map(([t, d, , to]) => <button key={t} type="button" className="row" style={{ gap: 10, padding: '8px 0', textAlign: 'left' }} onClick={() => nav.go(to)}><div className="ico-tile" style={{ width: 34, height: 34 }}><Ic n="plus" s={16} w={2.4} /></div><div className="grow"><b className="sm">{t}</b><div className="xs muted">{d}</div></div><Ic n="right" s={16} c="var(--ink3)" /></button>)}
        {todo.length > 3 && <div className="xs muted">+{todo.length - 3} more after these</div>}
      </div>}
    </div>
  );
}
function Profile() {
  const nav = useNav(), s = useStore(), u = s.user, [ed, setEd] = useState(false), [out, setOut] = useState(false), [pf, setPf] = useState(null);
  const [name, setName] = useState(u.name), [phone, setPhone] = useState(u.phone), [err, setErr] = useState({});
  const init = u.name.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase();
  const orders = myOrders(s).filter(o => o.status === 'delivered').length;
  const save = () => { const e = {}; if (name.trim().length < 2) e.name = 'Enter your name.'; if (!/^\+?[0-9 ]{10,16}$/.test(phone.trim())) e.phone = 'Enter a valid phone number.'; setErr(e); if (Object.keys(e).length) return; A.updateUser({ name: name.trim(), phone: phone.trim() }); setEd(false); toast('Profile updated'); };
  if (s.session.guest) return <Page title="Profile"><div className="pad col" style={{ gap: 14 }}><Empty icon="user" title="You are browsing as a guest" text="Create a free account to order, save allergies and addresses, and track deliveries." action="Create account" onAction={toSignup} /><button type="button" className="btn ghost" onClick={() => A.logout()}>Back to start</button></div></Page>;
  return (
    <Page title="Profile" right={<button type="button" className="iconbtn" aria-label="Notifications" onClick={() => nav.go('notifications')}><Ic n="bell" /></button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card row" style={{ padding: 16, gap: 14 }}><Avatar init={init} hue={152} s={58} /><div className="grow" style={{ minWidth: 0 }}><b style={{ fontSize: 17 }}>{u.name}</b><div className="xs muted">{u.email}</div><div className="xs muted">{u.phone}</div></div><button type="button" className="iconbtn" aria-label="Edit profile" onClick={() => { setName(u.name); setPhone(u.phone); setErr({}); setEd(true); }}><Ic n="pencil" s={18} /></button></div>
        <div className="row" style={{ gap: 8 }}><Stat v={orders} l="Orders" /><Stat v={u.favourites.length} l="Favourites" /><Stat v={s.bookings.filter(b => b.mine).length} l="Chef bookings" /></div>
        <ProfileStrength u={u} nav={nav} />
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
          <ListRow icon="wallet" title="Wallet" sub={naira(A.wallet.me().balance) + ' to spend on food'} onClick={() => nav.go('wallet')} />
          <ListRow icon="wallet" title="Payment methods" sub={`${u.payments.length} saved`} onClick={() => nav.go('payments')} />
          <ListRow icon="heart" title="Food and contact preferences" sub={Object.values(u.prefs || {}).filter(Boolean).length + ' set'} onClick={() => setPf({ ...(u.prefs || {}) })} />
          <ListRow icon="contract" title="Chef-hire rulebook" sub="Rules applied to every booking" onClick={() => nav.go('rulebook')} />
        </List>
        <List><ListRow icon="gear" title="Settings" onClick={() => nav.go('settings')} /><ListRow icon="help" title="Help and support" onClick={() => nav.go('help')} /></List>
        <StorageCard />
        <List><ListRow icon="out" title="Sign out" danger chevron={false} onClick={() => setOut(true)} /></List>
      </div>
      {pf && <Sheet close={() => setPf(null)} tall label="Preferences"><h2 className="d" style={{ marginBottom: 6 }}>Food and contact preferences</h2><p className="sm muted" style={{ marginBottom: 10 }}>Optional. Used only to suggest food and to respect how you want to be contacted. Allergies are set in your profile, not here.</p><div className="col" style={{ gap: 10 }}>
        {PF.PREF_FIELDS.map(([k, l, opts]) => <label key={k} className="col sm" style={{ gap: 4 }}>{l}{opts ? <select value={pf[k] || ''} onChange={e => setPf({ ...pf, [k]: e.target.value })} style={{ padding: 10, borderRadius: 10 }}>{opts.map(o => <option key={o} value={o}>{o || 'No preference'}</option>)}</select> : <input value={pf[k] || ''} maxLength={160} onChange={e => setPf({ ...pf, [k]: e.target.value })} style={{ padding: 10, borderRadius: 10 }} />}</label>)}
        {(() => { const mine = s.orders.filter(o => o.mine); const bb = PF.customerBehaviour(mine.map(o => ({ ...o, cust: 'x' })), 'x', id => (restOf(id) || {}).name); return bb.n ? <div className="card sm" style={{ padding: 12 }}><b>What your orders show</b><div className="xs muted">{bb.n} {pl(bb.n, 'order')} · average basket {bb.avgBasket == null ? '–' : '₦' + bb.avgBasket.toLocaleString()}{bb.enough && bb.favRest ? ' · most ordered from ' + bb.favRest : ''}{bb.enough && bb.peakHour ? ' · usually around ' + bb.peakHour : ''}. Worked out on this device from your own orders.</div></div> : null; })()}
        <button type="button" className="btn" onClick={() => { const r = A.prefs.set(pf); if (r && r.error) toast(r.error, 'error'); else { toast('Preferences saved'); setPf(null); } }}>Save</button></div></Sheet>}
      {ed && <Sheet close={() => setEd(false)} label="Edit profile"><h2 className="d" style={{ marginBottom: 10 }}>Edit profile</h2><div className="col" style={{ gap: 12 }}><Field label="Full name" error={err.name}><TextInput value={name} onChange={e => setName(e.target.value)} aria-label="Full name" /></Field><Field label="Phone" error={err.phone}><TextInput type="tel" value={phone} onChange={e => setPhone(e.target.value)} aria-label="Phone" /></Field></div><button type="button" className="btn" style={{ marginTop: 14 }} onClick={save}>Save</button></Sheet>}
      {out && <Confirm title="Sign out?" text="You can sign back in any time." confirm="Sign out" onConfirm={() => A.logout()} onClose={() => setOut(false)} />}
    </Page>
  );
}

function Prefs() {
  const nav = useNav(), s = useStore(), u = s.user;
  const [al, setAl] = useState(u.allergens), [sev, setSev] = useState({ ...u.severity }), [goals, setGoals] = useState(u.goals), [hh, setHh] = useState(u.household || ''), [likes, setLikes] = useState(u.likes || ''), [dis, setDis] = useState(u.dislikes || ''), [learn, setLearn] = useState(!!u.learning);
  const [sp, setSp] = useState((u.prefs || {}).spice || ''), [bg, setBg] = useState((u.prefs || {}).budget || '');
  const toggle = a => setAl(al.includes(a) ? al.filter(x => x !== a) : [...al, a]);
  const goalNames = GOALS.map(g => g[0]);
  const toggleGoal = g => setGoals(g === 'No preference' ? [] : goals.includes(g) ? goals.filter(x => x !== g) : [...goals, g]);
  const save = () => { const sv = Object.fromEntries(al.map(a => [a, sev[a] || 'severe'])); A.setAllergens(al, sv); A.updateUser({ goals, prefs: { ...(u.prefs || {}), ...(sp ? { spice: sp } : {}), ...(bg ? { budget: bg } : {}) }, household: hh.trim(), likes: likes.trim(), dislikes: dis.trim(), learning: learn }); toast('Preferences saved'); nav.back(); };
  return (
    <Page title="Food preferences" back footer={<button type="button" className="btn" onClick={save}>Save preferences</button>}>
      <div className="pad col" style={{ gap: 16 }}>
        <Field label="Allergies" hint="Flagged in red everywhere, and sent to restaurants and chefs."><AllergenChips list={ALLERGENS} value={al} onToggle={toggle} onAdd={n => setAl([...al, n])} /></Field>
        {al.map(a => <div key={a} className="row between"><b>{a}</b><Seg style={{ width: 210 }} options={[{ v: 'severe', label: 'Severe' }, { v: 'sensitive', label: 'Sensitivity' }]} value={sev[a] || 'severe'} onChange={v => setSev({ ...sev, [a]: v })} /></div>)}
        <Field label="Goals"><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{goalNames.map(g => <Chip key={g} on={g === 'No preference' ? !goals.length : goals.includes(g)} onClick={() => toggleGoal(g)}>{g}</Chip>)}</div></Field>
        <Field label="Your choices about messages and data" hint="Order updates are always sent. Each choice is dated, and you can change it any time.">
          <div className="col" style={{ gap: 8 }}>{CONSENT.map(([k, l, h]) => { const c = ((s.consents || {})[u.name] || {})[k]; return <label key={k} className="row between card" style={{ padding: 10, gap: 10 }}><span><b>{l}</b><div className="sub" style={{ fontSize: 12 }}>{h}{c ? ' Changed ' + new Date(c.at).toLocaleDateString('en-NG') + '.' : ' Not chosen yet.'}</div></span><input type="checkbox" checked={!!(c && c.on)} onChange={e => A.consent.set(k, e.target.checked)} aria-label={l} /></label>; })}</div></Field>
        <Field label="Spice level"><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{['Mild', 'Medium', 'Hot'].map(x => <Chip key={x} on={sp === x} onClick={() => setSp(x)} icon={false}>{x}</Chip>)}</div></Field>
        <Field label="Budget per meal"><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{['Under ₦3,000', '₦3,000–6,000', '₦6,000–10,000', '₦10,000+'].map(x => <Chip key={x} on={bg === x} onClick={() => setBg(x)} icon={false}>{x}</Chip>)}</div></Field>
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
  const [f, setF] = useState({ label: '', line: '', notes: '', def: false }), [err, setErr] = useState({}), [gps, setGps] = useState('');
  const noteVoice = useVoice(t => setF(x => ({ ...x, notes: (x.notes ? x.notes + '. ' : '') + t })));
  const here = () => { setGps(''); if (!navigator.geolocation) { setGps('This browser cannot share a location.'); return; } setGps('Finding you…'); navigator.geolocation.getCurrentPosition(p => { setF(x => ({ ...x, lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) })); setGps('Location saved with this address.'); }, e => setGps(e.code === 1 ? 'Location is blocked. Allow it for this site in your browser settings.' : 'Could not get your location. Try again outside.'), { enableHighAccuracy: true, timeout: 10000 }); };
  const open = a => { setF(a ? { label: a.label, line: a.line, notes: a.notes || '', def: !!a.def, lat: a.lat, lng: a.lng } : { label: '', line: '', notes: '', def: !list.length }); setErr({}); setEd(a || {}); };
  const save = () => { const e = {}; if (!f.label.trim()) e.label = 'Name this place, like Home.'; if (f.line.trim().length < 10) e.line = 'Enter the full street address.'; setErr(e); if (Object.keys(e).length) return; const v = { label: f.label.trim(), line: f.line.trim(), notes: f.notes.trim(), def: f.def, lat: f.lat, lng: f.lng }; if (ed.id) A.updateAddress(ed.id, v); else { const r = A.addAddress(v); if (r && r.error) return toast(r.error, 'error'); } setEd(null); toast(ed.id ? 'Address updated' : 'Address added'); };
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
        <div className="col" style={{ gap: 4 }}><button type="button" className="btn sec sm" onClick={here}>{f.lat != null ? 'Update with my current location' : 'Use my current location'}</button><div className="xs muted" role="status">{gps || (f.lat != null ? 'GPS saved: ' + f.lat + ', ' + f.lng + '. Used for the delivery distance. Stand at the delivery spot when you tap.' : 'Optional. Helps the rider find you and lets us work out the real distance. Stand at the delivery spot when you tap.')}</div>{f.lat != null && <button type="button" className="link xs" onClick={() => { setF({ ...f, lat: undefined, lng: undefined }); setGps('Location removed.'); }}>Remove saved location</button>}</div>
        <Field label="Delivery notes"><TextInput value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} placeholder="Gate code, landmarks" aria-label="Delivery notes" />
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }} role="group" aria-label="Quick delivery notes">{['Call me when you arrive', 'Leave at the gate', 'Knock, do not ring', 'Hand it to the security'].map(t => <button type="button" key={t} className="btn sec sm" style={{ width: 'auto' }} onClick={() => setF(x => ({ ...x, notes: x.notes.includes(t) ? x.notes : (x.notes ? x.notes + '. ' : '') + t }))}>{t}</button>)}{noteVoice.supported && <button type="button" className="btn sec sm" style={{ width: 'auto' }} data-testid="notes-mic" onClick={noteVoice.listening ? noteVoice.stop : noteVoice.start}>{noteVoice.listening ? 'Stop listening' : 'Speak the note'}</button>}</div></Field>
        <div className="row between"><span>Use as default</span><Toggle on={f.def} set={v => setF({ ...f, def: v })} label="Use as default" /></div></div><button type="button" className="btn" style={{ marginTop: 14 }} onClick={save}>Save address</button></Sheet>}
      {rm && <Confirm title={`Delete ${rm.label}?`} text="Chef bookings that use it keep working." confirm="Delete" danger onConfirm={() => { const rest = list.filter(x => x.id !== rm.id); A.removeAddress(rm.id); if (rm.def && rest[0]) A.updateAddress(rest[0].id, { def: true }); setRm(null); toast('Address deleted'); }} onClose={() => setRm(null)} />}
    </Page>
  );
}

/* ---------------- payments ---------------- */
const brand = n => (/^4/.test(n) ? 'Visa' : /^(5[1-5]|2[2-7])/.test(n) ? 'Mastercard' : /^5[0-9]{3}|^6/.test(n) ? 'Verve' : 'Card');
function Payments() {
  const s = useStore(), list = s.user.payments, [add, setAdd] = useState(false), [rm, setRm] = useState(null);
  const [num, setNum] = useState(''), [exp, setExp] = useState(''), [nm, setNm] = useState(''), [bank, setBank] = useState(''), [err, setErr] = useState({});
  const fmtNum = v => v.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
  const fmtExp = v => { const d = v.replace(/\D/g, '').slice(0, 4); return d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; };
  const save = () => {
    const e = {}, d = num.replace(/\D/g, '');
    if (!luhn(d)) e.num = 'That card number is not valid.';
    const m = exp.match(/^(\d\d)\/(\d\d)$/); const now = new Date(); if (!m || +m[1] < 1 || +m[1] > 12 || (2000 + +m[2]) * 12 + +m[1] < now.getFullYear() * 12 + now.getMonth() + 1) e.exp = 'Enter a future date as MM/YY.';
    if (!bank.trim()) e.bank = 'Choose the bank that issued the card, or type it.';
    if (nm.trim().length < 3) e.nm = 'Enter the name on the card.';
    setErr(e); if (Object.keys(e).length) return;
    const b = brand(d); A.addPayment({ kind: 'card', brand: b, last4: d.slice(-4), exp, label: `${b} ending ${d.slice(-4)}`, bank: bank.trim(), sub: `${nm.trim()} · ${bank.trim()}`, def: !list.some(p => p.def) });
    setAdd(false); setNum(''); setExp(''); setNm(''); setBank(''); toast('Card added');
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
        <Field label="Bank" error={err.bank}><SearchPick value={bank} onChange={v => { setBank(v); setErr({ ...err, bank: '' }); }} options={BANKS_NG} label="Choose your bank" placeholder="Search banks" error={err.bank} /></Field>
        <Field label="Name on card" error={err.nm}><TextInput value={nm} onChange={e => setNm(e.target.value)} aria-label="Name on card" /></Field></div><button type="button" className="btn" style={{ marginTop: 14 }} onClick={save}>Add card</button></Sheet>}
      {rm && <Confirm title={`Remove ${rm.label}?`} confirm="Remove" danger onConfirm={() => { A.removePayment(rm.id); setRm(null); toast('Card removed'); }} onClose={() => setRm(null)} />}
    </Page>
  );
}

function Favourites() {
  const nav = useNav(), s = useStore(), list = s.user.favourites.map(id => s.menu.find(d => d.id === id)).filter(Boolean), [swap, setSwap] = useState(null);
  const reorder = d => { const r = A.addToCart(d.id, {}); if (r.error) return toast(r.error, 'error'); if (r.conflict) return setSwap(d); toast(`${d.name} added to your cart`); nav.reset('cart'); };
  return (
    <Page title="Favourites" back>
      <div className="pad col" style={{ gap: 10 }}>
        {!list.length && <Empty icon="heart" title="No favourites yet" text="Tap the heart on any dish to save it." action="Browse food" onAction={() => nav.reset('home')} />}
        {list.map(d => <div key={d.id} className="col" style={{ gap: 6 }}><DishRow d={d} s={s} />
          <button type="button" className="btn sec sm" disabled={!d.on} style={{ alignSelf: 'flex-end', width: 'auto' }} onClick={() => reorder(d)}><Ic n="refresh" s={16} />{d.on ? 'Reorder' : 'Unavailable'}</button></div>)}
      </div>
      {swap && <Confirm title="Start a new cart?" text={`Your cart has dishes from another restaurant. Replace it with ${swap.name}?`} confirm="Replace cart" cancel="Keep my cart" onConfirm={() => { A.addToCart(swap.id, {}, true); setSwap(null); toast('Added to your cart'); nav.reset('cart'); }} onClose={() => setSwap(null)} />}
    </Page>
  );
}

/* ---------------- connect this account to the live server (needed for phone push) ---------------- */
export function LiveConnect({ email, name }) {
  const [on, setOn] = useState(liveOn()), [url, setUrl] = useState((() => { try { return sessionStorage.getItem('fv.api') || ''; } catch (e) { return ''; } })()), [pw, setPw] = useState(''), [se, setSe] = useState(''), [busy, setBusy] = useState(false);
  const go = async create => { setBusy(true); const r = await connectAccount({ url, email: se || email, password: pw, name, create }); if (r.ok) { const k = await A.srv.connect(url, se || email, pw); if (k.rest) toast('Signed in as ' + (restOf(k.rest) ? restOf(k.rest).name : k.rest)); } setBusy(false); if (!r.ok) return toast(r.why, 'error'); setPw(''); setOn(true); toast(create ? 'Account created on the server' : 'Signed in on the server'); };
  if (A.acct.on()) return <div className="sm" data-testid="acct-status">{liveOn() ? <>Signed in as <b>{email}</b>. Your account is saved on FoodVerse, so it works on any phone.</> : <>Your account is saved on FoodVerse. Log in again to refresh your session.</>}</div>;
  if (on) return <div className="row between" style={{ gap: 8 }}><span className="sm"><b>Live server:</b> connected</span><button type="button" className="link sm" onClick={() => { disconnectAccount(); setOn(false); }}>Disconnect</button></div>;
  return (<div className="col" style={{ gap: 8 }}><div className="xs muted">Phone push needs this account on the live server. Skip this if you are only trying the preview.</div>
    <TextInput value={url} onChange={e => setUrl(e.target.value)} placeholder="https://your-server.example" aria-label="Server address" />
    <TextInput value={se} onChange={e => setSe(e.target.value)} placeholder={'Server email (if not ' + email + ')'} aria-label="Server email" />
    <PasswordInput value={pw} onChange={e => setPw(e.target.value)} placeholder="Your password on the server" aria-label="Server password" />
    <div className="row" style={{ gap: 8 }}><button type="button" className="btn sec sm" style={{ width: 'auto' }} disabled={busy || !url || !pw} onClick={() => go(false)}>Sign in</button><button type="button" className="btn sec sm" style={{ width: 'auto' }} disabled={busy || !url || pw.length < 8} onClick={() => go(true)}>Create account there</button></div></div>);
}

/* ---------------- payment password ---------------- */
function PayPasswordBox() {
  useStore(); const [on, setOn] = useState(A.payPw.on()), [mode, setMode] = useState(''), [f, setF] = useState({ login: '', cur: '', n1: '', n2: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { A.payPw.refresh().then(v => setOn(!!v)); }, []);
  const up = k => e => { setF({ ...f, [k]: e.target.value }); setErr(''); }, done = m => { setMode(''); setF({ login: '', cur: '', n1: '', n2: '' }); setOn(A.payPw.on()); toast(m); };
  const save = async () => { if (f.n1 !== f.n2) return setErr('The two new passwords do not match.'); setBusy(true); const r = await A.payPw.set({ loginPassword: f.login, next: f.n1, current: f.cur }); setBusy(false); if (r.error) return setErr(r.error); done(on ? 'Payment password changed' : 'Payment password is on'); };
  const forgot = async () => { if (f.n1 && f.n1 !== f.n2) return setErr('The two new passwords do not match.'); setBusy(true); const r = await A.payPw.reset({ loginPassword: f.login, next: f.n1 }); setBusy(false); if (r.error) return setErr(r.error); done(f.n1 ? 'Payment password reset' : 'Payment password removed'); };
  const off = async () => { setBusy(true); const r = await A.payPw.remove(f.cur); setBusy(false); if (r.error) return setErr(r.error); done('Payment password removed'); };
  return (<div className="card col" style={{ padding: 16, gap: 10 }} data-testid="paypw-box"><div className="row" style={{ gap: 12 }}><Ic n="lock" s={20} /><div className="grow"><b className="sm">Payment password</b><div className="xs muted">{on ? 'On. Payments, top-ups and withdrawals ask for it.' : 'Off. Add a second password that is only for money, so someone who has your login cannot spend or withdraw.'}</div></div></div>
    {!mode && <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button type="button" className="btn sec sm" style={{ width: 'auto' }} data-testid="paypw-open" onClick={() => setMode('set')}>{on ? 'Change' : 'Set a payment password'}</button>{on && <button type="button" className="btn sec sm" style={{ width: 'auto' }} onClick={() => setMode('off')}>Turn off</button>}{on && <button type="button" className="link xs" data-testid="paypw-forgot" onClick={() => setMode('forgot')}>Forgot it?</button>}</div>}
    {mode === 'set' && <div className="col" style={{ gap: 8 }}><input className="input" type="password" placeholder="Your login password" aria-label="Login password" value={f.login} onChange={up('login')} />{on && <input className="input" type="password" placeholder="Current payment password" aria-label="Current payment password" value={f.cur} onChange={up('cur')} />}<input className="input" type="password" placeholder="New payment password (6+ characters)" aria-label="New payment password" value={f.n1} onChange={up('n1')} /><input className="input" type="password" placeholder="Repeat new payment password" aria-label="Repeat new payment password" value={f.n2} onChange={up('n2')} />{err && <div className="sm" role="alert" style={{ color: 'var(--danger, #c0392b)' }}>{err}</div>}<div className="xs muted">It must be different from your login password. Five wrong tries lock payments for 10 minutes.</div><div className="row" style={{ gap: 8 }}><button type="button" className="btn sm" style={{ width: 'auto' }} disabled={busy || !f.login || !f.n1} onClick={save} data-testid="paypw-save">Save</button><button type="button" className="btn sec sm" style={{ width: 'auto' }} onClick={() => { setMode(''); setErr(''); }}>Cancel</button></div></div>}
    {mode === 'forgot' && <div className="col" style={{ gap: 8 }} data-testid="paypw-forgot-form"><div className="xs muted">Enter your login password to prove it is you. Choose a new payment password, or leave both boxes empty to turn it off.</div><input className="input" type="password" placeholder="Your login password" aria-label="Login password" value={f.login} onChange={up('login')} /><input className="input" type="password" placeholder="New payment password (optional)" aria-label="New payment password" value={f.n1} onChange={up('n1')} />{f.n1 && <input className="input" type="password" placeholder="Repeat new payment password" aria-label="Repeat new payment password" value={f.n2} onChange={up('n2')} />}{err && <div className="sm" role="alert" style={{ color: 'var(--danger, #c0392b)' }}>{err}</div>}<div className="row" style={{ gap: 8 }}><button type="button" className="btn sm" style={{ width: 'auto' }} disabled={busy || !f.login} onClick={forgot}>Reset</button><button type="button" className="btn sec sm" style={{ width: 'auto' }} onClick={() => { setMode(''); setErr(''); }}>Cancel</button></div></div>}
    {mode === 'off' && <div className="col" style={{ gap: 8 }}><input className="input" type="password" placeholder="Current payment password" aria-label="Current payment password" value={f.cur} onChange={up('cur')} />{err && <div className="sm" role="alert" style={{ color: 'var(--danger, #c0392b)' }}>{err}</div>}<div className="row" style={{ gap: 8 }}><button type="button" className="btn sm" style={{ width: 'auto' }} disabled={busy || !f.cur} onClick={off}>Turn off</button><button type="button" className="btn sec sm" style={{ width: 'auto' }} onClick={() => { setMode(''); setErr(''); }}>Cancel</button></div></div>}</div>);
}

/* ---------------- settings ---------------- */
function Settings() {
  const nav = useNav(), s = useStore(), u = s.user, n = u.notif || { orders: true, safety: true, offers: false };
  const [th, setTh] = useState(false), [pw, setPw] = useState(false), [del, setDel] = useState(false), [o, setO] = useState(''), [nw, setNw] = useState(''), [err, setErr] = useState('');
  const set = (k, v) => A.updateUser({ notif: { ...n, [k]: v } });
  const change = async () => { let r = await A.acct.changePassword(o, nw); if (r.off) r = A.changePassword(o, nw); if (r.error) return setErr(r.error); setPw(false); setO(''); setNw(''); setErr(''); toast('Password changed'); };
  return (
    <Page title="Settings" back>
      {th && <ThemeSheet onClose={() => setTh(false)} />}
      <div className="pad col" style={{ gap: 14 }}>
        <InstallCard />
        {(s.session.role === 'restaurant' || s.session.role === 'admin') && <div className="card" style={{ padding: 14 }}><TwoStepBox phone /></div>}
        {s.session.role && !(s.session.guest) && <PayPasswordBox />}
        {s.session.role && !(s.session.guest) && <BiometricBox />}
        <div className="card" style={{ padding: '6px 16px' }}>
          {[['orders', 'Order updates', 'Accepted, on the way, delivered'], ['safety', 'Safety alerts', 'Allergen warnings and chef contract steps'], ['offers', 'Offers and tips', 'Promo codes and new restaurants']].map(([k, t, d], i) => <div key={k} className="row" style={{ gap: 12, padding: '12px 0', borderTop: i ? '1px solid var(--line)' : 0 }}><div className="grow"><b className="sm">{t}</b><div className="xs muted">{d}</div></div><Toggle on={n[k]} set={v => set(k, v)} label={t} /></div>)}
        </div>
        <div className="card col" style={{ padding: 16, gap: 10 }}>
          <div className="row" style={{ gap: 12 }}><div className="grow"><b className="sm">Alert me when an order is declined or cancelled</b><div className="xs muted">A sound and a pop-up on your screen, so you are not left waiting for food that is not coming.</div></div><Toggle on={n.alerts !== false} set={v => set('alerts', v)} label="Declined and cancelled order alerts" /></div>
          {n.alerts !== false && <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button type="button" className="btn sec sm" style={{ width: 'auto' }} onClick={() => { if (!playAlert('danger', n.tone || 'chime')) toast('Your browser blocked sound. Tap again.', 'error'); }}>Hear the alert</button>
            <button type="button" className="btn sec sm" style={{ width: 'auto' }} onClick={() => { try { if (typeof Notification === 'undefined') return toast('This browser cannot show system notifications', 'error'); Notification.requestPermission().then(p => toast(p === 'granted' ? 'Phone and desktop pop-ups are on' : 'Pop-ups are blocked. Allow them in your browser settings.', p === 'granted' ? undefined : 'error')); } catch (e) { toast('Could not ask for permission', 'error'); } }}>Allow system pop-ups</button></div>}
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button type="button" className="btn sec sm" style={{ width: 'auto' }} onClick={async () => { const r = await enablePush(); toast(r.ok ? 'Phone push is on for this device' : r.why, r.ok ? undefined : 'error'); }}>Turn on phone push</button><button type="button" className="btn sec sm" style={{ width: 'auto' }} onClick={async () => { const r = await disablePush(); toast(r.ok ? 'Phone push is off for this device' : r.why, r.ok ? undefined : 'error'); }}>Turn off</button></div>
          <LiveConnect email={u.email} name={u.name} />
          <div className="xs muted">The sound and pop-up work while FoodVerse is open in your browser or phone, even in the background. <b>Phone push</b> reaches you when the app is closed. It needs the hosted app with the live server and an account signed in there, so in this preview the button will tell you what is missing. Order updates always wait in your notifications.</div>
        </div>
        <div className="card" style={{ padding: 16 }}><Field label="Show prices in"><div className="input" style={{ marginTop: 6 }}><select value={u.currency || 'NGN'} onChange={e => A.updateUser({ currency: e.target.value })} aria-label="Display currency">{Object.entries(CURRENCIES).map(([k, v]) => <option key={k} value={k}>{v[1]} ({v[0]})</option>)}</select></div></Field><div className="xs muted" style={{ marginTop: 8 }}>You are always charged in naira. Other currencies are an estimate at the rate FoodVerse sets, not a bank rate.</div></div>
        <List><AppearanceRow /></List>
        <List><ListRow icon="lock" title="Change password" onClick={() => { setErr(''); setPw(true); }} /><ListRow icon="contract" title="Chef-hire rulebook" onClick={() => nav.go('rulebook')} /></List>
        <List><ListRow icon="trash" title="Delete account" danger chevron={false} onClick={() => setDel(true)} /></List>
        <div className="xs faint" style={{ textAlign: 'center' }}>FoodVerse working prototype</div>
      </div>
      {pw && <Sheet close={() => setPw(false)} label="Change password"><h2 className="d" style={{ marginBottom: 10 }}>Change password</h2><div className="col" style={{ gap: 12 }}><Field label="Current password"><PasswordInput value={o} onChange={e => { setO(e.target.value); setErr(''); }} aria-label="Current password" /></Field><Field label="New password" hint="At least 8 characters" error={err}><PasswordInput value={nw} onChange={e => { setNw(e.target.value); setErr(''); }} aria-label="New password" /></Field></div><button type="button" className="btn" style={{ marginTop: 14 }} disabled={!o || !nw} onClick={change}>Update password</button></Sheet>}
      {del && <Confirm title="Delete your account?" text="Your profile, saved addresses and rulebook are removed. This cannot be undone." confirm="Delete account" danger onConfirm={() => { A.deleteAccount(); toast('Account deleted'); }} onClose={() => setDel(false)} />}
    </Page>
  );
}

export const ACCOUNT_SCREENS = { orders: Orders, orderdetail: OrderDetail, rate: Rate, profile: Profile, prefs: Prefs, addresses: Addresses, payments: Payments, wallet: Wallet, favourites: Favourites, settings: Settings };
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
