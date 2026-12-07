import React, { useState, useEffect } from 'react';
import { toast, saveFile } from '../../core/ui';
import { useAdmin, Badge, Btn, Drawer, Table, Card } from './ui';
import { transactions, dt } from './data';

/* Statement reconciliation: compare a provider or bank statement (CSV) with FoodVerse's own records.
   It matches on reference first (an order or contract ID inside the statement reference), then on amount within a day. */
export function parseCsv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',' || ch === ';' || ch === '\t') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x.trim())) rows.push(row); row = []; }
    else cur += ch;
  }
  row.push(cur); if (row.some(x => x.trim())) rows.push(row);
  return rows;
}
const num = x => { const n = parseFloat(String(x).replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : NaN; };
const pick = (head, names) => head.findIndex(h => names.some(n => h.toLowerCase().replace(/[^a-z]/g, '').includes(n)));
export function readStatement(text) {
  const t = parseCsv(text); if (t.length < 2) return { error: 'The file needs a header row and at least one transaction.' };
  const head = t[0], ci = { ref: pick(head, ['reference', 'ref', 'narration', 'description', 'id']), amount: pick(head, ['amount', 'credit', 'debit', 'value']), date: pick(head, ['date', 'time', 'paid']), status: pick(head, ['status']) };
  if (ci.amount < 0) return { error: 'No amount column found. Name it "amount".' };
  if (ci.ref < 0) return { error: 'No reference column found. Name it "reference".' };
  const rows = t.slice(1).map((r, i) => ({ n: i + 2, reference: (r[ci.ref] || '').trim(), amount: num(r[ci.amount]), date: ci.date >= 0 ? new Date(r[ci.date]).getTime() : NaN, status: ci.status >= 0 ? (r[ci.status] || '').trim() : '' })).filter(r => r.reference || !Number.isNaN(r.amount));
  const bad = rows.filter(r => Number.isNaN(r.amount)); if (bad.length) return { error: `Row ${bad[0].n} has an amount that is not a number.` };
  return { rows };
}
export function matchStatement(s, rows) {
  const ours = transactions(s).filter(t => ['payment', 'refund', 'payout'].includes(t.kind) && t.amount > 0), used = new Set(), out = { matched: [], mismatch: [], statementOnly: [], duplicates: [], ourOnly: [] };
  const seen = {}; rows.forEach(r => { const k = r.reference.toLowerCase(); (seen[k] = seen[k] || []).push(r); });
  Object.values(seen).forEach(g => { if (g.length > 1 && g[0].reference) g.slice(1).forEach(r => out.duplicates.push({ ...r, first: g[0].n })); });
  const dupRows = new Set(out.duplicates.map(r => r.n));
  rows.forEach(r => {
    if (dupRows.has(r.n)) return;
    const a = Math.abs(r.amount), low = r.reference.toLowerCase();
    let hit = ours.find(t => !used.has(t.key) && t.ref && low.includes(String(t.ref).toLowerCase()) && (t.kind !== 'payment' || r.amount >= 0));
    if (hit && Math.abs(hit.amount - a) > 0.5) { used.add(hit.key); out.mismatch.push({ ...r, tx: hit, diff: a - hit.amount }); return; }
    if (!hit) hit = ours.find(t => !used.has(t.key) && Math.abs(t.amount - a) < 0.5 && (Number.isNaN(r.date) || Math.abs(t.ts - r.date) <= 864e5 * 1.5));
    if (hit) { used.add(hit.key); out.matched.push({ ...r, tx: hit }); } else out.statementOnly.push(r);
  });
  out.ourOnly = ours.filter(t => !used.has(t.key) && !['held', 'refunded'].includes(t.status));
  return out;
}

export function StatementImport({ onClose }) {
  const { s } = useAdmin(), [text, setText] = useState(''), [res, setRes] = useState(null), [err, setErr] = useState('');
  useEffect(() => { const k = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const run = () => { const p = readStatement(text); if (p.error) { setErr(p.error); setRes(null); return; } setErr(''); setRes(matchStatement(s, p.rows)); };
  const file = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { setText(t); }); };
  const money = n => '₦' + (r => r.toLocaleString('en-NG', { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 }))(+Number(n).toFixed(2));
  const issues = res ? res.mismatch.length + res.statementOnly.length + res.duplicates.length + res.ourOnly.length : 0;
  const exportCsv = () => { const L = []; res.matched.forEach(r => L.push(['matched', r.reference, r.amount, r.tx.id, ''])); res.mismatch.forEach(r => L.push(['amount differs', r.reference, r.amount, r.tx.id, 'statement minus ours ' + r.diff])); res.statementOnly.forEach(r => L.push(['not in FoodVerse', r.reference, r.amount, '', ''])); res.duplicates.forEach(r => L.push(['duplicate', r.reference, r.amount, '', 'same reference as row ' + r.first])); res.ourOnly.forEach(t => L.push(['not on statement', t.ref, t.amount, t.id, t.label])); const esc = x => '"' + String(x ?? '').replace(/"/g, '""') + '"'; saveFile('reconciliation.csv', 'result,reference,amount,transaction,note\n' + L.map(r => r.map(esc).join(',')).join('\n'), 'Reconciliation saved'); };
  return (<Drawer wide title="Reconcile a statement" sub="Compare a bank or Paystack statement with FoodVerse's records" onClose={onClose}>
    <details className="av-explain" open><summary>What is reconciliation, and how does this work?</summary><p>Your bank or Paystack keeps its own record of money that moved. FoodVerse keeps another. Reconciling compares them line by line so differences show up before they turn into losses.</p>
      <ol style={{ margin: '6px 0 6px 18px' }}><li>Download a statement from your bank or the Paystack dashboard as CSV and upload it here, or paste it.</li><li>Each statement line is matched first by its reference (an order or booking ID inside the reference text), then by amount within a day and a half.</li><li>You get five groups: <b>Matched</b> (agree), <b>Amount differs</b> (same reference, different money), <b>On the statement but not in FoodVerse</b> (money you cannot explain), <b>In FoodVerse but not on the statement</b> (a payment or payout the bank never saw) and <b>Duplicates</b> (the same reference twice).</li><li>Anything outside Matched needs a person to look. This tool only reads and compares. It changes nothing and nothing leaves your browser.</li></ol></details>
    <p className="av-hint">Upload a CSV or paste it. It needs a header row with a reference column and an amount column; date and status are used when present. Nothing leaves your browser.</p>
    <div className="row" style={{ gap: 8, margin: '8px 0' }}><input type="file" accept=".csv,text/csv,text/plain" onChange={file} aria-label="Statement file" /></div>
    <textarea className="av-input" rows={6} value={text} onChange={e => setText(e.target.value)} placeholder={'reference,date,amount,status\nFV-ABC123 HC-20418,2026-10-20,125000,success'} aria-label="Statement CSV" />
    <div className="row" style={{ gap: 8, marginTop: 10 }}><Btn kind="pri" disabled={!text.trim()} onClick={run}>Compare</Btn>{res && <Btn icon="download" onClick={exportCsv}>Export result</Btn>}</div>
    {err && <div className="av-note bad">{err}</div>}
    {res && <div className="av-stack" style={{ marginTop: 14 }}>
      <div className="av-note">{res.matched.length} matched · {issues} need attention</div>
      {res.mismatch.length > 0 && <Card title="Amount differs" pad={false}><Table rows={res.mismatch.map(r => ({ ...r, id: 'm' + r.n }))} cols={[{ k: 'r', h: 'Statement', r: r => <><b>{r.reference}</b><div className="sub">row {r.n}</div></> }, { k: 'a', h: 'Statement', right: true, r: r => money(r.amount) }, { k: 'o', h: 'FoodVerse', right: true, r: r => money(r.tx.amount) }, { k: 'd', h: 'Difference', right: true, r: r => <Badge kind="red">{money(r.diff)}</Badge> }]} /></Card>}
      {res.statementOnly.length > 0 && <Card title="On the statement, not in FoodVerse" pad={false}><Table rows={res.statementOnly.map(r => ({ ...r, id: 's' + r.n }))} cols={[{ k: 'r', h: 'Reference', r: r => <><b>{r.reference || '–'}</b><div className="sub">row {r.n}</div></> }, { k: 'a', h: 'Amount', right: true, r: r => money(r.amount) }, { k: 'd', h: 'Date', r: r => (Number.isNaN(r.date) ? '–' : dt(r.date)) }]} /></Card>}
      {res.ourOnly.length > 0 && <Card title="In FoodVerse, not on the statement" pad={false}><Table rows={res.ourOnly.map(t => ({ ...t, id: t.key }))} cols={[{ k: 'i', h: 'Transaction', r: t => <><b className="mono">{t.id}</b><div className="sub">{t.label} · {t.ref}</div></> }, { k: 'a', h: 'Amount', right: true, r: t => money(t.amount) }, { k: 'd', h: 'Date', r: t => dt(t.ts) }]} /></Card>}
      {res.duplicates.length > 0 && <Card title="Duplicate references on the statement" pad={false}><Table rows={res.duplicates.map(r => ({ ...r, id: 'd' + r.n }))} cols={[{ k: 'r', h: 'Reference', r: r => <><b>{r.reference}</b><div className="sub">row {r.n}, first seen on row {r.first}</div></> }, { k: 'a', h: 'Amount', right: true, r: r => money(r.amount) }]} /></Card>}
      {res.matched.length > 0 && <Card title="Matched" pad={false}><Table rows={res.matched.map(r => ({ ...r, id: 'k' + r.n }))} tone={() => 'green'} cols={[{ k: 'r', h: 'Statement', r: r => <b>{r.reference}</b> }, { k: 'i', h: 'FoodVerse', r: r => <span className="mono">{r.tx.id}</span> }, { k: 'a', h: 'Amount', right: true, r: r => money(r.amount) }]} /></Card>}
    </div>}
  </Drawer>);
}
