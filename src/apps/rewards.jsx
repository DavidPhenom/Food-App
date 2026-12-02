import React, { useState } from 'react';
import { A, useStore } from '../store';
import { toast, naira } from '../core/ui';
import * as LY from '../data/loyalty';

/* The customer's rewards: points, tier, what is about to expire, and redeeming into the wallet. Hidden while an admin has the scheme off. */
export default function RewardsCard() {
  useStore(); const m = A.loyalty.me(), [pts, setPts] = useState(''), [busy, setBusy] = useState(false);
  if (!m.on) return null;
  const n = Number(pts) || 0, why = pts ? LY.redeemCheck(m.cfg, m.bal, n) : '';
  const go = async () => { setBusy(true); const r = await A.loyalty.redeem(n); setBusy(false); if (r.error) return toast(r.error, 'error'); setPts(''); toast(naira(r.value) + ' added to your wallet'); };
  return (<div className="card col" style={{ padding: 16, gap: 8 }} data-testid="rewards-card">
    <div className="row between"><b>Rewards</b><span className="pill">{m.tier.name}</span></div>
    <div className="row between" style={{ alignItems: 'baseline' }}><span className="sm muted">Points you can use</span><b className="num" style={{ fontSize: 26 }}>{m.bal}</b></div>
    <div className="sm muted">Worth {naira(LY.valueOf(m.cfg, m.bal))}. You earn 1 point for every {naira(m.cfg.earnPer)} of food you buy. {m.soon > 0 ? m.soon + ' points expire within 30 days. ' : ''}{m.tier.next ? m.tier.next.need + ' more points to reach ' + m.tier.next.name + '.' : 'You are at the top tier.'}</div>
    <div className="row" style={{ gap: 8 }}><input className="input" inputMode="numeric" placeholder={'Points to use (at least ' + m.cfg.minRedeem + ')'} value={pts} onChange={e => setPts(e.target.value.replace(/\D/g, ''))} aria-label="Points to redeem" style={{ flex: 1 }} /><button type="button" className="btn sm" disabled={busy || !n || !!why} onClick={go}>Use points</button></div>
    {why && <div className="sm" role="alert" style={{ color: 'var(--danger, #c62828)' }}>{why}</div>}
    <div className="sm muted">Points last {m.cfg.expiryDays} days from the delivery. Points from refunded or cancelled orders do not count.</div>
  </div>);
}
