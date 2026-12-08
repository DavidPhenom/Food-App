import { kobo, r2, addM, subM, sameM, ltM, parseMoney } from '../../src/data/money.js';
/* Checks that run on the server, where every phone's orders and payouts are visible.
   Everything here is a signal for a person to look at. Nothing here blocks, cancels or punishes anyone by itself. */
import fs from 'node:fs';
import path from 'node:path';

const MIN = 60e3, H = 36e5, DAY = 864e5;

/* ---------- backup settings: whether the server copies its data by itself, how often, how many copies it keeps ---------- */
export const BACKUP_EVERY = [1, 3, 6, 12, 24, 72, 168];
export const backupCfg = d => { const c = d.backupCfg || {}; return { auto: c.auto !== false, everyH: BACKUP_EVERY.includes(c.everyH) ? c.everyH : 24, keep: Math.max(3, Math.min(60, Number(c.keep) || 14)) }; };
export const backupDue = (d, now) => { const c = backupCfg(d); if (!c.auto) return false; const last = (d.backupLog || []).filter(x => x.kind === 'backup' && x.ok).slice(-1)[0]; return !last || now - last.ts >= c.everyH * H; };

/* ---------- alerts: things that need a person soon ---------- */
export function alerts(d, now, integrityProblems = []) {
  const out = [], ack = d.alertAck || {}, add = (id, sev, title, detail) => out.push({ id, sev, title, detail, ack: ack[id] || null });
  for (const o of d.outbox || []) {
    if (o.status === 'failed') add('xfer-failed:' + o.id, 'high', 'A ' + o.kind + ' could not be sent', `${o.kind} of ₦${o.amount} (${o.reference}) failed after ${o.attempts} tries${o.error ? ': ' + o.error : ''}. Nobody has been paid or refunded by it.`);
    else if ((o.status === 'pending' || o.status === 'retry') && now - (o.ts || now) > 10 * MIN) add('xfer-stuck:' + o.id, 'medium', 'A ' + o.kind + ' is waiting too long', `${o.kind} ${o.reference} has been queued for ${Math.round((now - o.ts) / MIN)} minutes.`);
  }
  for (const l of d.ledger || []) if (l.type === 'withdrawal') {
    if (l.status === 'approval_pending' && now - l.ts > 24 * H) add('payout-wait:' + l.id, 'medium', 'A payout is waiting for approval', `${l.id} of ₦${l.amount} has waited more than a day.`);
    if (l.status === 'paid' && !l.recon && now - (l.providerAt || l.ts) > 3 * DAY) add('payout-unmatched:' + l.id, 'low', 'A paid payout is not matched to a statement', `${l.id} of ₦${l.amount} was reported paid more than 3 days ago.`);
    if (l.recon && l.recon.status === 'mismatch') add('payout-diff:' + l.id, 'high', 'A payout differs from the statement', `${l.id}: expected ₦${l.recon.expected}, statement shows ₦${l.recon.observed}.`);
  }
  for (const p of integrityProblems) add('ledger:' + (p.contractId || 'x') + ':' + (p.kind || 'chain'), 'high', 'Escrow and ledger disagree', `Contract ${p.contractId}: ${p.kind || 'integrity check failed'}.`);
  for (const o of d.orders || []) if (o.status === 'new' && o.pay && o.pay.status === 'paid' && now - (o.pay.paidAt || o.ts) > 20 * MIN && (!o.sched || now > o.sched - 90 * MIN)) add('order-unaccepted:' + o.id, 'medium', 'A paid order has not been accepted', `${o.id} was paid ${Math.round((now - (o.pay.paidAt || o.ts)) / MIN)} minutes ago and the restaurant has not answered.`);
  const cfg = backupCfg(d), b = (d.backupLog || []).filter(x => x.kind === 'backup' && x.ok).slice(-1)[0];
  if (!b) add('backup-none', 'medium', 'No backup has been taken', 'Take one in Live server → Backups, and test a restore.');
  else if (now - b.ts > Math.max(26, cfg.everyH * 2 + 2) * H) add('backup-old', 'medium', 'The last backup is too old', cfg.auto ? 'Automatic backups should have run by now. Check the server disk and logs.' : 'Automatic backups are switched off and the last copy is old.');
  const t = (d.backupLog || []).filter(x => x.kind === 'test' && x.ok).slice(-1)[0];
  if (b && (!t || now - t.ts > 30 * DAY)) add('backup-untested', 'low', 'No restore test in the last 30 days', 'A backup nobody has tried to restore is only a hope.');
  const rank = { high: 0, medium: 1, low: 2 };
  return out.sort((a, c) => rank[a.sev] - rank[c.sev]);
}

/* ---------- risk: reasons to look at an account, added up as points. A score is never proof. ---------- */
export function risk(d, now) {
  const who = {}, add = (key, label, pts, why) => { (who[key] = who[key] || { key, label, points: 0, reasons: [] }); who[key].points += pts; who[key].reasons.push({ pts, why }); };
  const orders = d.orders || [], mail = id => ((d.users || []).find(u => u.id === id) || {}).email || id;
  const by = (list, f) => list.reduce((m, x) => { const k = f(x); if (k) (m[k] = m[k] || []).push(x); return m; }, {});
  for (const [cid, l] of Object.entries(by(orders.filter(o => o.status === 'cancelled' && now - o.ts < 14 * DAY), o => o.custId))) if (l.length >= 3) add(cid, mail(cid), 25, `${l.length} orders cancelled in 14 days`);
  for (const [cid, l] of Object.entries(by(orders.filter(o => o.promoCode && now - o.ts < 14 * DAY), o => o.custId))) if (l.length >= 4) add(cid, mail(cid), 15, `Used a promo code on ${l.length} orders in 14 days`);
  /* linked accounts: several customer accounts that share a phone, a delivery address or a device */
  const link = (rows, kind, pts) => { for (const [k, l] of Object.entries(by(rows, r => r.k))) { const ids = [...new Set(l.map(r => r.id))]; if (ids.length >= 3) ids.forEach(id => add(id, mail(id), pts, `${ids.length} accounts share the same ${kind}`)); } };
  link(orders.filter(o => o.snap && o.snap.drop).map(o => ({ k: o.snap.drop.trim().toLowerCase(), id: o.custId })), 'delivery address', 10);
  link(Object.entries(d.devices || {}).flatMap(([dev, ids]) => ids.map(id => ({ k: dev, id }))), 'phone or browser', 20);
  /* providers: one bank account receiving for several providers */
  const dest = by((d.outbox || []).filter(o => o.kind === 'payout' && o.bank), o => o.bank.accountNumber + '/' + o.bank.bankCode);
  for (const [k, l] of Object.entries(dest)) { const ids = [...new Set(l.map(o => o.providerId))]; if (ids.length >= 2) ids.forEach(id => add('provider:' + id, 'provider ' + id, 30, `Bank account ····${k.slice(6, 10)} is used by ${ids.length} providers`)); }
  /* stronger rules */
  const HOUR = 3600e3, paid = orders.filter(o => o.status !== 'unpaid' && o.status !== 'expired'), total = o => Number(o.total) || 0;
  { // velocity: many orders in one hour
    for (const [cid, l] of Object.entries(by(orders.filter(o => now - o.ts < 7 * DAY), o => o.custId))) { const t = l.map(o => o.ts).sort((x, y) => x - y); let best = 0; for (let i = 0, j = 0; i < t.length; i++) { while (t[i] - t[j] > HOUR) j++; best = Math.max(best, i - j + 1); } if (best >= 4) add(cid, mail(cid), 20, `${best} orders placed within one hour`); }
  }
  { // a brand-new account with a large first order
    const made = Object.fromEntries((d.users || []).map(u => [u.id, u.createdAt || 0])), first = {};
    for (const o of [...orders].sort((x, y) => x.ts - y.ts)) if (!first[o.custId]) first[o.custId] = o;
    for (const [cid, o] of Object.entries(first)) if (made[cid] && o.ts - made[cid] < 2 * DAY && total(o) >= HIGH_ORDER && now - o.ts < 14 * DAY) add(cid, mail(cid), 20, `First order on a new account was large (${total(o).toLocaleString('en-NG')})`);
  }
  { // refunds: a customer who keeps getting money back
    const refunded = new Set((d.ledger || []).filter(l => l.type === 'refund' && now - l.ts < 30 * DAY).map(l => l.contractId));
    for (const [cid, l] of Object.entries(by(orders.filter(o => refunded.has(o.id) && o.status !== 'declined'), o => o.custId))) if (l.length >= 3) add(cid, mail(cid), 25, `${l.length} refunds in 30 days that the restaurant did not cause`);
  }
  { // payments that never complete: card testing or abandoned orders
    for (const [cid, l] of Object.entries(by(orders.filter(o => (o.status === 'expired' || o.status === 'unpaid') && now - o.ts < DAY), o => o.custId))) if (l.length >= 4) add(cid, mail(cid), 20, `${l.length} orders in a day that were never paid`);
  }
  { // the same rider and the same customer, again and again
    const pairs = by(orders.filter(o => o.status === 'delivered' && o.courier && o.courier.id && now - o.ts < 30 * DAY), o => o.custId + '|' + o.courier.id);
    for (const [k, l] of Object.entries(pairs)) if (l.length >= 4) { const [cid, rid] = k.split('|'); add(cid, mail(cid), 15, `Same rider delivered ${l.length} of their orders in 30 days`); add('courier:' + rid, 'rider ' + (l[0].courier.name || rid), 20, `Delivered ${l.length} orders to the same customer in 30 days`); }
  }
  { // a restaurant ordering from itself
    const restUsers = (d.users || []).filter(u => u.role === 'restaurant' && u.providerId);
    for (const ru of restUsers) {
      const own = orders.filter(o => o.rest === ru.providerId && paid.includes(o) && (o.custEmail === ru.email || Object.values(d.devices || {}).some(ids => ids.includes(ru.id) && ids.includes(o.custId))));
      if (own.length >= 2) add('provider:' + ru.providerId, 'provider ' + ru.providerId, 35, `${own.length} orders look like they were placed by the restaurant itself (same email or phone)`);
    }
  }
  { // a restaurant that declines a lot
    for (const [rid, l] of Object.entries(by(orders.filter(o => now - o.ts < 14 * DAY && o.status !== 'unpaid' && o.status !== 'expired'), o => o.rest))) { const dec = l.filter(o => o.status === 'declined').length; if (l.length >= 10 && dec / l.length >= 0.3) add('provider:' + rid, 'provider ' + rid, 15, `Declined ${dec} of ${l.length} orders in 14 days`); }
  }
  const cases = d.riskCases || {};
  const rows = Object.values(who).map(w => ({ ...w, points: Math.min(100, w.points), level: w.points >= 50 ? 'high' : w.points >= 25 ? 'medium' : 'low' }));
  let hidden = 0; const out = [];
  for (const r of rows) { const c = cases[r.key]; if (c && c.status === 'dismissed' && c.until > now && r.points < (c.points || 0) + 20) { hidden++; continue; } out.push(c ? { ...r, case: c } : r); }
  out.sort((a, b) => (b.case && b.case.status === 'confirmed' ? 1 : 0) - (a.case && a.case.status === 'confirmed' ? 1 : 0) || b.points - a.points);
  out.hidden = hidden; return out;
}
const HIGH_ORDER = 50000;

/* ---------- bank or provider statement: CSV with a reference, an amount and optionally a date ---------- */
export function parseStatement(csv) {
  const lines = String(csv || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean); if (lines.length < 2) return { error: 'The file needs a header line and at least one row.' };
  const split = l => { const o = []; let cur = '', q = false; for (const c of l) { if (c === '"') q = !q; else if (c === ',' && !q) { o.push(cur.trim()); cur = ''; } else cur += c; } o.push(cur.trim()); return o; };
  const head = split(lines[0]).map(h => h.toLowerCase());
  const ref = head.findIndex(h => /ref|narration|description|transfer/.test(h)), amt = head.findIndex(h => /amount|debit|value/.test(h));
  if (ref < 0 || amt < 0) return { error: 'The header needs a reference column and an amount column.' };
  if (lines.length > 2001) return { error: 'Up to 2,000 rows at a time.' };
  const rows = lines.slice(1).map((l, i) => { const c = split(l), n = r2(Number(String(c[amt]).replace(/[^0-9.\-]/g, ''))); return { line: i + 2, ref: c[ref] || '', amount: Number.isFinite(n) ? Math.abs(n) : NaN }; });
  return { rows };
}
/* Match each row to a payout whose id or provider reference appears in the row's reference. A matching amount is "matched"; a different one is recorded as a difference. */
export function matchStatement(d, rows, who, now) {
  const res = { matched: 0, mismatch: 0, unmatched: [], skipped: 0 };
  const pay = (d.ledger || []).filter(l => l.type === 'withdrawal');
  for (const r of rows) {
    if (!Number.isFinite(r.amount)) { res.unmatched.push({ line: r.line, ref: r.ref, why: 'No readable amount' }); continue; }
    const l = pay.find(x => { const pr = ((d.outbox || []).find(o => o.ledgerId === x.id) || {}).providerRef; return r.ref.includes(x.id) || (pr && r.ref.includes(pr)); });
    if (!l) { res.unmatched.push({ line: r.line, ref: r.ref, why: 'No payout has this reference' }); continue; }
    if (l.status !== 'paid') { res.unmatched.push({ line: r.line, ref: r.ref, why: 'That payout is ' + l.status + ', not paid' }); continue; }
    if (l.recon) { res.skipped++; continue; }
    const diff = subM(r.amount, l.amount); l.recon = { status: diff === 0 ? 'matched' : 'mismatch', expected: l.amount, observed: r.amount, diff, statementRef: r.ref.slice(0, 80), by: who, at: now };
    diff === 0 ? res.matched++ : res.mismatch++;
  }
  return res;
}

/* ---------- recall: orders that held a dish, so the people who received it can be told ---------- */
export function recallOrders(d, text, days, now) {
  const q = String(text || '').trim().toLowerCase(); if (q.length < 3) return [];
  const since = now - Math.max(1, Math.min(90, Number(days) || 7)) * DAY;
  return (d.orders || []).filter(o => o.ts >= since && !['cancelled', 'declined', 'expired', 'unpaid'].includes(o.status) && (o.items || []).some(i => String(i.name || i.id).toLowerCase().includes(q)));
}

/* ---------- backups: copies of the database file, and a test that opens one without touching live data ---------- */
export function takeBackup(dir, now, keep = 14, copyDir = '') {
  const src = path.join(dir, 'db.json'), bdir = path.join(dir, 'backups'); fs.mkdirSync(bdir, { recursive: true });
  const name = 'db-' + new Date(now).toISOString().replace(/[:.]/g, '-') + '.json'; fs.copyFileSync(src, path.join(bdir, name));
  const all = fs.readdirSync(bdir).filter(f => /^db-.*\.json$/.test(f)).sort(); while (all.length > keep) fs.unlinkSync(path.join(bdir, all.shift()));
  let copied = false; if (copyDir) { try { fs.mkdirSync(copyDir, { recursive: true }); fs.copyFileSync(path.join(bdir, name), path.join(copyDir, name)); copied = true; } catch (e) { /* reported as not copied */ } }
  return { name, bytes: fs.statSync(path.join(bdir, name)).size, copied };
}
export const listBackups = dir => { const b = path.join(dir, 'backups'); try { return fs.readdirSync(b).filter(f => /^db-.*\.json$/.test(f)).sort().reverse().map(f => ({ name: f, bytes: fs.statSync(path.join(b, f)).size })); } catch (e) { return []; } };
export function testBackup(dir, name, integrityOf, auditFn) {
  if (!/^db-[\w\-]+\.json$/.test(name)) return { ok: false, problems: ['Not a backup file name.'] };
  let j; try { j = JSON.parse(fs.readFileSync(path.join(dir, 'backups', name), 'utf8')); } catch (e) { return { ok: false, problems: ['The backup cannot be read: ' + e.message] }; }
  return testBackupData(j, integrityOf, auditFn);
}
/* The same test for a copy that is already in memory (used when copies live in the database, not in files). */
export function testBackupData(j, integrityOf, auditFn) {
  if (!j || typeof j !== 'object') return { ok: false, problems: ['The backup cannot be read.'] };
  const problems = []; for (const k of ['users', 'contracts', 'ledger', 'outbox', 'audit']) if (!Array.isArray(j[k])) problems.push('Missing list: ' + k);
  if (!problems.length) { for (const p of auditFn(j, integrityOf)) problems.push('Ledger problem on ' + (p.contractId || '?') + ' (' + (p.kind || 'integrity') + ')'); }
  return { ok: problems.length === 0, problems, counts: { users: (j.users || []).length, contracts: (j.contracts || []).length, orders: (j.orders || []).length, ledger: (j.ledger || []).length } };
}

export const readBackup = (dir, name) => { if (!/^db-[\w\-]+\.json$/.test(name)) return null; try { return JSON.parse(fs.readFileSync(path.join(dir, 'backups', name), 'utf8')); } catch (e) { return null; } };
