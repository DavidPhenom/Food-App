import React from 'react';
import * as K from '../engine/catering';
import { CFG } from '../engine/contract';
import { catererOf, STYLES, ADDONS } from '../data/catering';
import { Pill, Banner, Divider, Ic } from '../core/ui';
import { fmtDate, fmtTime, naira, vatIn, VAT } from '../core/format';
import { Clauses } from './hirekit';

export const cStatus = b => <Pill kind={K.CSTATUS[b.status][1]}>{K.CSTATUS[b.status][0]}</Pill>;
export const catWhen = b => `${fmtDate(b.date)} · ${fmtTime(b.time)}`;
export const styleOf = id => STYLES.find(s => s.id === id) || STYLES[0];
export const pkgOf = b => catererOf(b.catererId).packages.find(p => p.id === b.packageId) || catererOf(b.catererId).packages[0];
export const CClauses = ({ b, open0 }) => <Clauses b={b} secs={K.buildClauses(b, catererOf(b.catererId))} open0={open0} />;

/* How safely a caterer's kitchen can serve a list of allergens. */
export function fitFor(caterer, names) {
  const items = names.map(a => caterer.kitchen.freeFrom.includes(a) ? { a, st: 1, text: `The kitchen is free from ${a.toLowerCase()}.` }
    : caterer.kitchen.handles.includes(a) ? { a, st: 2, text: `Also cooks with ${a.toLowerCase()}. The contract requires a separate, labelled line for your guests.` }
      : { a, st: 1, text: `Does not cook with ${a.toLowerCase()}.` });
  const level = !items.length || items.every(i => i.st === 1) ? 'great' : 'ok';
  return { items, level, label: !items.length ? 'No allergy rules' : level === 'great' ? 'Free-from kitchen' : 'Safe with controls' };
}

/* Guest needs as readable chips. */
export function NeedChips({ needs, privacy }) {
  const al = needs.allergens.filter(a => a.guests > 0);
  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
      {al.map(a => <Pill key={a.name} kind={a.severity === 'severe' ? 'danger' : 'warn'} icon="alert">No {a.name.toLowerCase()} · {a.guests}</Pill>)}
      {needs.veg > 0 && <Pill icon="leaf">{needs.veg} vegetarian</Pill>}
      {needs.halal > 0 && <Pill icon="check">{needs.halal} halal</Pill>}
      {needs.kids > 0 && <Pill icon="users">{needs.kids} kids</Pill>}
      {privacy && privacy.alias && <Pill icon="eyeoff">Alias only</Pill>}
      {privacy && privacy.noPhotos && <Pill icon="camera">No photos</Pill>}
      {privacy && privacy.nda && <Pill icon="lock">NDA</Pill>}
      {!al.length && !needs.veg && !needs.halal && !needs.kids && !(privacy && (privacy.alias || privacy.noPhotos || privacy.nda)) && <span className="xs muted">No special rules</span>}
    </div>
  );
}

export function PriceCard({ price, guests, style, pkgName, children }) {
  return (
    <div className="col sm" style={{ gap: 6 }}>
      <div className="row between"><span className="muted">{pkgName ? `${pkgName} · ` : ''}{guests} guests × {naira(price.perHead)}</span><span className="num">{naira(price.food)}</span></div>
      {price.discount > 0 && <div className="row between xs" style={{ color: 'var(--ok)' }}><span>Group discount {Math.round(price.discount * 100)}% applied ({naira(price.listPerHead)} → {naira(price.perHead)} each)</span></div>}
      {price.lines.map(l => <div key={l.id} className="row between"><span className="muted">{l.label}{l.unit !== 'flat' ? ` × ${l.qty}` : ''}</span><span className="num">{naira(l.amount)}</span></div>)}
      <div className="row between"><span className="muted">Setup and delivery</span><span className="num">{naira(price.delivery)}</span></div>
      {price.offerDisc > 0 && <div className="row between"><span className="muted">Caterer's discount</span><span className="num" style={{ color: 'var(--ok)' }}>-{naira(price.offerDisc)}</span></div>}
      <div className="row between"><span className="muted">FoodVerse fee</span><span className="num">{naira(price.fullFee ?? price.platform)}</span></div>
      {price.feeDisc > 0 && <div className="row between"><span className="muted">FoodVerse offer</span><span className="num" style={{ color: 'var(--ok)' }}>-{naira(price.feeDisc)}</span></div>}
      {price.codeDisc > 0 && <div className="row between"><span className="muted">Promo code</span><span className="num" style={{ color: 'var(--ok)' }}>-{naira(price.codeDisc)}</span></div>}
      {price.platform > 0 && <div className="xs muted" style={{ textAlign: 'right' }}>FoodVerse fee includes {naira(vatIn(price.platform))} VAT ({VAT.pct}%)</div>}
      <Divider />
      <div className="row between"><b>Total</b><b className="num" style={{ fontSize: 17 }}>{naira(price.total)}</b></div>
      <div className="row between xs muted"><span>Deposit, paid when the caterer confirms and held safely ({CFG.depositPct}%)</span><span className="num">{naira(price.deposit)}</span></div>
      <div className="row between xs muted"><span>Balance, settled after the event</span><span className="num">{naira(price.balance)}</span></div>
      {children}
    </div>
  );
}

/* The final menu, with every dish checked against the customer's rules. */
export function MenuList({ list, needs }) {
  const res = K.checkMenu(list, needs);
  return (
    <div>
      {res.conflicts.length > 0 ? <Banner kind="danger">{res.conflicts[0].text}</Banner> : <Banner kind="ok" icon="shield">Automatic check passed: no dish matches {needs.allergens.filter(a => a.guests > 0).length ? needs.allergens.filter(a => a.guests > 0).map(a => a.name.toLowerCase()).join(', ') : 'the rules'}.</Banner>}
      {res.warnings.map((w, i) => <Banner key={i} kind="warn" style={{ marginTop: 8 }}>{w.text}</Banner>)}
      <div className="col" style={{ marginTop: 12 }}>
        {list.map((d, k) => <div key={k} className="row between" style={{ padding: '9px 0', borderTop: k ? '1px solid var(--line)' : 0, gap: 10 }}><b className="sm">{d.name}</b><span className="xs" style={{ color: d.allergens.length ? 'var(--spice)' : 'var(--ok)', fontWeight: 600, textAlign: 'right' }}>{d.allergens.length ? 'Contains ' + d.allergens.join(', ').toLowerCase() : 'No major allergens'}</span></div>)}
      </div>
    </div>
  );
}
export { K, ADDONS, STYLES };
