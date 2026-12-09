import * as FL from '../data/fleets';
import { S, set } from './core';
import { admLog } from './selectors';
import { DENY, allow } from './gov';
import { A } from './actions';
import { srvOn, tokenOf, req, extraSync, srvSync } from './server';

/* Fleet services: riders under a fleet, identifiable on every delivery. A fleet manages its own riders; FoodVerse
   operations can do the same and can suspend a rider or a whole fleet. Every change is logged with a reason. */
const myFleet = () => FL.fleets(S).find(f => f.email.toLowerCase() === String(S.session.email || '').toLowerCase()) || null;
const may = f => !!f && ((S.session.role === 'partner' && myFleet() && myFleet().id === f.id) || allow('fleet') || allow('*'));
const put = (fid, fn, action, target, detail) => set(s => { const n = { ...s, partners: { ...s.partners, list: s.partners.list.map(p => (p.id === fid ? fn(p) : p)) } }; return action ? admLog(n, action, target, detail) : n; });
/* Live server: the fleet registry, rider IDs, suspension and delivery tracing live on the server, so every device and the admin team see one copy. */
const live = role => srvOn() && !!tokenOf(role);
const fromServer = (code, r) => ({ id: r.riderId, uid: r.id, name: r.name, phone: r.phone || '', email: r.email, vehicle: r.vehicle || 'Motorbike', plate: r.plate || '', status: r.status === 'disabled' ? 'removed' : r.status, reason: r.reason || undefined, since: r.since || Date.now(), server: true, trips: r.trips });
export const fleetServer = { creds: null };
async function fleetSync(role) {
  if (role === 'partner' && live('fleet')) {
    const f = myFleet(); if (!f) return;
    const r = await req('GET', '/fleet/riders', null, 'fleet'), tr = await req('GET', '/fleet/trace', null, 'fleet'), sd = await req('GET', '/fleet/standins', null, 'fleet').catch(() => ({ standins: [] }));
    set(s => ({ ...s, fleetTrace: { ...(s.fleetTrace || {}), [f.id]: tr.deliveries }, partners: { ...s.partners, list: s.partners.list.map(p => (p.id === f.id ? { ...p, standins: sd.standins, serverCode: r.fleet, riders: r.riders.map(x => fromServer(r.fleet, x)), ...(r.status === 'suspended' ? { suspended: true } : {}) } : p)) } }));
  }
  if (role === 'courier' && live('courier') && S.fleetMe && S.fleetMe.fleet) { const sd = await req('GET', '/fleet/standins', null, 'courier').catch(() => null); if (sd) set(s => ({ ...s, fleetMe: { ...s.fleetMe, standins: sd.standins } })); }
  if (role === 'admin' && live('admin')) {
    const r = await req('GET', '/admin/fleets', null, 'admin'); set(s => ({ ...s, fleetAdmin: r.fleets }));
  }
}
extraSync.push(fleetSync);
const srvFail = e => ({ error: e.message || 'The server refused that.' });
export function install_fleets() {
  A.fl = {
    mine: myFleet,
    /* the fleet and rider the signed-in courier is, or null */
    me: () => { if (S.session.role !== 'courier') return null; const l = FL.findByEmail(S, S.session.email); if (l) return l; const m = S.fleetMe; return m && m.fleet && String(m.email || '').toLowerCase() === String(S.session.email || '').toLowerCase() ? { fleet: { id: m.fleet, name: m.fleet, status: 'active' }, rider: { riderId: m.riderId, id: m.riderId, status: m.status, email: m.email } } : null; },
    addRider: (fid, f) => {
      const fl = S.partners.list.find(p => p.id === fid && FL.isFleet(p)); if (!fl) return { error: 'Fleet not found.' }; if (!may(fl)) return DENY; if (fl.status !== 'active') return { error: 'This fleet is not active yet.' };
      const name = String(f.name || '').trim(), phone = String(f.phone || '').trim(), email = String(f.email || '').trim().toLowerCase(), plate = String(f.plate || '').trim().toUpperCase(), vehicle = String(f.vehicle || '').trim();
      if (name.length < 3) return { error: 'Enter the rider\'s full name.' }; if (!/^\+?[0-9 ]{8,16}$/.test(phone)) return { error: 'Enter a phone number.' }; if (!/^\S+@\S+\.\S+$/.test(email)) return { error: 'Enter the email the rider signs in with.' };
      if (!['Motorbike', 'Bicycle', 'Car', 'Tricycle'].includes(vehicle)) return { error: 'Choose the vehicle.' }; if (vehicle !== 'Bicycle' && plate.length < 4) return { error: 'Enter the plate number.' };
      const taken = FL.findByEmail(S, email); if (taken) return { error: taken.fleet.id === fid ? 'That rider is already in your fleet.' : 'That rider already works for ' + taken.fleet.name + '. They must be removed there first.' };
      const id = FL.riderId(fl, FL.nextRiderNo(fl)); put(fid, p => ({ ...p, riders: [...(p.riders || []), { id, name, phone, email, vehicle, plate: plate || 'No plate', status: 'active', since: Date.now() }] }), 'fleet.rider.add', fl.name + ' ' + id, name); return { ok: true, id };
    },
    setStatus: (fid, rid, status, reason) => {
      const fl = S.partners.list.find(p => p.id === fid && FL.isFleet(p)); if (!fl) return { error: 'Fleet not found.' }; if (!may(fl)) return DENY; const r = (fl.riders || []).find(x => x.id === rid); if (!r) return { error: 'Rider not found.' };
      if (!['active', 'suspended', 'removed'].includes(status)) return { error: 'Unknown status.' }; if (r.status === status) return { error: 'Already ' + status + '.' }; if (r.status === 'removed') return { error: 'A removed rider has to be added again.' };
      const why = String(reason || '').trim(); if (status !== 'active' && why.length < 8) return { error: 'Say why (at least 8 characters). The rider and FoodVerse can see it.' };
      put(fid, p => ({ ...p, riders: p.riders.map(x => (x.id === rid ? { ...x, status, reason: status === 'active' ? undefined : why, statusAt: Date.now(), statusBy: S.session.email || '' } : x)) }), 'fleet.rider.' + status, fl.name + ' ' + rid, why || 'Reinstated');
      /* a rider who is suspended or removed goes offline at once */
      if (status !== 'active' && S.courier && String(S.courier.name) === r.name) set(s => ({ ...s, courier: { ...s.courier, online: false } })); return { ok: true };
    },
    stats: (fid, rid) => { const fl = S.partners.list.find(p => p.id === fid), r = fl && (fl.riders || []).find(x => x.id === rid); return fl && r ? FL.stats(S, fl, r) : null; },
    trace: (fid, rid) => { const fl = S.partners.list.find(p => p.id === fid), r = fl && (fl.riders || []).find(x => x.id === rid); return fl && r ? FL.ordersOf(S, fl, r).sort((a, b) => (b.t0 || 0) - (a.t0 || 0)) : []; },
  };
  /* with the live server on, adding riders and changing status goes to the server first; the screen refreshes from its answer */
  { const add = A.fl.addRider, st = A.fl.setStatus, tr = A.fl.trace;
    A.fl.addRider = (fid, f) => {
      const fl = S.partners.list.find(p => p.id === fid && FL.isFleet(p));
      if (!(fl && S.session.role === 'partner' && live('fleet'))) return add(fid, f);
      const name = String(f.name || '').trim(), email = String(f.email || '').trim().toLowerCase(); if (name.length < 3) return { error: 'Enter the rider\'s full name.' }; if (!/^\S+@\S+\.\S+$/.test(email)) return { error: 'Enter the email the rider will sign in with.' };
      const pw = 'Fv-' + Math.random().toString(36).slice(2, 8) + Math.floor(10 + Math.random() * 89);
      req('POST', '/fleet/riders', { name, email, password: pw, phone: f.phone }, 'fleet').then(r => { fleetServer.creds = { riderId: r.riderId, email, password: pw }; return srvSync(); }).catch(e => { fleetServer.creds = { error: e.message }; srvSync(); });
      return { ok: true, pending: true };
    };
    A.fl.setStatus = (fid, rid, status, reason) => {
      const fl = S.partners.list.find(p => p.id === fid && FL.isFleet(p)), r = fl && (fl.riders || []).find(x => x.id === rid);
      if (!(r && r.server && live(S.session.role === 'admin' ? 'admin' : 'fleet'))) return st(fid, rid, status, reason);
      if (!['active', 'suspended'].includes(status)) return { error: 'The live server supports active and suspended.' };
      const why = String(reason || '').trim(); if (status === 'suspended' && why.length < 8) return { error: 'Say why (at least 8 characters). The rider and FoodVerse can see it.' };
      req('POST', `/fleet/riders/${r.uid}/status`, { status, reason: why }, S.session.role === 'admin' ? 'admin' : 'fleet').then(srvSync).catch(e => srvSync());
      return { ok: true, pending: true };
    };
    A.fl.trace = (fid, rid) => { const rows = ((S.fleetTrace || {})[fid] || []).filter(x => x.riderId === rid); return rows.length || !(S.fleetTrace || {})[fid] ? (rows.length ? rows.map(x => ({ id: x.order, status: x.status, t0: x.at, courier: { riderId: x.riderId, name: x.rider, ...(x.standin ? { sub: x.standin } : {}) } })) : tr(fid, rid)) : []; };
  }
  /* Stand-ins: anyone who makes a delivery without being the rider it was assigned to is stamped on it with who they are, who stood them in and why. */
  A.fl.standins = fid => { const fl = S.partners.list.find(p => p.id === fid && FL.isFleet(p)); return fl ? (fl.standins || []) : ((S.fleetMe && S.fleetMe.standins) || []); };
  A.fl.addStandin = (fid, f) => {
    const fl = S.partners.list.find(p => p.id === fid && FL.isFleet(p)); if (!fl) return { error: 'Fleet not found.' }; if (!may(fl)) return DENY; if (fl.status !== 'active') return { error: 'This fleet is not active yet.' };
    const name = String(f.name || '').trim(), phone = String(f.phone || '').trim(); if (name.length < 3) return { error: 'Enter the stand-in\'s full name.' }; if (!/^\+?[0-9 ]{7,16}$/.test(phone)) return { error: 'Enter a phone number.' };
    if (fl.serverCode && S.session.role === 'partner' && live('fleet')) { req('POST', '/fleet/standins', { name, phone, idRef: String(f.idRef || '').trim() }, 'fleet').then(srvSync).catch(() => srvSync()); return { ok: true, pending: true }; }
    const id = fl.code + '-S' + String((fl.standins || []).length + 1).padStart(2, '0'); put(fid, p => ({ ...p, standins: [...(p.standins || []), { id, name, phone, idRef: String(f.idRef || '').trim(), at: Date.now() }] }), 'fleet.standin.add', fl.name + ' ' + id, name); return { ok: true, id };
  };
  A.standin = (orderId, f) => {
    const o = S.orders.find(x => x.id === orderId), l = A.fl.me(); if (!o || !o.courier) return { error: 'No delivery to hand over.' }; if (!l) return { error: 'Only fleet riders can hand a delivery to a stand-in. Release the order instead.' }; if (['delivered', 'cancelled'].includes(o.status)) return { error: 'This order is closed.' };
    const reason = String(f.reason || '').trim(); if (reason.length < 8) return { error: 'Say why someone else is making this delivery (at least 8 characters).' };
    const reg = f.standinId ? A.fl.standins(l.fleet.id).find(x => x.id === f.standinId) : null; if (f.standinId && !reg) return { error: 'That stand-in is not on your fleet list.' };
    const name = reg ? reg.name : String(f.name || '').trim(), phone = reg ? reg.phone : String(f.phone || '').trim(); if (!reg && (name.length < 3 || phone.length < 7)) return { error: 'Enter the stand-in\'s full name and phone number.' };
    if (o.server && live('courier')) return req('POST', `/orders/${orderId}/standin`, { ...(reg ? { standinId: reg.id } : { name, phone }), reason }, 'courier').then(r => { set(s => ({ ...s, orders: s.orders.map(x => (x.id === orderId ? { ...x, courier: { ...x.courier, sub: r.order.courier.sub } } : x)) })); return { ok: true }; }).catch(srvFail);
    const sub = { id: reg ? reg.id : 'UNREG', name, phone, registered: !!reg, reason, at: Date.now(), by: l.rider.id };
    set(s => ({ ...s, orders: s.orders.map(x => (x.id === orderId ? { ...x, courier: { ...x.courier, sub } } : x)) })); return { ok: true, sub };
  };
  /* a rider can only go online or take a job while the fleet and the rider are in good standing; the job is stamped with who did it */
  { const f = A.setOnline; A.setOnline = v => { if (v) { const l = A.fl.me(); if (!FL.canWork(l)) return { error: FL.whyNot(l) }; } return f(v); }; }
  { const f = A.acceptJob; A.acceptJob = id => { const l = A.fl.me(); if (!FL.canWork(l)) return { error: FL.whyNot(l) }; const r = f(id); if (l) set(s => ({ ...s, orders: s.orders.map(o => (o.id === id && o.courier ? { ...o, courier: { ...o.courier, fleet: l.fleet.id, fleetName: l.fleet.name, riderId: l.rider.id } } : o)) })); return r; }; }
}
