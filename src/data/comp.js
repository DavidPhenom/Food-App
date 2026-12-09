/* Compensation catalogue and service targets. Amounts and hours are starting values that you set; none is a legal figure. */
import * as CS from './cases.js';
export const TYPES = { credit: 'FoodVerse credit (naira)', delivery: 'Free delivery on next order', note: 'Apology only' };
export const defComp = () => ({
  n: 0,
  items: [
    { id: 'CI-1', label: 'Apology credit', type: 'credit', max: 1000, on: true },
    { id: 'CI-2', label: 'Late order credit', type: 'credit', max: 1500, on: true },
    { id: 'CI-3', label: 'Free delivery next order', type: 'delivery', max: 0, on: true },
    { id: 'CI-4', label: 'Apology message', type: 'note', max: 0, on: true },
  ],
  offers: [],                         // { id, item, label, type, amount, caseId, order, to, note, by, at }
  cfg: { dailyCap: 5000 },            // most credit one admin may give in a day: a starting value
  sla: Object.fromEntries(Object.keys(CS.KINDS).map(k => [k, k === 'safety' ? 4 : 24])),   // hours to close a case: starting values
});
export const compOf = s => s.comp || defComp();
export const givenToday = (C, email, now = Date.now()) => C.offers.filter(o => o.by === email && now - o.at < 864e5).reduce((n, o) => n + (o.amount || 0), 0);
export const breaches = (s, now = Date.now()) => { const C = compOf(s); return CS.casesOf(s).list.filter(c => c.status !== 'closed' && C.sla[c.kind] > 0 && CS.ageH(c, now) >= C.sla[c.kind]); };
