import React, { useMemo, useState } from 'react';
import { A } from '../../store';
import { toast, naira } from '../../core/ui';
import * as LY from '../../data/loyalty';
import { useAdmin, Badge, Btn, Card, Kpi, Table, Field } from './ui';
import { FormAsk } from './docs';
import { customers } from '../../data/csrm';

export default function Rewards() {
  const { s, can } = useAdmin(), c = LY.cfgOf(s.admin.loyalty), [ask, setAsk] = useState(false), rows = useMemo(() => customers(s).map(n => ({ name: n, ...A.loyalty.of(n) })).sort((a, b) => b.lifetime - a.lifetime), [s]);
  const admin = can('*'), money = rows.reduce((t, r) => t + LY.valueOf(c, r.live), 0);
  return (<div className="av-stack">
    <div className={'av-note ' + (c.on ? 'blue' : 'amber')}><b>{c.on ? 'Rewards are on.' : 'Rewards are off.'}</b> {c.on ? 'Customers earn points on delivered orders and can spend them as wallet credit.' : 'Nothing is earned and customers do not see a rewards card until you switch it on.'}</div>
    <div className="av-kpis"><Kpi icon="star" label="Customers with points" value={rows.filter(r => r.live > 0).length} /><Kpi icon="chart" label="Points held" value={rows.reduce((t, r) => t + r.live, 0)} /><Kpi icon="wallet" label="Most it could cost" value={naira(money)} sub="if every point were redeemed" /></div>
    <Card title="The scheme" right={admin && <Btn kind="pri" onClick={() => setAsk(true)}>Change</Btn>}>
      <div className="av-grid2"><div className="sub">A customer earns 1 point for every <b>{naira(c.earnPer)}</b> of food (not delivery or tips).</div><div className="sub">1 point is worth <b>{naira(c.redeemValue)}</b>. That is about <b>{(c.redeemValue / c.earnPer * 100).toFixed(1)}%</b> back on spend.</div><div className="sub">Smallest redemption: <b>{c.minRedeem}</b> points.</div><div className="sub">Points expire <b>{c.expiryDays}</b> days after delivery.</div></div>
      <div className="sub" style={{ marginTop: 6 }}>Tiers: {c.tiers.map(t => t[0] + ' from ' + t[1] + ' points').join(' · ')}. The scheme can never give back more than 10% of spend.</div></Card>
    <Card title="Customers" sub="Lifetime points set the tier; live points have not expired" pad={false}><Table rows={rows} empty="No customers yet." cols={[{ k: 'n', h: 'Customer', r: r => <b>{r.name}</b> }, { k: 't', h: 'Tier', r: r => <Badge kind="gold">{r.tier}</Badge> }, { k: 'l', h: 'Lifetime points', r: r => r.lifetime }, { k: 'v', h: 'Not expired', r: r => r.live }]} /></Card>
    {ask && <FormAsk title="Rewards scheme" label="Save" onNo={() => setAsk(false)} init={{ on: c.on ? 'yes' : 'no', earnPer: String(c.earnPer), redeemValue: String(c.redeemValue), minRedeem: String(c.minRedeem), expiryDays: String(c.expiryDays), tiers: c.tiers.map(t => t[0] + ' ' + t[1]).join('\n') }}
      onYes={async v => { const tiers = String(v.tiers || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => { const m = x.match(/^(.*\S)\s+(\d+)$/); return m ? [m[1], Number(m[2])] : [x, NaN]; }); const r = await A.loyalty.setCfg({ on: v.on === 'yes', earnPer: v.earnPer, redeemValue: v.redeemValue, minRedeem: v.minRedeem, expiryDays: v.expiryDays, tiers }, v.why); if (r.error) toast(r.error, 'error'); else { toast('Saved'); setAsk(false); } }}
      text="Starting values are yours to set; none is a legal figure. Tier lines look like: Silver 1000" fields={[{ k: 'on', label: 'Switched on? (yes or no)', required: true }, { k: 'earnPer', label: 'Spend for 1 point (₦)', type: 'number', required: true }, { k: 'redeemValue', label: 'Value of 1 point (₦)', type: 'number', required: true }, { k: 'minRedeem', label: 'Smallest redemption (points)', type: 'number', required: true }, { k: 'expiryDays', label: 'Days until points expire', type: 'number', required: true }, { k: 'tiers', label: 'Tiers, one per line, first at 0', type: 'area', required: true }, { k: 'why', label: 'Why', type: 'area', required: true }]} />}
  </div>);
}
