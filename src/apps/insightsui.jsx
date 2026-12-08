import StandingCard from './standing';
import React from 'react';
import { useStore, chefBookings, myCaterings } from '../store';
import { Page, Banner, Stars, naira, Empty } from '../core/ui';
import { insights, fmtMs } from '../data/insights';

const Tile = ({ v, l, sub, c }) => <div className="card grow" style={{ padding: '12px 10px', minWidth: 0 }}><div className="num" style={{ fontWeight: 800, fontSize: 20, color: c }}>{v}</div><div className="xs muted">{l}</div>{sub && <div className="xs faint" style={{ marginTop: 2 }}>{sub}</div>}</div>;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/* One light page for both kinds of independent cook. Shows only what their own contracts record. */
export function JobInsights({ kind, who }) {
  const s = useStore(), list = kind === 'chef' ? chefBookings(s, who) : myCaterings(s, who), x = insights(list, kind);
  const noun = kind === 'chef' ? 'job' : 'event', mx = Math.max(1, ...x.byType.map(t => t.n));
  const diff = x.paidLast ? Math.round(100 * (x.paidThis - x.paidLast) / x.paidLast) : null;
  return (
    <Page title="Insights" sub={`How your ${noun}s are going`} back={kind === 'chef'}>
      <div className="pad col" style={{ gap: 14 }} data-testid="insights">
        <StandingCard role={kind} />
        {!x.total && <Empty icon="chart" title={`No ${noun}s yet`} text={`Once customers send requests, your numbers appear here.`} />}
        {x.total > 0 && <>
          <div className="row" style={{ gap: 8 }}>
            <Tile v={naira(x.paidThis)} l="Paid out this month" sub={diff == null ? 'No last month to compare' : `${diff >= 0 ? '+' : ''}${diff}% on last month`} c="var(--ok)" />
            <Tile v={x.acceptRate == null ? 'none' : x.acceptRate + '%'} l="You accepted" sub={`of ${x.total - x.open} decided`} />
          </div>
          <div className="row" style={{ gap: 8 }}>
            <Tile v={fmtMs(x.medianReplyMs)} l="Typical reply time" />
            <Tile v={x.avgValue ? naira(x.avgValue) : 'none yet'} l={`Average ${noun} value`} />
          </div>
          <div className="row" style={{ gap: 8 }}>
            <Tile v={x.done} l="Completed" /><Tile v={x.open} l="In progress" /><Tile v={x.declined + x.cancelled} l="Declined or cancelled" />
          </div>
          <div className="card col" style={{ padding: 14, gap: 8 }}>
            <b>{kind === 'chef' ? 'By kind of job' : 'By event type'}</b>
            {x.byType.map(t => <div key={t.type} className="col" style={{ gap: 3 }}><div className="row between sm"><span>{t.type}</span><span className="muted">{t.n} · {naira(t.paid)}</span></div><div style={{ height: 6, borderRadius: 4, background: 'var(--surface2)' }}><div style={{ height: 6, borderRadius: 4, width: (100 * t.n / mx) + '%', background: 'var(--btn)' }} /></div></div>)}
          </div>
          <div className="card col" style={{ padding: 14, gap: 6 }}>
            <div className="row between sm"><span className="muted">Customers</span><b>{x.customers}</b></div>
            <div className="row between sm"><span className="muted">Came back for more</span><b>{x.repeatCustomers}</b></div>
            {x.busiestDay != null && <div className="row between sm"><span className="muted">Most requests arrive on</span><b>{DAYS[x.busiestDay]}</b></div>}
            <div className="row between sm"><span className="muted">Rating</span>{x.rating == null ? <b>none yet</b> : <span className="row" style={{ gap: 6 }}><Stars v={x.rating} s={13} /><b>{x.rating}</b><span className="xs muted">({x.rated})</span></span>}</div>
            {x.disputed > 0 && <div className="row between sm"><span className="muted">Disputes raised</span><b style={{ color: 'var(--danger)' }}>{x.disputed}</b></div>}
          </div>
          <Banner kind="info" icon="shield">Counts come from your own signed contracts. Money is what has already been released to you, not a forecast. Customers are shown by alias only.</Banner>
        </>}
      </div>
    </Page>
  );
}
