import React from 'react';
import { A } from '../../store';
import { Btn, Card, Kpi, useAdmin } from './ui';
import * as D from './data';
import { booksOf, hasRecipe } from '../../data/books';
import { REGS, regsOf } from '../../data/regs';
import * as HR from '../../data/hr';

/* Deadlines and shortages from the books and registers, so nobody has to open each page to find them. */
export function watchList(s) {
  const out = [], now = Date.now(), days = d => Math.ceil((new Date(d) - now) / 864e5), b = booksOf(s);
  if (b) {
    const free = Object.values(b.ing).filter(g => !(g.c > 0)); if (free.length) out.push({ k: 'dq-cost', go: 'stock', t: 'Data check: ' + free.length + ' ingredient' + (free.length > 1 ? 's have' : ' has') + ' no cost', sub: free.slice(0, 3).map(g => g.n).join(', ') + ': margins look better than they are' });
    let sold = 0, noRec = 0; (s.orders || []).forEach(o => { if (o.kind !== 'chef' && o.status === 'delivered' && o.t0 >= now - 30 * 864e5) (o.items || []).forEach(i => { sold += i.q; if (!hasRecipe(b, i.id)) noRec += i.q; }); });
    if (sold >= 10 && noRec / sold > .25) out.push({ k: 'dq-rec', go: 'stock', t: 'Data check: ' + Math.round(noRec / sold * 100) + '% of items sold last month have no recipe', sub: 'Profit is overstated until they do' });
    if (b.tax && b.tax.rate != null && !b.tax.ver) out.push({ k: 'dq-tax', go: 'books', t: 'Data check: tax rate is not marked as verified', sub: 'Tax figures are provisional' });
    const low = Object.values(b.ing).filter(g => g.q < g.ro); if (low.length) out.push({ k: 'low', go: 'stock', t: low.length + ' ingredient' + (low.length > 1 ? 's' : '') + ' below reorder level', sub: low.slice(0, 3).map(g => g.n).join(', ') });
    (b.obl || []).filter(o => o.due && o.st !== 'Filed').forEach(o => { const d = days(o.due); if (d < 0) out.push({ k: o.id, go: 'books', t: o.n + ' is overdue', sub: -d + (d === -1 ? ' day late' : ' days late') }); else if (d <= 14) out.push({ k: o.id, go: 'books', t: o.n + ' is due soon', sub: 'in ' + d + ' days' }); });
  }
  const R = regsOf(s), DONE = /Closed|Completed|Resolved|Notified|Published|Applied|Rejected|Rolled|Active|Healthy|Live|Verified|Settled|Disabled|Accepted|Suspended|Approved/;
  REGS.forEach(g => (R[g.id] || []).forEach(r => { if (r.demo || DONE.test(r.st)) return; ['due', 'dl'].forEach(k => { if (r[k] && days(r[k]) < 0) out.push({ k: g.id + r.id + k, go: 'registers', t: g.nav + ': ' + r.id + ' is past its date', sub: r[k] }); }); }));
  (R.restaurants || []).filter(r => !r.demo && r.st === 'Active' && r.lic && days(r.lic) <= 60).forEach(r => out.push({ k: 'lic' + r.id, go: 'registers', t: r.n + ': licence ' + (days(r.lic) < 0 ? 'expired' : 'expires in ' + days(r.lic) + ' days'), sub: r.lic }));
  if (D.can(s, 'hr')) HR.hrAlerts(s).filter(a => a.sev === 'high' || /Leave request/.test(a.t)).slice(0, 6).forEach(a => out.push({ k: 'hr' + a.k, go: 'hr', t: 'HR: ' + a.t, sub: a.sev === 'high' ? 'Needs action' : 'Waiting for a decision' }));
  return out;
}
export function WatchCard() {
  const { s, go } = useAdmin(), w = watchList(s);
  return (<Card title="Deadlines and shortages" sub={w.length ? 'From your stock, filings and registers' : 'Nothing overdue or running low'} pad={false}>
    {!w.length && <div className="av-empty">All clear.</div>}
    <ul className="av-list">{w.slice(0, 6).map(x => <li key={x.k}><button type="button" onClick={() => go(x.go)}><div className="grow"><b>{x.t}</b><span className="sub">{x.sub}</span></div></button></li>)}</ul>
  </Card>);
}

/* The first screen every admin sees. Four numbers and a short list. Everything else is one tap away in Advanced. */
export function SimpleHome() {
  const { s, go } = useAdmin();
  const safe = (f, d) => { try { return f(); } catch (e) { return d; } };
  const q = safe(() => D.queues(s), { apps: [], docs: [], disputes: [], total: 0 }), m = safe(() => D.monitor(s), { live: [], alerts: [] });
  const exc = safe(() => D.exceptions(s).filter(x => !x.snoozed && x.sev !== 'low'), []);
  const help = (s.admin.tickets || []).filter(t => t.status === 'open').length;
  const wait = q.total - q.disputes.length;
  const rows = [
    ...exc.slice(0, 4).map(x => ({ k: x.key, t: x.title, sub: x.sub || x.detail || '', f: () => go('exceptions') })),
  ].slice(0, 6);
  return (<div className="av-stack">
    <div className="av-kpis" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
      <Kpi icon="bag" label="Orders in progress" value={m.live.length} sub="Right now" tone="blue" onClick={() => go('orders')} />
      <Kpi icon="alert" label="Need attention" value={exc.length} sub={exc.length ? 'Most urgent first' : 'All clear'} tone={exc.length ? 'gold' : ''} onClick={() => go('exceptions')} />
      <Kpi icon="shield" label="Waiting for approval" value={wait} sub="Applications and documents" tone={wait ? 'gold' : ''} onClick={() => go('approvals')} />
      <Kpi icon="help" label="Open help requests" value={help} sub="From every app" tone={help ? 'gold' : ''} onClick={() => go('desk')} />
    </div>
    <Card title="Needs your attention" sub={rows.length ? 'Tap one to deal with it' : 'Nothing is waiting'} pad={false}>
      {!rows.length && <div className="av-empty">Nothing needs you right now.</div>}
      <ul className="av-list">{rows.map(r => <li key={r.k}><button type="button" onClick={r.f}><div className="grow"><b>{r.t}</b>{r.sub ? <span className="sub">{r.sub}</span> : null}</div></button></li>)}</ul>
    </Card>
    <WatchCard />
    <Card title="Need more tools?" sub="Advanced adds analytics, money controls, governance registers, the live server and the audit log. Your permissions stay the same in both views.">
      <Btn onClick={() => document.querySelector('.av-mode button:last-child')?.click()}>Switch to Advanced</Btn>
    </Card>
  </div>);
}
