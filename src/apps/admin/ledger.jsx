import React, { useMemo, useState } from 'react';
import { naira, toast, noteExport } from '../../core/ui';
import * as LG from '../../data/ledger';
import { useAdmin, Badge, Btn, Card, Kpi, Table, Seg } from './ui';

export default function Ledger() {
  const { s } = useAdmin(), [tab, setTab] = useState('tb'), [q, setQ] = useState('');
  const js = useMemo(() => LG.journals(s), [s.orders, s.refunds, s.admin.cfg]), tb = LG.trial(js), fl = LG.flows(s), bad = js.filter(j => !LG.balanced(j)), g = s.admin.cfg.gatewayPct;
  const totDr = Object.values(tb).reduce((n, x) => n + x.dr, 0), totCr = Object.values(tb).reduce((n, x) => n + x.cr, 0);
  const dl = () => { try { noteExport('foodverse-ledger.csv', LG.journalCsv(js)); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([LG.journalCsv(js)], { type: 'text/csv;charset=utf-8' })); a.download = 'foodverse-ledger.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); } catch (e) { toast('Could not start the download.', 'error'); } };
  const list = js.filter(j => !q || (j.ref + ' ' + j.memo).toLowerCase().includes(q.toLowerCase()));
  return (<>
    <div className="av-kpis"><Kpi icon="check" label="Journals" value={js.length} /><Kpi icon={bad.length ? 'alert' : 'shield'} label="Balance check" value={bad.length ? bad.length + ' unbalanced' : 'All balance'} tone={bad.length ? 'red' : ''} /><Kpi icon="wallet" label="Authorised" value={naira(fl.authorised)} /><Kpi icon="wallet" label="Captured (delivered)" value={naira(fl.captured)} /><Kpi icon="refresh" label="Reversed" value={naira(fl.reversed)} /><Kpi icon="tag" label="Promotional subsidy" value={naira(fl.subsidy)} /></div>
    <div className="av-note">Every entry is built from a delivered order or a paid refund, so totals cannot be typed in or edited. Each journal has equal debits and credits. This is a view of the app's own orders, not a bank-reconciled or period-closed ledger. {g == null || g === '' ? 'Gateway fees stay at zero until you set the gateway rate in Settings.' : 'Gateway fees use the rate you set in Settings.'} Tax and statutory liabilities have no entries: how tax is treated is for your accountant to set.</div>
    <div className="row" style={{ margin: '8px 0', gap: 8, flexWrap: 'wrap' }}><Seg value={tab} onChange={setTab} items={[['tb', 'Ledgers'], ['jr', 'Journals', js.length]]} /><div className="grow" /><Btn icon="download" onClick={dl}>Download journals (CSV)</Btn></div>
    {tab === 'tb' && <Card pad={false}><Table rows={Object.entries(LG.ACCOUNTS).map(([k, a]) => ({ id: k, a, ...tb[k] }))} cols={[{ k: 'n', h: 'Ledger', r: r => <b>{r.a.paper}</b> }, { k: 'd', h: 'Debits', r: r => naira(r.dr) }, { k: 'c', h: 'Credits', r: r => naira(r.cr) }, { k: 'b', h: 'Balance', r: r => naira(Math.abs(r.dr - r.cr)) + (r.dr === r.cr ? '' : r.dr > r.cr ? ' Dr' : ' Cr') }]} />
      <div className="av-pad"><b>Total</b>: debits {naira(totDr)} · credits {naira(totCr)} {totDr === totCr ? <Badge kind="ok">Balanced</Badge> : <Badge kind="red">Out of balance</Badge>}</div></Card>}
    {tab === 'jr' && <><input className="av-input" style={{ maxWidth: 240, margin: '8px 0' }} placeholder="Search by order or refund" aria-label="Search journals" value={q} onChange={e => setQ(e.target.value)} />
      <Card pad={false}><Table rows={list.slice(0, 80)} empty="No journals yet. They appear when orders are delivered." cols={[{ k: 'i', h: 'Journal', r: j => <><b>{j.id}</b><div className="sub">{j.memo}</div></> }, { k: 'l', h: 'Entries', r: j => j.lines.map((l, i) => <div key={i} className="sub">{LG.ACCOUNTS[l.a].name}: {l.dr ? 'Dr ' + naira(l.dr) : 'Cr ' + naira(l.cr)}</div>) }, { k: 'b', h: '', r: j => LG.balanced(j) ? <Badge kind="ok">Balanced</Badge> : <Badge kind="red">Unbalanced</Badge> }]} /></Card></>}
  </>);
}
