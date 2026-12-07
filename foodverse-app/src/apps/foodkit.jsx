import React from 'react';
import { A, restOf } from '../store';
import { matchDish } from '../engine/match';
import { Pill, Art, Ic, useNav, naira } from '../core/ui';

export const FD = "'Bricolage Grotesque',system-ui,sans-serif";
export const Text = ({ value, onChange, rows = 3, placeholder, label }) => <div className="input" style={{ height: 'auto', padding: '12px 16px' }}><textarea rows={rows} style={{ flex: 1, background: 'none', border: 0, outline: 0, resize: 'none' }} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={label} /></div>;

export const conflictsOf = (d, user) => (d.al || []).filter(a => (user.allergens || []).includes(a));
export const restOpen = (s, id) => (id === 'royal' ? s.rest.open : true);

export function MatchPill({ d, user }) {
  const m = matchDish(d, user);
  if (!m) return <Pill icon="info">No nutrition info</Pill>;
  if (m.conflicts.length) return <Pill kind="danger" icon="alert">Contains {m.conflicts.join(', ').toLowerCase()}</Pill>;
  return <Pill kind={m.score >= 75 ? 'ok' : m.score >= 50 ? 'gold' : ''}>{m.score}% match</Pill>;
}

/* One dish row, used on home, search, restaurant and favourites. */
export function DishRow({ d, s, onOpen }) {
  const nav = useNav(), r = restOf(d.rest), fav = s.user.favourites.includes(d.id), cf = conflictsOf(d, s.user);
  const open = () => { A.ui({ dish: d.id }); onOpen ? onOpen(d) : nav.go('detail', { id: d.id }); };
  return (
    <div className="card row" style={{ padding: 10, gap: 12, opacity: d.on ? 1 : .6 }}>
      <button type="button" className="row grow" style={{ gap: 12, textAlign: 'left', minWidth: 0 }} onClick={open} aria-label={`Open ${d.name}`}>
        <div style={{ width: 76, height: 76, borderRadius: 16, overflow: 'hidden', flex: 'none', position: 'relative' }}><Art k={d.art} h={76} />{!d.on && <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.45)', color: '#fff', fontSize: 11, fontWeight: 700, display: 'grid', placeItems: 'center' }}>Sold out</div>}</div>
        <div style={{ minWidth: 0 }}>
          <b style={{ fontSize: 15, lineHeight: 1.2, display: 'block' }}>{d.name}</b>
          <div className="xs muted" style={{ margin: '2px 0 6px' }}>{r.short} · <span className="num">{naira(d.price)}</span></div>
          <MatchPill d={d} user={s.user} />
        </div>
      </button>
      <button type="button" className="iconbtn" aria-pressed={fav} aria-label={fav ? `Remove ${d.name} from favourites` : `Save ${d.name} to favourites`} onClick={() => A.toggleFav(d.id)}><Ic n="heart" s={19} fill={fav ? 'var(--spice)' : 'none'} c={fav ? 'var(--spice)' : 'currentColor'} /></button>
    </div>
  );
}

export const ORDER_STATUS = { new: ['Waiting for restaurant', 'gold'], prep: ['Preparing', 'warn'], ready: ['Ready for pickup', 'ok'], pickedup: ['On the way', 'ok'], delivered: ['Delivered', 'ok'], declined: ['Declined', 'danger'], cancelled: ['Cancelled', 'danger'], rejected: ['Rejected', 'danger'] };
export const FINISHED = ['delivered', 'declined', 'cancelled', 'rejected'];
