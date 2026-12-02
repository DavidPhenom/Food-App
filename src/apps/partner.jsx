import { FileButton, readDoc } from '../core/filepick';
import React, { useState } from 'react';
import StandingCard from './standing';
import * as G from '../data/grades';
import { useNow } from '../core/now';
import { useStore, A, myPartner, partnerMoney, restOf } from '../store';
import { Page, Pill, Box, Section, Empty, ListRow, List, Banner, Sheet, TextInput, Field, Ic, useNav, toast, naira, NotificationsScreen, HelpScreen } from '../core/ui';
import { AppearanceRow, ThemeStrip } from '../core/themes';
import { ago } from '../core/format';
import { fileToDataUrl } from '../core/img';

const Stat = ({ v, l, c }) => <div className="card grow" style={{ padding: '12px 10px' }}><div className="num" style={{ fontWeight: 800, fontSize: 18, color: c }}>{v}</div><div className="xs muted">{l}</div></div>;
import { Riders } from './fleetui';
import * as FLD from '../data/fleets';
const KIND = { supplier: 'Supplier', creator: 'Creator', franchise: 'Franchise group', fleet: 'Fleet service' };
const STATUS = { active: 'leaf', pending: 'warn', suspended: 'warn', rejected: 'warn' };
const POK = { requested: 'New request', confirmed: 'Confirmed', delivered: 'Delivered, awaiting payment', paid: 'Paid', disputed: 'Disputed', cancelled: 'Cancelled' };

const useMe = () => { const s = useStore(); return [s, myPartner(s)]; };
const Gone = ({ p, need }) => <Page title="Partner" back={p ? true : undefined}><Empty icon={p ? 'info' : 'alert'} title={p ? 'Not part of your account' : 'No partner record'} text={p ? `This screen is for ${need}. Your ${KIND[p.type].toLowerCase()} account has its own screens on Home.` : 'This sign-in is not linked to a partner. Contact FoodVerse.'} /></Page>;

function Home() {
  const [s, p] = useMe(), nav = useNav(); if (!p) return <Gone />;
  const m = ['creator', 'franchise'].includes(p.type) ? partnerMoney(s, p) : null, pos = s.partners.pos.filter(x => x.supplier === p.id);
  const docsLeft = p.docs.filter(d => d.status !== 'verified').length;
  return (
    <Page title={p.name}>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="row" style={{ gap: 8 }}><Pill kind={STATUS[p.status]}>{p.status}</Pill><Pill>{KIND[p.type]}</Pill></div>
        {p.status === 'pending' && <Banner kind="warn" icon="clock"><b>Waiting for approval.</b> {docsLeft ? `${docsLeft} document${docsLeft > 1 ? 's' : ''} still being checked.` : 'FoodVerse is reviewing your account.'}</Banner>}
        {p.status === 'suspended' && <Banner kind="warn" icon="alert"><b>Account suspended.</b> {p.reason || 'Contact FoodVerse for details.'}</Banner>}
        {p.status === 'rejected' && <Banner kind="warn" icon="alert"><b>Application declined.</b> {p.reason || ''}</Banner>}
        {p.type === 'creator' && <div className="card" style={{ padding: 18 }}><div className="muted sm">Your referral code</div><div className="d num" style={{ fontSize: 34, fontWeight: 800, letterSpacing: 2 }}>{p.code}</div><div className="xs muted">Gives customers {p.terms.discountPct}% off. You earn {p.terms.commissionPct}% of completed sales.</div>
          <button type="button" className="btn sec" style={{ marginTop: 10 }} onClick={() => { try { Promise.resolve(navigator.clipboard.writeText(p.code)).catch(() => {}); } catch (e) { /* */ } toast('Code copied'); }}><Ic n="copy" s={18} />Copy code</button>
          <button type="button" className="btn" style={{ marginTop: 8 }} onClick={() => { const text = `Order on FoodVerse with my code ${p.code} and get ${p.terms.discountPct}% off.`; if (navigator.share) navigator.share({ title: 'FoodVerse', text }).catch(() => {}); else { try { Promise.resolve(navigator.clipboard.writeText(text)).catch(() => {}); } catch (e) { /* */ } toast('Message copied. Paste it anywhere.'); } }}><Ic n="send" s={18} />Share code</button></div>}
        {m && <><div className="card" style={{ padding: 18, background: 'var(--brand2)', color: '#fff' }}><div className="sm" style={{ opacity: .8 }}>Due to you</div><div className="d num" style={{ fontSize: 38, fontWeight: 800 }}>{naira(m.due)}</div><div className="xs" style={{ opacity: .8 }}>{naira(m.paid)} settled{m.inFlight ? ' · ' + naira(m.inFlight) + ' on its way' : ''} · {m.pct}% of {naira(m.sales)}</div></div>
          <div className="row" style={{ gap: 8 }}><Stat v={naira(m.sales)} l={p.type === 'creator' ? 'Sales from your code' : 'Outlet sales'} /><Stat v={m.uses} l={p.type === 'creator' ? 'Completed uses' : 'Delivered orders'} /></div>
          <button type="button" className="btn" onClick={() => nav.go('pearn')}>{m.due > 0 ? 'Request a payout' : 'Earnings and payouts'}</button></>}
        {p.type === 'fleet' && p.status === 'active' && <><div className="row" style={{ gap: 8 }}><Stat v={(p.riders || []).filter(r => r.status === 'active').length} l="Active riders" /><Stat v={(p.riders || []).filter(r => r.status === 'suspended').length} l="Suspended" c="var(--spice)" /></div><button type="button" className="btn pri" onClick={() => nav.go('priders')} data-testid="open-riders">Manage riders</button></>}
        {p.type === 'franchise' && <Box title="Your outlets" flush><List>{(p.outlets || []).map(id => <ListRow key={id} icon="store" title={(restOf(id) || {}).name || id} sub={p.status === 'suspended' ? 'Suspended with the group' : 'Trading'} chevron={false} />)}</List></Box>}
        {p.type === 'supplier' && <><div className="row" style={{ gap: 8 }}><Stat v={pos.filter(x => x.status === 'requested').length} l="New requests" c="var(--spice)" /><Stat v={pos.filter(x => ['confirmed', 'delivered'].includes(x.status)).length} l="In progress" /></div><button type="button" className="btn" onClick={() => nav.go('porders')}>Purchase orders</button></>}
      </div>
    </Page>
  );
}

function Earn() {
  useNow();
  const [s, p] = useMe(), [amt, setAmt] = useState(''); if (!p || !['creator', 'franchise'].includes(p.type)) return <Gone p={p} need="creators and franchise groups" />;
  const m = partnerMoney(s, p), pays = s.partners.payouts.filter(x => x.partner === p.id), open = (s.partners.requests || []).find(r => r.partner === p.id && r.status === 'open');
  const ask = () => { const r = A.partner.requestPayout(amt || m.due); if (r.error) toast(r.error, 'error'); else { toast('Request sent to FoodVerse'); setAmt(''); } };
  return (
    <Page title="Earnings" back>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card" style={{ padding: 18 }}><div className="muted sm">Due to you</div><div className="d num" style={{ fontSize: 36, fontWeight: 800 }}>{naira(m.due)}</div><div className="xs muted">{naira(m.accrued)} earned at {m.pct}% · {naira(m.paid)} settled{m.inFlight ? ' · ' + naira(m.inFlight) + ' on its way' : ''}</div></div>
        {open ? <Banner kind="info" icon="clock"><b>Payout requested.</b> {`${naira(open.amount)}, sent ${ago(open.ts)}. FoodVerse records the transfer once it is made.`}</Banner>
          : p.status === 'active' && m.due > 0 && <div className="col" style={{ gap: 8 }}><Field label="Amount to request (naira)"><TextInput inputMode="numeric" value={amt} placeholder={String(m.due)} onChange={e => setAmt(e.target.value.replace(/\D/g, ''))} /></Field><button type="button" className="btn" onClick={ask}>Request payout</button></div>}
        <Box title="Payouts" hint="Transfers FoodVerse has made to you." flush>
        {!pays.length && <div className="muted sm" style={{ textAlign: 'center', padding: 12 }}>No payouts yet.</div>}
        <List>{pays.map(y => { const st = y.status || 'settled'; return <ListRow key={y.id} icon={st === 'settled' ? 'check' : st === 'failed' ? 'alert' : 'clock'} tint={st === 'settled' ? { bg: 'var(--ok-bg)', fg: 'var(--ok)' } : undefined} title={y.id} sub={{ approved: 'Approved. Not sent yet', submitted: 'Sent. Waiting for the bank to confirm', settled: 'Settled', failed: 'Did not go through. It is due again' }[st] + ' · ' + ago(y.ts)} right={<b className="num">{naira(y.amount)}</b>} chevron={false} />; })}</List>
        </Box>
      </div>
    </Page>
  );
}

function Orders() {
  useNow();
  const [s, p] = useMe(), [ask, setAsk] = useState(null), [why, setWhy] = useState(''); if (!p || p.type !== 'supplier') return <Gone p={p} need="suppliers" />;
  const pos = s.partners.pos.filter(x => x.supplier === p.id), go = (id, st, note) => { const r = A.partner.poStep(id, st, note); if (r.error) toast(r.error, 'error'); else { toast('Updated'); setAsk(null); setWhy(''); } };
  return (
    <Page title="Purchase orders" back>
      <div className="pad col" style={{ gap: 12 }}>
        {!pos.length && <Empty icon="box" title="No orders yet" text="Orders from restaurants and chefs appear here." />}
        {pos.map(o => (
          <div key={o.id} className="card col" style={{ padding: 14, gap: 8 }}>
            <div className="row between"><b>{o.id}</b><b className="num">{naira(o.amount)}</b></div>
            <div className="sm">{o.items}</div><div className="xs muted">{POK[o.status]} · {ago(o.ts)}</div>
            {p.status === 'active' && o.status === 'requested' && <div className="row" style={{ gap: 8 }}><button type="button" className="btn" onClick={() => go(o.id, 'confirmed')}>Confirm</button><button type="button" className="btn sec" onClick={() => setAsk(o)}>Decline</button></div>}
            {p.status === 'active' && o.status === 'confirmed' && <div className="row" style={{ gap: 8 }}><button type="button" className="btn" onClick={() => go(o.id, 'delivered')}>Mark delivered</button><button type="button" className="btn sec" onClick={() => setAsk(o)}>Cancel</button></div>}
          </div>))}
      </div>
      {ask && <Sheet title={`Cancel ${ask.id}`} onClose={() => setAsk(null)}><div className="col" style={{ gap: 10 }}><Field label="Reason"><TextInput value={why} onChange={e => setWhy(e.target.value)} /></Field><button type="button" className="btn" onClick={() => go(ask.id, 'cancelled', why)}>Confirm</button></div></Sheet>}
    </Page>
  );
}

function Account() {
  const [s, p] = useMe(); if (!p) return <Gone />;
  return (
    <Page title="Account">
      <div className="pad col" style={{ gap: 14 }}>
        <ThemeStrip />
        <List><ListRow icon="user" title={p.name} sub={p.email} chevron={false} /><ListRow icon={p.type === 'creator' ? 'spark' : 'user'} title={p.type === 'creator' ? 'Channel and audience' : 'Contact person'} sub={p.contact || 'Not set'} chevron={false} /></List>
        <Box title="Documents" hint="Kept encrypted and used only to verify you." flush>
        <List>{p.docs.map(d => <div key={d.id} className="listrow"><div className="ico-tile"><Ic n={d.status === 'verified' ? 'check' : d.status === 'rejected' ? 'alert' : 'clock'} s={19} /></div><div className="grow"><b className="sm">{d.name}</b><div className="xs muted">{d.status === 'rejected' ? 'Rejected: ' + (d.reason || '') : d.status === 'verified' ? 'Verified' : d.file ? 'Uploaded, being checked' : 'Being checked'}{d.file ? ' · ' + d.file.name : ''}</div></div>
          {d.status !== 'verified' && <FileButton className="link xs" style={{ padding: 0 }} label={'Choose a file for ' + d.name} onFile={async f => { const r = await readDoc(f); if (r.error) return toast(r.error, 'error'); A.part.uploadDoc(p.id, d.id, { name: r.name, kb: r.kb, type: r.type, data: r.data }); toast(r.note ? 'Received. ' + r.note : 'Uploaded for review'); }}>{d.file ? 'Replace' : 'Upload'}</FileButton>}</div>)}</List>
        </Box>
        <List><AppearanceRow /></List>
        <button type="button" className="btn sec" onClick={() => A.logout()}>Sign out</button>
      </div>
    </Page>
  );
}

export const PARTNER = {
  root: 'phome',
  tabs: [
    { id: 'home', label: 'Home', ic: 'home', to: 'phome', roots: ['phome', 'pearn', 'porders', 'priders'] },
    { id: 'account', label: 'Account', ic: 'user', to: 'paccount', roots: ['paccount'] },
  ],
  screens: { priders: Riders, phome: Home, pearn: Earn, porders: Orders, paccount: Account, notifications: () => <NotificationsScreen role="partner" />, help: () => <HelpScreen role="partner" /> },
  menu: [['phome', 'Home'], ['pearn', 'Earnings'], ['porders', 'Purchase orders'], ['paccount', 'Account']],
};
export const PARTNER_NOTES = {
  phome: ['One sign-in for suppliers, creators and franchise groups. The screen shows only what applies to your partner type.', 'Figures come from the same data the admin console reads.'],
  pearn: ['Earnings count only delivered orders and completed contracts. A payout request is recorded for FoodVerse. The transfer itself happens outside the app.'],
  porders: ['Suppliers confirm, decline or mark delivered. Payment and disputes stay with FoodVerse admin.'],
};
