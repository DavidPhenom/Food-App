import React, { useState, useEffect } from 'react';
import { useStore, A } from '../store';
import { Banner, Ic, Field, TextInput, toast } from '../core/ui';
import { naira } from '../core/format';

/* ---------- before you accept: what is risky about this job, in plain words ---------- */
export function JobBriefing({ b }) {
  const al = ((b.rules && b.rules.allergens) || []), severe = al.filter(a => a.severity === 'severe'), big = b.mode === 'online' ? b.portions >= 20 : b.guests >= 12, far = b.mode === 'onsite' && b.price && b.price.logistics >= 6000;
  const items = [];
  if (severe.length) items.push(['Life-threatening allergy: ' + severe.map(a => a.name).join(', '), 'Use clean, separate tools and boards, change gloves and apron before this dish, and read every label again while shopping.']);
  else if (al.length) items.push(['Allergy rule: ' + al.map(a => a.name).join(', '), 'Keep it out of every dish and check labels.']);
  if (big) items.push([b.mode === 'online' ? `Large order (${b.portions} portions)` : `Large group (${b.guests} guests)`, 'Think about a helper or a second chef, and how many burners and pots you need.']);
  if (far) items.push(['Long trip', 'Allow extra travel time. Cold items go in last, in an insulated carrier.']);
  if (b.mode === 'onsite') items.push(['Cooking in a customer\'s kitchen', 'Ask for photos of the kitchen and the number of burners before you accept, and agree access and parking in chat.']);
  if (!items.length) return null;
  return (
    <div className="card col" style={{ padding: 16, gap: 8 }} data-testid="job-briefing">
      <div className="row" style={{ gap: 8 }}><Ic n="alert" c="var(--warn, #B4440E)" s={20} /><b style={{ fontSize: 16 }}>Know before you accept</b></div>
      {items.map(([t, d]) => <div key={t} className="sm"><b>{t}</b><div className="muted" style={{ marginTop: 2 }}>{d}</div></div>)}
    </div>
  );
}

/* ---------- what the job really pays per hour of work ---------- */
export const hoursOf = b => { const cook = b.mode === 'onsite' ? (b.hours || 3) : Math.max(1.5, Math.round((b.portions || 1) * 0.25 * 2) / 2), shop = b.price && b.price.groceries > 0 ? 1 : 0, trip = b.mode === 'onsite' ? 1.5 : 0; return { cook, shop, trip, total: cook + shop + trip }; };
export function TrueHourly({ b, chef, onUse }) {
  const h = hoursOf(b), earn = b.price.chefFee + (b.mode === 'onsite' ? b.price.logistics : 0), per = Math.round(earn / h.total), want = chef && chef.rate && chef.rate.hour ? chef.rate.hour : 0, floor = want ? Math.round(want * h.total / 500) * 500 : 0, low = want && per < want * 0.8;
  return (
    <div className="card col" style={{ padding: 16, gap: 6 }} data-testid="true-hourly">
      <b style={{ fontSize: 16 }}>What this pays per hour</b>
      <div className="row between sm"><span className="muted">About {h.total} hour{h.total === 1 ? '' : 's'} of real work</span><b className="num">{naira(per)}/h</b></div>
      <div className="xs muted">Cooking {h.cook}h{h.shop ? ' + shopping 1h' : ''}{h.trip ? ' + travel 1.5h' : ''}. An estimate, not a promise.</div>
      {low && <Banner kind="gold" icon="alert">Below your usual {naira(want)}/h. To match it you would ask for about <b>{naira(floor)}</b>.{onUse && <> <button type="button" className="link" onClick={() => onUse(floor)}>Use as my proposed fee</button></>}</Banner>}
      {want > 0 && !low && <div className="xs" style={{ color: 'var(--ok)' }}>In line with your usual {naira(want)}/h.</div>}
    </div>
  );
}

/* ---------- kitchen unit converter ---------- */
const CONV = [['g', 'oz', 0.035274], ['oz', 'g', 28.3495], ['kg', 'lb', 2.20462], ['lb', 'kg', 0.453592], ['ml', 'cup', 0.00422675], ['cup', 'ml', 236.588], ['tbsp', 'ml', 14.7868], ['tsp', 'ml', 4.92892], ['°C', '°F', null], ['°F', '°C', null]];
export const convert = (v, from, to) => { if (from === '°C' && to === '°F') return v * 9 / 5 + 32; if (from === '°F' && to === '°C') return (v - 32) * 5 / 9; const r = CONV.find(c => c[0] === from && c[1] === to); return r ? v * r[2] : null; };
export function Converter() {
  const [v, setV] = useState('100'), [pair, setPair] = useState(0), p = CONV[pair], out = convert(parseFloat(v), p[0], p[1]);
  return (
    <div className="card col" style={{ padding: 14, gap: 8 }} data-testid="converter">
      <b>Unit converter</b>
      <div className="row" style={{ gap: 8 }}>
        <div className="grow" style={{ minWidth: 0 }}><TextInput inputMode="decimal" value={v} onChange={e => setV(e.target.value.replace(/[^\d.\-]/g, ''))} aria-label="Amount" /></div>
        <div className="input" style={{ flex: 'none' }}><select value={pair} onChange={e => setPair(+e.target.value)} aria-label="Convert">{CONV.map((c, i) => <option key={i} value={i}>{c[0]} to {c[1]}</option>)}</select></div>
      </div>
      <div className="d num" style={{ fontSize: 22, fontWeight: 800 }} data-testid="conv-out">{out == null || !isFinite(out) ? '—' : (Math.round(out * 100) / 100) + ' ' + p[1]}</div>
    </div>
  );
}

/* ---------- allergen handling course (4 questions, pass mark 3) ---------- */
export const COURSE = { id: 'allergen', title: 'Allergen handling', pass: 3, rule: 'A recorded allergy is a medical fact. Never swap, reduce or "just a little". Clean tools, change gloves and apron, and recheck every label each time, because brands change recipes.', qs: [
  ['A client says "a little won\'t hurt". What do you do?', ['Follow the recorded allergy and avoid it fully', 'Use a small amount', 'Skip the allergen note'], 0],
  ['You cut raw prawns earlier. What before allergen-free prep?', ['Wipe the board', 'Wash and sanitize tools, change gloves and apron', 'Nothing, they are dry'], 1],
  ['A brand changes its recipe. Do you recheck the label?', ['Yes, every time you shop', 'No, it is the same', 'Only for new brands'], 0],
  ['A guest has swelling lips and trouble breathing. First step?', ['Offer water', 'Call emergency services', 'Wait and watch'], 1],
] };
export function AllergenCourse() {
  const s = useStore(), done = ((s.chefAcct || {}).training || {})[COURSE.id], [a, setA] = useState([]), [sub, setSub] = useState(false), [open, setOpen] = useState(false);
  const score = COURSE.qs.filter((q, i) => a[i] === q[2]).length, pass = score >= COURSE.pass;
  const submit = () => { setSub(true); if (pass) { A.chefCourse(COURSE.id, score); toast('Certified. The badge is on your profile.'); } };
  if (done) return <div className="card row" style={{ padding: 14, gap: 12 }} data-testid="course-done"><Ic n="shield" c="var(--ok)" s={22} /><div className="grow"><b>Allergen handling course passed</b><div className="xs muted">{done.score} of {COURSE.qs.length} · shown as a badge on your profile</div></div></div>;
  return (
    <div className="card col" style={{ padding: 16, gap: 10 }} data-testid="course">
      <div className="row between"><b style={{ fontSize: 16 }}>Allergen handling course</b><button type="button" className="link" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Take course'}</button></div>
      <div className="xs muted">A 2-minute lesson and 4 questions. Pass mark {COURSE.pass}. Earns a profile badge.</div>
      {open && <>
        <div className="card sm" style={{ padding: 12 }}>{COURSE.rule}</div>
        {COURSE.qs.map((q, i) => <div key={i} className="col" style={{ gap: 6 }}><b className="sm">{i + 1}. {q[0]}</b>{q[1].map((o, k) => <button key={k} type="button" role="radio" aria-checked={a[i] === k} className="chip-btn" style={{ textAlign: 'left', ...(a[i] === k ? { background: 'var(--brand2)', color: '#fff' } : {}) }} onClick={() => { setSub(false); const n = [...a]; n[i] = k; setA(n); }}>{o}</button>)}</div>)}
        {sub && !pass && <Banner kind="danger" role="alert">{score} of {COURSE.qs.length}. Review the rule above and try again.</Banner>}
        <button type="button" className="btn" data-testid="course-submit" disabled={a.filter(x => x != null).length < COURSE.qs.length} onClick={submit}>Submit answers</button>
      </>}
    </div>
  );
}

/* ---------- earnings: this month, still to come, and money to set aside for tax ---------- */
export function TaxSetAside({ month, upcoming }) {
  const s = useStore(), pct = (s.chefAcct || {}).taxPct != null ? s.chefAcct.taxPct : 10, set = Math.round(month * pct / 100);
  return (
    <div className="card col" style={{ padding: 16, gap: 8 }} data-testid="tax-card">
      <b style={{ fontSize: 16 }}>This month</b>
      <div className="row between sm"><span className="muted">Paid so far</span><b className="num">{naira(month)}</b></div>
      <div className="row between sm"><span className="muted">Still to come from active jobs</span><b className="num">{naira(upcoming)}</b></div>
      <div className="row between sm"><span className="muted">Suggested to set aside ({pct}%)</span><b className="num" data-testid="tax-amount">{naira(set)}</b></div>
      <div className="row" style={{ gap: 6 }}>{[0, 5, 10, 15, 20].map(p => <button key={p} type="button" className="chip-btn" aria-pressed={pct === p} style={pct === p ? { background: 'var(--brand2)', color: '#fff' } : undefined} onClick={() => A.chefTaxPct(p)}>{p}%</button>)}</div>
      <div className="xs muted">Guidance only. Confirm what you owe with a tax professional.</div>
    </div>
  );
}

/* keep the screen on while a chef is cooking, where the phone allows it */
export function useWakeLock(active) {
  useEffect(() => { let lock = null, dead = false; try { if (active && navigator.wakeLock) navigator.wakeLock.request('screen').then(l => { if (dead) l.release(); else lock = l; }).catch(() => {}); } catch (e) { /* not supported */ }
    return () => { dead = true; try { lock && lock.release(); } catch (e) { /* already released */ } }; }, [active]);
}
