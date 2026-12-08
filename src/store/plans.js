import * as C from '../engine/contract';
import * as PL from '../engine/plan';
import { isoDay, addDays } from '../core/format';
import { S, T, set } from './core';
import { chefOf, chefName, cRole, discountsFor, bumpPromo, patchBooking, ev, pushN } from './selectors';
import { A } from './actions';
import { extraSync } from './server';
import { dayDrop, bindA } from './dayaddr';

/* Hire plans (see engine/plan.js). Each session is an ordinary contract with its own escrow, so payment always goes
   through FoodVerse and release, dispute and cancellation rules need no special cases. */
const OPEN = ['requested', 'countered', 'accepted', 'ing_sub', 'ing_ok', 'cooking', 'delivering', 'delivered', 'disputed'];
const clashes = (chef, date) => (chef.full || []).includes(date);
function make(s, chef, h, dates, planId, startNo, ofN, first, p) {
  const id0 = 20500 + s.counter, out = [];
  dates.forEach((date, i) => {
    const addr = s.user.addresses.find(a => a.id === h.addressId) || s.user.addresses[0];
    const dd = PL.dayDraft(h, p, date);
    let b = C.newBooking({ id: 'HC-' + (id0 + i), chef, draft: { ...dd, ...dayDrop(s, chef, h, dd), discounts: first && i === 0 ? discountsFor(s, 'chef', chef.id, h.promo) : null, area: dayDrop(s, chef, h, dd).area || addr.line.split(',')[1]?.trim() || 'Lagos' }, user: s.user });
    b = { ...b, planId, planNo: startNo + i, planOf: ofN };
    out.push(b);
  });
  return out;
}
/* On a device that did not make the plan, the sessions arrive from the server tagged with their plan; rebuild the plan so it shows as one. */
const rebuild = async () => { const miss = {}; (S.bookings || []).forEach(b => { if (b.planId && !(S.plans || []).some(p => p.id === b.planId)) (miss[b.planId] = miss[b.planId] || []).push(b); }); const ids = Object.keys(miss); if (!ids.length) return;
  set(s => ({ ...s, plans: [...ids.map(id => { const l = miss[id].sort((a, b) => (a.planSeq || 0) - (b.planSeq || 0)); return { id, chefId: l[0].chefId || l[0].providerId, kind: l.length > 1 ? 'custom' : 'one', start: l[0].date, days: [], bookingIds: l.map(b => b.id), status: 'active', createdAt: l[0].createdAt || Date.now(), notice: null, renewals: 0, fromServer: true }; }), ...(s.plans || [])] })); };
const LIVE = ['requested', 'countered', 'accepted', 'ing_sub', 'ing_ok'];
/* the same dish in the other sessions of the same plan is answered once for all of them */
const quoteTargets = (b, dish) => (b.planId ? S.bookings.filter(x => x.planId === b.planId) : [b]).filter(x => (x.menu.dishes || []).some(d => C.sameDish(d, dish)) && LIVE.includes(x.status) && !x.server);
export function install_plans() {
  bindA(A);
  extraSync.push(rebuild);
  Object.assign(A, {
    /* customer: one signature for every session; every session's money is held by FoodVerse straight away */
    submitPlan: () => {
      if (S.session.guest) return { error: 'Create a free account to order.', guest: true };
      const h = S.ui.hire, chef = chefOf(S, h.chefId), p = h.plan || { kind: 'one' };
      if (!h.confirmed) return { error: 'Please confirm your allergy information is accurate.' };
      if (!p || p.kind === 'one') return A.submitHire();
      const bad = PL.check({ ...p, time: h.time }, chef); if (bad.length) return { error: bad[0] };
      const dates = PL.bookNow(p), clash = dates.find(d => clashes(chef, d, PL.dayDraft(h, p, d).time));
      if (clash) return { error: `${chef.name.replace('Chef ', '')} has no room left on ${clash}. Pick another day.` };
      const planId = 'HP-' + (30100 + (S.plans || []).length), list = make(S, chef, h, dates, planId, 1, dates.length, true, p);
      const phased = p.kind === 'phased', allDates = PL.datesFor(p);
      /* the plan keeps its own meal definition so later phases and permanent-role renewals use the same meals and prices */
      const { plan: _pl, confirmed: _cf, ...base } = h;
      const plan = { id: planId, chefId: chef.id, kind: p.kind, start: allDates[0], days: p.days || [], bookingIds: list.map(b => b.id), status: 'active', createdAt: Date.now(), notice: null, renewals: 0, base, per: p.per || {}, week: p.week || {},
        phases: phased ? PL.phasesOf(p).map((ph, i) => ({ ...ph, state: i === 0 ? 'booked' : 'scheduled', bookingIds: i === 0 ? list.map(b => b.id) : [] })) : null };
      const total = list.reduce((t, b) => t + b.price.total, 0);
      set(s => {
        let n = bumpPromo({ ...s, counter: s.counter + list.length, bookings: [...list, ...s.bookings], plans: [plan, ...(s.plans || [])], user: h.saveRules ? { ...s.user, rulebook: h.rules } : s.user, ui: { ...s.ui, booking: list[0].id, hire: null } }, list[0].discounts);
        n = pushN(n, cRole(list[0]), { title: 'New hire plan', body: `${list[0].alias} wants you for ${PL.KINDS[p.kind].toLowerCase()}: ${list.length} sessions from ${dates[0]}${phased ? ' (first phase of ' + allDates.length + ')' : ''}. Accept the plan once and every session is confirmed.`, icon: 'bolt', screen: 'crequest', params: { booking: list[0].id } });
        return pushN(n, 'customer', { title: 'Plan sent', body: `${chef.name} has ${C.RESPOND_HOURS} hours to respond. ₦${total.toLocaleString('en-NG')} for ${list.length} sessions is held by FoodVerse and released one session at a time.`, icon: 'shield', screen: 'booking', params: { booking: list[0].id } });
      });
      return { ok: true, id: list[0].id, plan: planId };
    },
    /* chef: accept or decline the whole plan with one set of ticks */
    planAccept: (planId, acks) => {
      const p = PL.planOf(S, planId); if (!p) return { error: 'Plan not found.' };
      const open = PL.sessionsOf(S, p).filter(b => ['requested', 'countered'].includes(b.status)); if (!open.length) return { error: 'Nothing is waiting for an answer.' };
      const miss = open[0].hardIds.filter(x => !acks.includes(x)); if (miss.length) return { error: `Tick all ${open[0].hardIds.length} "must follow" rules first.` };
      const oq = [...new Set(open.flatMap(b => b.server ? [] : C.openQuotes(chefOf(S, b.chefId), b)))]; if (oq.length) return { error: `Confirm, price or decline ${oq.length === 1 ? 'the new dish' : oq.length + ' new dishes'} first: ${oq.join(', ')}.` };
      const fail = open.map(b => A.chefAccept(b.id, b.hardIds)).find(r => r && r.error); if (fail) return { error: fail.error };
      return { ok: true, n: open.length };
    },
    planDecline: (planId, reason) => {
      const p = PL.planOf(S, planId); if (!p) return { error: 'Plan not found.' };
      PL.sessionsOf(S, p).filter(b => ['requested', 'countered'].includes(b.status)).forEach(b => A.chefDecline(b.id, reason || 'Plan declined'));
      set(s => ({ ...s, plans: s.plans.map(x => (x.id === planId ? { ...x, status: 'declined' } : x)) })); return { ok: true };
    },
    /* permanent role: pay for the next four weeks; the chef's acceptance of the plan covers them (standing agreement) */
    planRenew: planId => {
      const p = PL.planOf(S, planId); if (!p || p.kind !== 'ongoing') return { error: 'Only a permanent role renews.' };
      if (p.notice) return { error: 'This role is ending, so it cannot be renewed.' };
      const l = PL.sessionsOf(S, p), last = l[l.length - 1]; if (!last) return { error: 'No sessions yet.' };
      if (l.some(b => b.status === 'requested')) return { error: 'The chef has not accepted this plan yet.' };
      const chef = chefOf(S, p.chefId), from = addDays(1, new Date(last.date + 'T12:00:00')), dates = PL.datesFor({ kind: 'ongoing', start: isoDay(from), days: p.days });
      const nb = make(S, chef, { ...last, addressId: last.addressId, rules: last.rules, mode: last.mode, time: last.time, portions: last.portions, guests: last.guests, hours: last.hours, menu: last.menu, pay: last.pay }, dates, planId, l.length + 1, l.length + dates.length, false, p);
      const signed = nb.map(b => { let y = ev(b, 'CHEF_SIGNED', 'chef', { hash: b.hash, plan: planId, standing: true }); return { ...y, status: 'accepted', ack: b.hardIds, tAcc: T() }; });
      set(s => {
        const n = { ...s, counter: s.counter + signed.length, bookings: [...signed, ...s.bookings], plans: s.plans.map(x => (x.id === planId ? { ...x, bookingIds: [...x.bookingIds, ...signed.map(b => b.id)], renewals: (x.renewals || 0) + 1 } : x)) };
        return pushN(n, cRole(last), { title: 'Plan renewed', body: `${signed.length} more sessions from ${dates[0]} are paid and booked.`, icon: 'check', screen: 'booking', params: { booking: signed[0].id } });
      });
      return { ok: true, n: signed.length, total: signed.reduce((t, b) => t + b.price.total, 0) };
    },

    /* customer: change booked sessions (meal, time, size) or skip them, with the notice period and the new price applied.
       Everything is checked first and applied together, so a refused change leaves the plan untouched. */
    /* ---- dishes the chef does not have on their list: the chef confirms the guide price, names their own, or says they do not cook it ---- */
    chefQuote: (id, dish, action, each) => {
      const b = S.bookings.find(x => x.id === id); if (!b || !b.chefId) return { error: 'Booking not found.' };
      if (S.session.role === 'customer') return { error: 'Only the chef answers a dish price.' };
      if (b.server) return { error: 'Dish prices on live-server bookings are not available yet.' };
      const chef = chefOf(S, b.chefId), key = (b.menu.dishes || []).find(d => C.sameDish(d, dish)); if (!key) return { error: 'That dish is not in this order.' };
      const st = C.quoteOf(chef, b, key); if (!st || !['asked', 'proposed'].includes(st.status)) return { error: 'This dish price is already settled.' };
      const guide = st.guide != null ? st.guide : st.each, price = Math.round(+each);
      if (action === 'price' && (!Number.isFinite(price) || price < 0 || price > 50000)) return { error: 'Enter a price per portion between ₦0 and ₦50,000.' };
      const act = action === 'price' && price === guide ? 'confirm' : action, targets = quoteTargets(b, key), fm = x => '₦' + Math.abs(x).toLocaleString('en-NG');
      let refund = 0;
      set(s => { let n = s;
        targets.forEach(x => { const cf = chefOf(n, x.chefId), cur = n.bookings.find(z => z.id === x.id);
          let y = cur, line;
          if (act === 'confirm') { y = { ...cur, dishPrices: { ...(cur.dishPrices || {}), [key]: guide }, dishQuotes: { ...(cur.dishQuotes || {}), [key]: { status: 'confirmed', each: guide, guide } } }; line = `${chefName(n, cur)} confirmed ${key} at ${fm(guide)} per portion.`; }
          else if (act === 'price') { y = { ...cur, dishQuotes: { ...(cur.dishQuotes || {}), [key]: { status: 'proposed', each: price, guide } } }; line = `${chefName(n, cur)} priced ${key} at ${fm(price)} per portion (guide ${fm(guide)}). Accept the price or remove the dish.`; }
          else { const r = PL.applyPatch(cf, cur, { dishes: (cur.menu.dishes || []).filter(d => d !== key) }); y = { ...r.y, dishQuotes: { ...(cur.dishQuotes || {}), [key]: { status: 'declined' } } }; refund += -r.delta; line = `${chefName(n, cur)} does not cook ${key}, so it was taken off the order.${r.delta ? ` ${fm(r.delta)} is back in your wallet.` : ''}`; y.escrow = { ...cur.escrow, held: cur.escrow.held + r.delta, refunded: cur.escrow.refunded + (r.delta < 0 ? -r.delta : 0) }; }
          if (act !== 'price') { y.hash = C.fingerprint(y); }
          y = ev(y, 'DISH_QUOTE', 'chef', { dish: key, action: act, each: act === 'price' ? price : guide });
          const th = 'booking:' + x.id; n = { ...n, bookings: n.bookings.map(z => z.id === x.id ? y : z), msgs: { ...n.msgs, [th]: [...(n.msgs[th] || []), { from: 'system', text: line, ts: T() }] } };
        });
        if (refund > 0) { const w = n.wallet || { balance: 0, tx: [] }, bal = Math.round((w.balance + refund) * 100) / 100; n = { ...n, wallet: { ...w, balance: bal, tx: [{ id: 'WT-' + (w.tx.length + 1), ts: Date.now(), kind: 'refund', amount: refund, balance: bal, ref: id, why: key + ' not cooked by the chef' }, ...w.tx].slice(0, 200) } }; }
        return pushN(n, 'customer', { title: act === 'price' ? 'Chef priced a dish' : act === 'decline' ? 'A dish was taken off' : 'Dish price confirmed', body: `${chefName(s, b)}: ${key}${act === 'price' ? ' is ' + fm(price) + ' per portion. Tap to accept or remove it.' : act === 'decline' ? ' is not cooked by the chef.' : ' confirmed at ' + fm(guide) + '.'}`, icon: 'tag', screen: 'booking', params: { booking: id }, alert: act !== 'confirm' });
      });
      return { ok: true, action: act, days: targets.length, refund };
    },
    /* the customer answers the chef's own price for a dish: accept (the extra comes from the wallet) or take the dish off */
    customerQuote: (id, dish, accept) => {
      const b = S.bookings.find(x => x.id === id); if (!b || !b.chefId) return { error: 'Booking not found.' };
      if (S.session.role !== 'customer') return { error: 'Only the customer answers this.' };
      if (b.server) return { error: 'Dish prices on live-server bookings are not available yet.' };
      const chef = chefOf(S, b.chefId), key = (b.menu.dishes || []).find(d => C.sameDish(d, dish)), st = key && C.quoteOf(chef, b, key);
      if (!st || st.status !== 'proposed') return { error: 'There is no price waiting for you on this dish.' };
      const targets = quoteTargets(b, key).filter(x => (C.quoteOf(chefOf(S, x.chefId), x, key) || {}).status === 'proposed'), fm = x => '₦' + Math.abs(x).toLocaleString('en-NG');
      const plan = targets.map(x => { const cf = chefOf(S, x.chefId); if (accept) { const y = { ...x, dishPrices: { ...(x.dishPrices || {}), [key]: st.each }, dishQuotes: { ...(x.dishQuotes || {}), [key]: { status: 'confirmed', each: st.each, guide: st.guide } } }; const pr = C.priceFor(cf, y); return { x, y: { ...y, price: pr }, d: Math.round((pr.total - x.price.total) * 100) / 100 }; }
        const r = PL.applyPatch(cf, x, { dishes: (x.menu.dishes || []).filter(d => d !== key) }); return { x, y: { ...r.y, dishQuotes: { ...(x.dishQuotes || {}), [key]: { status: 'declined' } } }, d: r.delta }; });
      const delta = Math.round(plan.reduce((t, p) => t + p.d, 0) * 100) / 100, wb = (S.wallet && S.wallet.balance) || 0;
      if (delta > 0 && wb < delta) return { error: `This costs ${fm(delta)} more and your wallet has ${fm(wb)}. Add at least ${fm(Math.round((delta - wb) * 100) / 100)} to your wallet, then accept.`, short: Math.round((delta - wb) * 100) / 100 };
      set(s => { let n = s;
        plan.forEach(({ y, d, x }) => { const z = { ...y, hash: C.fingerprint(y), escrow: { ...x.escrow, held: x.escrow.held + d, refunded: x.escrow.refunded + (d < 0 ? -d : 0) } }; const th = 'booking:' + x.id, line = accept ? `You accepted ${key} at ${fm(st.each)} per portion.` : `You took ${key} off the order.`;
          n = { ...n, bookings: n.bookings.map(q => q.id === x.id ? ev(z, 'DISH_QUOTE', 'customer', { dish: key, action: accept ? 'accepted' : 'removed', each: st.each }) : q), msgs: { ...n.msgs, [th]: [...(n.msgs[th] || []), { from: 'system', text: line + (d ? ` ${d > 0 ? fm(d) + ' more, paid from the wallet.' : fm(d) + ' back to the wallet.'}` : ''), ts: T() }] } }; });
        if (delta) { const w = n.wallet || { balance: 0, tx: [] }, bal = Math.round((w.balance - delta) * 100) / 100; n = { ...n, wallet: { ...w, balance: bal, tx: [{ id: 'WT-' + (w.tx.length + 1), ts: Date.now(), kind: delta > 0 ? 'spend' : 'refund', amount: -delta, balance: bal, ref: id, why: (delta > 0 ? 'Chef price for ' : 'Removed ') + key }, ...w.tx].slice(0, 200) } }; }
        return pushN(n, cRole({ chefId: b.chefId }), { title: accept ? 'Dish price accepted' : 'Dish taken off', body: `${b.alias || 'The customer'} ${accept ? 'accepted ' + fm(st.each) + ' for ' + key : 'removed ' + key}.`, icon: 'check', screen: 'cjob', params: { booking: id } });
      });
      return { ok: true, delta, days: plan.length };
    },
    /* customer: add, remove or re-split the dishes of ONE booking after it is made (for example dishes agreed in the chat).
       The price follows the chef's rates, the difference comes out of the wallet (or goes back to it), and the chef is told in the chat. */
    bookingChange: (id, patch) => {
      const b = S.bookings.find(x => x.id === id); if (!b || !b.chefId) return { error: 'Booking not found.' };
      if (S.session.role !== 'customer') return { error: 'Only the customer changes the order.' };
      const lock = PL.changeLock(b, Date.now()); if (lock) return { error: lock };
      const chef = chefOf(S, b.chefId || b.providerId); if (!chef) return { error: 'Chef not found.' };
      const gone0 = ((patch && patch.dishes) || []).find(x => (b.dishQuotes || {})[x] && b.dishQuotes[x].status === 'declined' && !(b.menu.dishes || []).includes(x)); if (gone0) return { error: `${chef.name} does not cook ${gone0}.` };
      const r = PL.applyPatch(chef, b, patch || {}), d = r.delta, wb = (S.wallet && S.wallet.balance) || 0, fm = x => '₦' + Math.abs(x).toLocaleString('en-NG');
      if (!d && JSON.stringify(r.y.menu) === JSON.stringify(b.menu)) return { error: 'Nothing to change.' };
      if (d > 0 && wb < d) return { error: `This costs ${fm(d)} more and your wallet has ${fm(wb)}. Add at least ${fm(Math.round((d - wb) * 100) / 100)} to your wallet, then try again.`, short: Math.round((d - wb) * 100) / 100 };
      const before = b.menu.dishes || [], after = r.y.menu.dishes || [], add = after.filter(x => !before.includes(x)), gone = before.filter(x => !after.includes(x));
      const est = add.filter(x => C.isEstimate ? C.isEstimate(chef, x) : false);
      const line = [add.length ? 'Added ' + add.join(', ') + (est.length ? ' (price is a guide, you can counter it)' : '') : '', gone.length ? 'Removed ' + gone.join(', ') : '', `Order total now ${fm(r.y.price.total)}${d ? (d > 0 ? ` (${fm(d)} more, paid from the wallet)` : ` (${fm(d)} back to the wallet)`) : ''}.`].filter(Boolean).join('. ');
      set(s => {
        let n = patchBooking(s, id, x => { const z = { ...r.y, hash: C.fingerprint(r.y), escrow: { ...x.escrow, held: x.escrow.held + d, refunded: x.escrow.refunded + (d < 0 ? -d : 0) } }; return ev(z, 'SESSION_CHANGED', 'customer', { date: z.date, time: z.time, dishes: (z.menu.dishes || []).length, delta: d, hash: z.hash }); });
        if (d) { const w = s.wallet || { balance: 0, tx: [] }, bal = Math.round((w.balance - d) * 100) / 100; n = { ...n, wallet: { ...w, balance: bal, tx: [{ id: 'WT-' + (w.tx.length + 1), ts: Date.now(), kind: d > 0 ? 'spend' : 'refund', amount: -d, balance: bal, ref: id, why: (d > 0 ? 'Extra dishes for ' : 'Lower price on ') + id }, ...w.tx].slice(0, 200) } }; }
        const th = 'booking:' + id; n = { ...n, msgs: { ...n.msgs, [th]: [...(n.msgs[th] || []), { from: 'system', text: line, ts: T() }] } };
        return pushN(n, cRole({ chefId: b.chefId || b.providerId }), { title: 'Order updated in chat', body: `${b.alias || 'The customer'}: ${line}`, icon: 'bolt', screen: 'cjob', params: { booking: id } });
      });
      return { ok: true, delta: d, total: r.y.price.total, added: add, removed: gone };
    },
    planChange: (planId, edits) => {
      const p = PL.planOf(S, planId); if (!p) return { error: 'Plan not found.' };
      if (S.session.role !== 'customer') return { error: 'Only the customer changes the plan.' };
      const chef = chefOf(S, p.chefId), now = Date.now(), list = []; let delta = 0, refund = 0;
      for (const e of edits || []) {
        const b = S.bookings.find(x => x.id === e.id && x.planId === planId); if (!b) return { error: 'One of those sessions is not part of this plan.' };
        const lock = PL.changeLock(b, now); if (lock) return { error: `${b.date}: ${lock}` };
        if (e.patch && e.patch.skip) { refund += b.escrow.held; list.push({ b, skip: true }); continue; }
        const r = PL.applyPatch(chef, b, e.patch || {}); delta += r.delta; list.push({ b, y: r.y, delta: r.delta });
      }
      if (!list.length) return { error: 'Nothing to change.' };
      const net = Math.round((delta - refund) * 100) / 100, wb = (S.wallet && S.wallet.balance) || 0, fm = x => '₦' + x.toLocaleString('en-NG');
      if (net > 0 && wb < net) return { error: `These changes cost ${fm(net)} more and your wallet has ${fm(wb)}. Add at least ${fm(Math.round((net - wb) * 100) / 100)} to your wallet, then try again.`, short: Math.round((net - wb) * 100) / 100 };
      set(s => {
        let n = s;
        if (net) { const w = s.wallet || { balance: 0, tx: [] }, bal = Math.round((w.balance - net) * 100) / 100; n = { ...n, wallet: { ...w, balance: bal, tx: [{ id: 'WT-' + (w.tx.length + 1), ts: Date.now(), kind: net > 0 ? 'spend' : 'refund', amount: -net, balance: bal, ref: planId, why: net > 0 ? 'Extra for plan ' + planId : 'Lower price on plan ' + planId }, ...w.tx].slice(0, 200) } }; }
        list.forEach(({ b, y, skip, delta: d }) => {
          n = patchBooking(n, b.id, x => {
            if (skip) return ev({ ...x, status: 'cancelled', escrow: { ...x.escrow, refunded: x.escrow.refunded + x.escrow.held, held: 0 } }, 'CANCELLED', 'customer', { reason: 'Skipped by the customer', plan: planId });
            const z = { ...y, hash: C.fingerprint(y), escrow: { ...x.escrow, held: x.escrow.held + d, refunded: x.escrow.refunded + (d < 0 ? -d : 0) } };
            return ev(z, 'SESSION_CHANGED', 'customer', { date: z.date, time: z.time, dishes: (z.menu.dishes || []).length, delta: d, hash: z.hash });
          });
        });
        const moved = list.filter(x => !x.skip).length, skipped = list.length - moved;
        n = pushN(n, cRole({ chefId: p.chefId }), { title: 'Plan changed', body: `${list[0].b.alias} changed ${moved ? moved + ' session' + (moved > 1 ? 's' : '') : ''}${moved && skipped ? ' and skipped ' : skipped ? 'skipped ' : ''}${skipped ? skipped + ' session' + (skipped > 1 ? 's' : '') : ''} in plan ${planId}. Prices follow your rates.`, icon: 'bolt', screen: 'cjob', params: { booking: list[0].b.id } });
        return n;
      });
      return { ok: true, n: list.length, delta, refund };
    },
    /* customer: change the dates, meals or label of phases that are not booked yet (free: nothing is held for them) */
    planScheduled: (planId, patch) => {
      const p = PL.planOf(S, planId); if (!p || !(p.phases || p.kind === 'ongoing')) return { error: 'This plan has no later phases.' };
      const booked = new Set(PL.sessionsOf(S, p).map(b => b.date));
      const phases = !p.phases ? null : patch.phases ? patch.phases.map(ph => { const old = p.phases.find(x => x.id === ph.id); return old && old.state === 'booked' ? old : { ...ph, state: 'scheduled', bookingIds: [] }; }) : p.phases;
      const chk = phases ? PL.check({ kind: 'phased', phases, time: p.base.time, per: p.per, week: p.week }, chefOf(S, p.chefId), 0) : []; if (chk.length) return { error: chk[0] };
      const per = { ...p.per }; Object.entries(patch.per || {}).forEach(([d, v]) => { if (!booked.has(d)) { if (v && Object.keys(v).length) per[d] = v; else delete per[d]; } });
      set(s => ({ ...s, plans: s.plans.map(x => (x.id === planId ? { ...x, ...(phases ? { phases } : {}), per, week: patch.week || x.week } : x)) }));
      return { ok: true };
    },
    /* customer: book and pay the next phase. The chef answers it like a plan: accept once and every session is confirmed. */
    planPhaseBook: (planId, phaseId) => {
      const p = PL.planOf(S, planId); if (!p || !p.phases) return { error: 'This plan has no later phases.' };
      const ph = p.phases.find(x => x.id === phaseId); if (!ph) return { error: 'Phase not found.' }; if (ph.state === 'booked') return { error: 'This phase is already booked.' };
      if (p.status === 'declined') return { error: 'The chef declined this plan.' };
      if (PL.sessionsOf(S, p).some(b => b.status === 'requested')) return { error: 'The chef has not answered the earlier phase yet.' };
      const chef = chefOf(S, p.chefId), dates = PL.specDates(ph); if (!dates.length) return { error: 'This phase has no dates.' };
      const soon = dates.find(d => PL.canChange({ status: 'requested', date: d, time: PL.dayDraft(p.base, p, d).time }, Date.now()) === false); if (soon) return { error: `${soon} is less than ${PL.CHANGE_NOTICE_H} hours away. Move that phase's dates later.` };
      const clash = dates.find(d => clashes(chef, d, PL.dayDraft(p.base, p, d).time)); if (clash) return { error: `${chef.name.replace('Chef ', '')} has no room left on ${clash}.` };
      const have = PL.sessionsOf(S, p).length, list = make(S, chef, p.base, dates, planId, have + 1, have + dates.length, false, p), total = list.reduce((t, b) => t + b.price.total, 0);
      set(s => {
        let n = { ...s, counter: s.counter + list.length, bookings: [...list, ...s.bookings], plans: s.plans.map(x => (x.id === planId ? { ...x, bookingIds: [...x.bookingIds, ...list.map(b => b.id)], phases: x.phases.map(y => (y.id === phaseId ? { ...y, state: 'booked', bookingIds: list.map(b => b.id) } : y)) } : x)) };
        n = pushN(n, cRole({ chefId: p.chefId }), { title: 'Next phase of a hire plan', body: `${list[0].alias} booked ${ph.label || 'the next phase'}: ${list.length} sessions from ${dates[0]}. Accept the phase once and every session is confirmed.`, icon: 'bolt', screen: 'crequest', params: { booking: list[0].id } });
        return pushN(n, 'customer', { title: 'Phase booked', body: `₦${total.toLocaleString('en-NG')} for ${list.length} sessions is held by FoodVerse until ${chef.name} accepts.`, icon: 'shield', screen: 'booking', params: { booking: list[0].id } });
      });
      return { ok: true, n: list.length, total, id: list[0].id };
    },
    /* either side ends a permanent role with notice; sessions after the notice date are cancelled and refunded in full */
    planNotice: (planId, by) => {
      const p = PL.planOf(S, planId); if (!p || p.kind !== 'ongoing') return { error: 'Only a permanent role needs notice.' };
      if (p.notice) return { error: 'Notice has already been given.' };
      const ends = isoDay(addDays(PL.NOTICE_DAYS)), l = PL.sessionsOf(S, p).filter(b => b.date > ends && ['accepted', 'requested'].includes(b.status));
      set(s => {
        let n = { ...s, plans: s.plans.map(x => (x.id === planId ? { ...x, notice: { by, at: Date.now(), ends } } : x)) };
        l.forEach(b => { n = patchBooking(n, b.id, x => ev({ ...x, status: 'cancelled', escrow: { ...x.escrow, refunded: x.escrow.held, held: 0 } }, 'CANCELLED', by === 'chef' ? 'chef' : 'customer', { reason: 'Notice period ended', plan: planId })); });
        return pushN(n, by === 'chef' ? 'customer' : cRole({ chefId: p.chefId }), { title: 'Permanent role ending', body: `Notice was given. The last working day is ${ends}. Later sessions were cancelled and refunded in full.`, icon: 'alert', screen: 'booking', params: { booking: p.bookingIds[0] } });
      });
      return { ok: true, ends, refunded: l.length };
    },
  });
}
