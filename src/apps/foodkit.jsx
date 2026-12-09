import React, { useState } from 'react';
import { A, restOf } from '../store';
import { matchDish } from '../engine/match';
import { Pill, Art, Ic, useNav, naira } from '../core/ui';

export const FD = "'Fredoka','Nunito',system-ui,sans-serif";
export const Text = ({ value, onChange, rows = 3, placeholder, label }) => <div className="input" style={{ height: 'auto', padding: '12px 16px' }}><textarea rows={rows} style={{ flex: 1, background: 'none', border: 0, outline: 0, resize: 'none' }} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={label} /></div>;

export const conflictsOf = (d, user) => (d.al || []).filter(a => (user.allergens || []).includes(a));
export const restPaused = (s, id) => id === ((s.rest && s.rest.id) || 'royal') && s.rest.open && (s.rest.pausedUntil || 0) > Date.now();
export const restOpen = (s, id) => (id === ((s.rest && s.rest.id) || 'royal') ? s.rest.open && !restPaused(s, id) : true);

export function MatchPill({ d, user }) {
  const m = matchDish(d, user);
  if (!m) return <Pill icon="info">No nutrition info</Pill>;
  if (m.conflicts.length) return <Pill kind="danger" icon="alert">Contains {m.conflicts.join(', ').toLowerCase()}</Pill>;
  return <Pill kind={m.score >= 75 ? 'ok' : m.score >= 50 ? 'gold' : ''}>{m.score}% match</Pill>;
}

/* One dish row, used on home, search, restaurant and favourites. */
export const sayNaira = n => `${Number(n || 0).toLocaleString('en-NG')} naira`;
export const dishSay = (d, s) => { const r = restOf(d.rest), cf = conflictsOf(d, s.user), lvl = (s.ui.access || {}).detail || 'normal', warn = cf.length ? ` Contains ${cf.join(' and ')}, which you avoid.` : '';
  if (lvl === 'brief') return `${d.name}, ${sayNaira(d.price)}.${d.on ? '' : ' Not available.'}${warn}`;
  const more = lvl === 'detailed' ? `${d.desc || d.blurb ? ' ' + (d.desc || d.blurb) + '.' : ''}${(d.al || []).length ? ' Allergens: ' + d.al.join(', ') + '.' : ' No listed allergens.'}` : '';
  return `${d.name}, from ${r ? r.short : 'the restaurant'}, ${sayNaira(d.price)}.${d.on ? '' : ' Not available now.'}${warn}${more} Double tap to open.`; };
export const restSay = (r, s) => `${r.name}, ${r.cuisine}, ${r.area}. ${restOpen(s, r.id) ? 'Open now' : 'Closed now'}. Rated ${r.rating}, about ${r.time} minutes. Double tap to open.`;
export function DishRow({ d, s, onOpen }) {
  const nav = useNav(), r = restOf(d.rest), fav = s.user.favourites.includes(d.id), cf = conflictsOf(d, s.user);
  const open = () => { A.ui({ dish: d.id }); onOpen ? onOpen(d) : nav.go('detail', { id: d.id }); };
  return (
    <div className="card row" style={{ padding: 10, gap: 12, opacity: d.on ? 1 : .6 }}>
      <button type="button" className="row grow" style={{ gap: 12, textAlign: 'left', minWidth: 0 }} onClick={open} aria-label={`Open ${d.name}`} aria-description={dishSay(d, s)}>
        <div aria-hidden="true" style={{ width: 76, height: 76, borderRadius: 16, overflow: 'hidden', flex: 'none', position: 'relative' }}><Art k={d.art} photo={d.photo} h={76} />{!d.on && <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.45)', color: '#fff', fontSize: 11, fontWeight: 700, display: 'grid', placeItems: 'center' }}>Sold out</div>}</div>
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

/* Honest caution for people with allergies who order from restaurants. */
export function AllergyNote({ user, compact }) {
  const nav = useNav(), [open, setOpen] = useState(!compact);
  const al = user.allergens || [];
  if (!al.length) return null;
  return (
    <div className="card" style={{ padding: 14, background: 'var(--gold-bg)', boxShadow: 'none' }} role="note">
      <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
        <Ic n="info" s={19} c="var(--gold)" style={{ marginTop: 1, flex: 'none' }} />
        <div className="grow" style={{ fontSize: 13.5, lineHeight: 1.45 }}>
          <b>A note on {al.map(a => a.toLowerCase()).join(', ')}</b>
          {open && <>
            <div style={{ marginTop: 4 }}>Restaurant kitchens often cook with factory-made seasoning cubes, spice mixes, oils and sauces. Their full ingredient lists are not always known to the cook, so a dish can contain traces of an allergen that no one has listed. Flags here only cover what the restaurant has declared.</div>
            <div style={{ marginTop: 6 }}>If your allergy is severe, or a reaction would be urgent, we suggest hiring a private chef. They submit every ingredient and label for your approval before cooking, under a contract.</div>
            <button type="button" className="btn sm" style={{ marginTop: 10 }} onClick={() => nav.reset('chefs')}><Ic n="chef" s={16} />Hire a private chef</button>
          </>}
          {compact && <button type="button" className="link" style={{ display: 'block', marginTop: open ? 8 : 2 }} onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read more'}</button>}
        </div>
      </div>
    </div>
  );
}
