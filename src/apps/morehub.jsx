import React from 'react';
import { useStore } from '../store';
import { Page, List, ListRow, useNav } from '../core/ui';
import { InstallCard } from '../core/pwaui';

/* The "More" tab for service providers. Settings keeps what you set once (profile, hours, payouts, documents, sign-out);
   More holds the tools you use day to day to work faster. Each group is a list of rows; a row can hide itself with `show`. */
export function MoreHub({ title = 'More', intro, groups, extra }) {
  const nav = useNav(), s = useStore();
  return (
    <Page title={title}>
      <div className="pad col" style={{ gap: 14 }} data-testid="more-hub">
        {intro && <div className="xs muted">{intro}</div>}
        {groups.map(g => {
          const rows = g.rows.filter(r => !r.show || r.show(s));
          if (!rows.length) return null;
          return <div key={g.h} className="col" style={{ gap: 6 }}><div className="xs muted" style={{ fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', padding: '0 4px' }}>{g.h}</div>
            <List>{rows.map(r => r.node ? <React.Fragment key={r.id}>{r.node(nav, s)}</React.Fragment> : <ListRow key={r.id} icon={r.icon} title={r.title} sub={typeof r.sub === 'function' ? r.sub(s) : r.sub} onClick={() => nav.go(r.to)} />)}</List></div>;
        })}
        <InstallCard />
        {extra}
      </div>
    </Page>
  );
}
