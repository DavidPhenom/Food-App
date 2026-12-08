import React, { useMemo, useRef, useState } from 'react';
import { A, DM_CATS, alertPref } from '../../store';
import { toast, Ic } from '../../core/ui';
import { useAdmin, Badge, Btn, Card, Seg, Ask, Field, Table, Switch, Bars, Search } from './ui';
import { dt, dts, age, decodeTx, userId, parties, transactions, KIND, mask } from './data';
import { naira } from '../../core/format';

/* ---------- uploaded document viewer ---------- */
const sample = name => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#f4f1ea"/><rect x="20" y="20" width="600" height="380" fill="#fff" stroke="#c9c2b2"/><text x="40" y="70" font-family="sans-serif" font-size="22" font-weight="700" fill="#33302a">${String(name).replace(/[<&]/g, '')}</text><g fill="#d9d4c7"><rect x="40" y="100" width="420" height="10"/><rect x="40" y="124" width="360" height="10"/><rect x="40" y="148" width="440" height="10"/><rect x="40" y="172" width="300" height="10"/></g><text x="40" y="360" font-family="sans-serif" font-size="14" fill="#a0522d">SAMPLE PAGE: this seeded demo record has no real upload</text></svg>`);
export function DocViewer({ d }) {
  const [open, setOpen] = useState(false), f = d.file, data = f && f.data, isPdf = f && /pdf/i.test(f.type || f.name || '');
  return (<div className="av-docview">
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><Btn sm icon="eye" onClick={() => setOpen(!open)}>{open ? 'Hide file' : 'View file'}</Btn>
      {data && <a className="av-btn sm" href={data} download={f.name}>Download</a>}
      <span className="av-hint">{f ? `${f.name} · ${f.kb} KB` : 'Seeded demo record, no upload'}</span></div>
    {open && <div className="av-docframe">
      {data ? (isPdf ? <object data={data} type="application/pdf" aria-label={d.name} style={{ width: '100%', height: 420 }}><p>Your browser cannot show this PDF here. Use Download.</p></object> : <img src={data} alt={d.name} />)
        : f ? <div className="av-note gold">The file was too large to keep in this browser demo ({f.kb} KB), so only its name was saved. A live launch stores the original in secure storage.</div>
        : <><img src={sample(d.name)} alt={'Sample of ' + d.name} /><div className="av-note">This record comes from seed data, so there is no real upload to open. Documents applicants upload in the sign-up flow are viewable here.</div></>}
    </div>}
  </div>);
}

/* ---------- internal notes: shared by every admin, never shown to users ---------- */
export const NOTE_TAGS = { info: ['grey', 'Note'], follow: ['blue', 'Follow up'], watch: ['gold', 'Watching'], urgent: ['bad', 'Urgent'], resolved: ['ok', 'Resolved'] };
export const caseState = notes => { const t = [...(notes || [])].reverse().find(n => n.tag && n.tag !== 'info'); return t ? t.tag : 'info'; };
export function Notes({ id, legacy }) {
  const { s } = useAdmin(), [txt, setTxt] = useState(''), [tag, setTag] = useState('info'), notes = s.admin.caseNotes[id] || [], me = s.session.email, st = caseState(notes);
  const add = () => { const r = A.adm.caseNote(id, txt, tag); if (r && r.error) return toast(r.error, 'error'); setTxt(''); setTag('info'); toast(tag === 'urgent' ? 'Note saved and the team was alerted' : 'Note saved'); };
  return (<div className={'av-notes st-' + st}>
    <div className="row between" style={{ marginBottom: 6 }}><h4 style={{ margin: 0 }}>Internal notes</h4><Badge kind={NOTE_TAGS[st][0]} dot>{st === 'info' ? 'No status set' : 'Case: ' + NOTE_TAGS[st][1]}</Badge></div>
    <p className="av-hint">Written for the admin team only. Every admin sees every note, with who wrote it and when. Customers and providers never see them. The colour follows the latest status tag.</p>
    {legacy && <div className="av-casenote tg-info"><b>Earlier note</b><p>{legacy}</p></div>}
    {notes.map((n, i) => { const tg = NOTE_TAGS[n.tag] || NOTE_TAGS.info; return <div key={n.id || i} className={'av-casenote tg-' + (n.tag || 'info')}><b>{n.who === me ? 'You' : n.who}</b> <Badge kind={tg[0]}>{tg[1]}</Badge><span>{dt(n.ts)}</span><p>{n.text}</p></div>; })}
    <textarea className="av-input" rows={2} value={txt} onChange={e => setTxt(e.target.value)} placeholder="Add a note for the team" aria-label="Internal note" />
    <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}><select className="av-select" value={tag} onChange={e => setTag(e.target.value)} aria-label="Note status">{Object.entries(NOTE_TAGS).map(([k, v]) => <option key={k} value={k}>{k === 'info' ? 'Plain note' : 'Mark as: ' + v[1]}</option>)}</select><Btn sm kind="pri" disabled={!txt.trim()} onClick={add}>Add note</Btn>{tag === 'urgent' && <span className="av-hint">Urgent notes also send an urgent alert to the team.</span>}</div>
  </div>);
}


/* ---------- one message box for every case: pick who, pick whether they may reply, see what was sent ---------- */
export const REPLY_TYPES = [['reply', 'Message (they can reply)'], ['notice', 'Notice only (no reply)']];
export function Compose({ id, parties: ps, hint }) {
  const { s, can } = useAdmin(), ok = ps.filter(p => p.ok), [to, setTo] = useState(ok.map(p => p.role)), [kind, setKind] = useState('reply'), [txt, setTxt] = useState(''), [flash, setFlash] = useState('');
  const sent = (s.admin.msgs || []).filter(m => m.ref === id && m.dir === 'out'), batches = []; sent.forEach(m => { const k = m.batch || m.id; let b = batches.find(x => x.k === k); if (!b) batches.push(b = { k, ts: m.ts, by: m.by, text: m.text, noReply: m.noReply, who: [], thread: [] }); b.who.push(m.label); b.thread.push(m.thread); });
  const replies = t => (s.admin.msgs || []).filter(m => m.dir === 'in' && t.includes(m.thread)).length;
  const go = () => { const roles = to.filter(r => ok.some(p => p.role === r)); if (!roles.length) return toast('Choose who to send it to', 'error'); if (txt.trim().length < 3) return toast('Write the message first', 'error');
    const r = A.adm.messageParties(id, roles, txt.trim(), kind === 'reply'); if (r && r.error) return toast(r.error, 'error'); setFlash(`${kind === 'reply' ? 'Message' : 'Notice'} sent to ${roles.map(x => (ps.find(p => p.role === x) || {}).label).join(' and ')} just now.`); setTxt(''); toast('Sent'); };
  if (!can('resolve')) return <p className="av-hint">Your role cannot message people about cases.</p>;
  return (<div className="av-compose"><Seg value={kind} onChange={setKind} items={REPLY_TYPES} />
    <p className="av-hint" style={{ margin: '6px 0' }}>{kind === 'reply' ? 'They get a notification with a Reply button. Their answer arrives in Messages, wrapped with this case.' : 'They get a notification with no Reply button. Use it for information that needs no answer.'}</p>
    <div className="row wrap" style={{ gap: 12, marginBottom: 8 }}>{ps.map(p => <label key={p.role} className="av-check" style={{ margin: 0, opacity: p.ok ? 1 : .55 }} title={p.ok ? '' : p.why}><input type="checkbox" disabled={!p.ok} checked={p.ok && to.includes(p.role)} onChange={e => setTo(e.target.checked ? [...to, p.role] : to.filter(x => x !== p.role))} />{p.label}{!p.ok && <small className="av-hint"> · {p.why}</small>}</label>)}</div>
    <textarea className="av-input" rows={3} placeholder="Write to the people on this case" value={txt} onChange={e => setTxt(e.target.value)} aria-label="Message" />
    <div className="row" style={{ marginTop: 8, gap: 8, alignItems: 'center' }}><Btn sm kind="pri" icon="send" disabled={!ok.length} onClick={go}>Send {kind === 'reply' ? 'message' : 'notice'}</Btn>{hint}{flash && <span className="av-hint" role="status" style={{ color: 'var(--ok)' }}>{flash}</span>}</div>
    {batches.length > 0 && <><h4>Sent on this case</h4><ul className="av-plain">{batches.slice().reverse().map(b => <li key={b.k} style={{ display: 'block' }}><b>{b.text}</b><div className="av-hint">{dts(b.ts)} · to {b.who.join(' and ')} · {b.noReply ? 'Notice only' : replies(b.thread) ? replies(b.thread) + ' repl' + (replies(b.thread) === 1 ? 'y' : 'ies') : 'Waiting for a reply'}</div></li>)}</ul></>}
  </div>);
}

/* ---------- message a user directly ---------- */
export function DirectMessage({ role, label, onClose }) {
  const [cat, setCat] = useState(''), [kind, setKind] = useState('reply'), roleKey = role === 'caterer' ? 'restaurant' : role;
  return (<Ask title={'Message ' + label} label="Send" required field="Your message" text="They get it as a notification and can reply from it. Both sides are saved for the admin team. It is for support about their own order, account or safety, not for promotions. Limit: 3 a day per person."
    onNo={onClose} onYes={t => { const r = A.adm.messageUser({ role: roleKey, label, category: cat, text: t, reply: kind === 'reply' }); if (r && r.error) { toast(r.error, 'error'); return false; } toast('Message sent'); onClose(); }}
    extra={<><Seg value={kind} onChange={setKind} items={REPLY_TYPES} /><Field label="Why are you writing?"><select className="av-input" value={cat} onChange={e => setCat(e.target.value)} aria-label="Reason"><option value="">Choose…</option>{DM_CATS.map(c => <option key={c}>{c}</option>)}</select></Field></>} />);
}

/* ---------- message log ---------- */
export function Messages() {
  const { s } = useAdmin(), msgs = s.admin.msgs || [], [f, setF] = useState('all'), [cur, setCur] = useState(null), [q, setQ] = useState(''), [r, setR] = useState('');
  const threads = useMemo(() => { const m = {}; msgs.forEach(x => { (m[x.thread] = m[x.thread] || { id: x.thread, role: x.role, label: x.label, ref: x.ref, list: [] }).list.push(x); }); return Object.values(m).map(t => ({ ...t, last: t.list[t.list.length - 1], unread: t.list.filter(x => x.dir === 'in' && !x.seen).length, replies: t.list.filter(x => x.dir === 'in').length })).sort((a, b) => b.last.ts - a.last.ts); }, [msgs]);
  const rows = threads.filter(t => (f === 'all' || (f === 'unread' && t.unread) || (f === 'waiting' && t.last.dir === 'out' && t.replies === 0) || f === t.last.kind) && (!q || (t.label + t.ref + t.list.map(x => x.text).join(' ')).toLowerCase().includes(q.toLowerCase())));
  const groups = useMemo(() => { const m = {}; rows.forEach(t => { const k = t.ref ? 'ref:' + t.ref : t.id; (m[k] = m[k] || { key: k, ref: t.ref, list: [], ts: 0 }).list.push(t); m[k].ts = Math.max(m[k].ts, t.last.ts); }); return Object.values(m).sort((a, b) => b.ts - a.ts); }, [rows]);
  const th = cur && threads.find(t => t.id === cur), sib = th && th.ref ? threads.filter(t => t.ref === th.ref && t.id !== th.id) : [];
  const KINDS = { booking: 'About a booking', warning: 'Warning', notice: 'Notice', direct: 'Direct message', reply: 'Reply' };
  return (<div className="av-stack">
    <div className="av-note blue"><b>Every message is kept here.</b> What admins send to a customer, provider or both, what they reply, and your answers. Nothing here can be edited or deleted. Replies come from the notification the person receives.</div>
    <div className="av-toolbar"><Seg value={f} onChange={setF} items={[['all', 'All', threads.length], ['unread', 'New replies', threads.filter(t => t.unread).length], ['waiting', 'No reply yet', threads.filter(t => t.last.dir === 'out' && !t.replies).length]]} /><Search value={q} onChange={setQ} placeholder="Search messages" /></div>
    <Card pad={false} title="Conversations" sub="Messages about the same booking or order are wrapped together, so they read as one case">
      {!groups.length && <div className="av-empty">No messages yet. Use Contact parties on a booking, or Message on a person's page.</div>}
      {groups.map(g => { const row = t => (<button type="button" key={t.id} className="av-caserow" onClick={() => { setCur(t.id); A.adm.msgSeen(t.id); }}><span><b>{t.label}</b><span className="sub" style={{ display: 'block' }}>{t.role}</span></span><span className="grow">{t.last.text.slice(0, 110)}{t.last.text.length > 110 ? '…' : ''}<span className="sub" style={{ display: 'block' }}>{t.last.dir === 'in' ? 'They wrote' : 'Sent by ' + (t.last.by || 'admin')} · {KINDS[t.list[0].kind] || ''} · {age(t.last.ts)} ago</span></span><span>{t.list[0].noReply ? <Badge kind="slate">Notice only</Badge> : t.unread ? <Badge kind="gold" dot>{t.unread} new</Badge> : t.replies ? <Badge kind="ok">Replied</Badge> : <Badge kind="grey">Sent</Badge>}</span></button>);
        return g.list.length > 1 ? (<div key={g.key} className="av-casewrap" role="group" aria-label={'One case: ' + g.ref}><header><Badge kind="blue">One case</Badge><b className="mono">{g.ref}</b><span className="av-hint">sent to {g.list.map(t => t.label).join(' and ')}. Treat the replies as one conversation.</span></header>{g.list.map(row)}</div>) : (<div key={g.key} className="av-casewrap" style={{ borderColor: 'var(--line)' }}>{row(g.list[0])}</div>); })}
    </Card>
    {th && <><div className="av-scrim" onClick={() => setCur(null)} /><aside className="av-drawer" role="dialog" aria-label="Conversation"><header><div className="grow"><h2>{th.label}</h2><p>{th.role}{th.ref ? ' · ' + th.ref : ''}</p>{sib.length > 0 && <p className="av-hint">Same case as {sib.map(t => t.label).join(', ')}. Open them from the list to read their side.</p>}</div><button type="button" className="av-x" onClick={() => setCur(null)} aria-label="Close"><Ic n="x" s={18} /></button></header>
      <div className="body">{th.list.map(m => <div key={m.id} className={'av-bubble ' + m.dir}><b>{m.dir === 'in' ? th.label : m.by}</b><span>{dts(m.ts)}</span>{m.category && <Badge kind="blue">{m.category}</Badge>}<p>{m.text}</p></div>)}</div>
      {th.list[0].noReply ? <footer><p className="av-hint">Sent as a notice only. The person has no Reply button. To ask them something, send a new message that allows replies.</p></footer> : null}
      {!th.list[0].noReply && <footer style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}><textarea className="av-input" rows={2} value={r} onChange={e => setR(e.target.value)} placeholder={'Reply to ' + th.label} aria-label="Reply" /><Btn kind="pri" disabled={!r.trim()} onClick={() => { const x = A.adm.reply(th.id, th.role, th.label, r); if (x && x.error) return toast(x.error, 'error'); setR(''); }}>Send reply</Btn></footer>}</aside></>}
  </div>);
}

/* ---------- urgent alerts ---------- */
export function UrgentAlerts() {
  const { s } = useAdmin(), me = s.session.email, p = alertPref(s, me), out = s.admin.outbox || [], [perm, setPerm] = useState(A.adm.notifyPermission());
  const set = patch => A.adm.setAlertPref(me, patch);
  return (<Card title="Urgent alerts" sub="So nobody has to sit on this page to catch a serious problem">
    <div className="av-note blue"><b>What triggers one:</b> a new dispute, a chargeback, a food-safety incident, emergency access being opened, or a note marked Urgent. Quiet items stay on the Exception centre.</div>
    <ul className="av-plain">
      <li><span>Phone push<br /><small className="av-hint">Sends to the FoodVerse admin app on your phone</small></span><Switch on={p.push} onChange={v => set({ push: v })} label="Phone push" /></li>
      <li><span>Email<br /><small className="av-hint">To the address below</small></span><Switch on={p.email} onChange={v => set({ email: v })} label="Email" /></li>
      <li><span>Text message (SMS)<br /><small className="av-hint">For when you are away from data</small></span><Switch on={p.sms} onChange={v => set({ sms: v })} label="SMS" /></li></ul>
    <div className="av-grid2" style={{ gap: 12 }}><Field label="Alert email"><input className="av-input" value={p.mail} onChange={e => set({ mail: e.target.value })} aria-label="Alert email" /></Field><Field label="Alert phone"><input className="av-input" value={p.phone} placeholder="+234…" onChange={e => set({ phone: e.target.value })} aria-label="Alert phone" /></Field></div>
    <div className="row" style={{ gap: 8, margin: '10px 0', flexWrap: 'wrap' }}><Btn onClick={() => { A.adm.testAlert(); toast('Test alert queued'); }}>Send a test alert</Btn>{perm === 'default' && <Btn onClick={() => A.adm.askNotify().then(setPerm)}>Allow browser alerts</Btn>}{perm === 'granted' && <Badge kind="ok" dot>Browser alerts on</Badge>}{perm === 'denied' && <Badge kind="bad">Browser alerts blocked</Badge>}</div>
    <div className="av-note gold"><b>Honest limit:</b> browser alerts are real, but they only reach you while this tab is open somewhere. Phone push, email and SMS are recorded below as <i>queued</i> and are not delivered in this demo. Delivery needs a push service, an email sender and an SMS provider connected to the server.</div>
    <h4>Alert log</h4>{!out.length ? <p className="av-hint">No alerts yet. Send a test to see one.</p> : <Table rows={out.slice(0, 12)} cols={[{ k: 'c', h: 'Channel', w: 110, r: o => <Badge kind="blue">{o.channel}</Badge> }, { k: 'k', h: 'Alert', r: o => <><b>{o.kind}</b><div className="sub">{o.text}</div></> }, { k: 't', h: 'To', r: o => o.to }, { k: 'w', h: 'When', w: 90, r: o => age(o.ts) + ' ago' }, { k: 's', h: 'State', w: 90, r: () => <Badge kind="gold">Queued</Badge> }]} />}
  </Card>);
}

/* ---------- date picker with a visible calendar button ---------- */
export function DatePick({ value, onChange, label, min }) {
  const ref = useRef(null), iso = d => d.toISOString().slice(0, 10), plus = n => iso(new Date(Date.now() + n * 864e5));
  const show = () => { const el = ref.current; if (!el) return; try { el.showPicker ? el.showPicker() : el.focus(); } catch (e) { el.focus(); } };
  return (<div className="av-date"><div className="av-datebox"><input ref={ref} type="date" className="av-input" value={value} min={min} onChange={e => onChange(e.target.value)} aria-label={label} /><button type="button" className="av-btn sm" onClick={show} aria-label={'Open calendar for ' + label}><Ic n="cal" s={16} /></button></div>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}><button type="button" className="av-chip" onClick={() => onChange(plus(0))}>Today</button><button type="button" className="av-chip" onClick={() => onChange(plus(7))}>+7 days</button><button type="button" className="av-chip" onClick={() => onChange(plus(30))}>+30 days</button>{value && <button type="button" className="av-chip" onClick={() => onChange('')}>Clear</button>}</div></div>);
}

/* ---------- chart with a type selector ---------- */
const PAL = ['var(--brand2)', '#E4572E', '#3B82F6', '#F2A900', '#8B5CF6', '#14B8A6', '#EC4899'];
export function ChartBox({ data, fmt = v => v, aria = 'Chart', types = ['bars', 'line', 'area', 'donut', 'table'], start = 'bars', what = 'Value', item = 'Item' }) {
  const [t, setT] = useState(start), max = Math.max(...data.map(d => d.v), 1), n = data.length, W = Math.max(n * 46, 200), H = 120;
  const x = i => (n === 1 ? W / 2 : 14 + i * (W - 28) / (n - 1)), y = v => H - v / max * H;
  const pts = data.map((d, i) => `${x(i)},${y(d.v)}`).join(' '), total = data.reduce((a, d) => a + d.v, 0);
  const NAMES = { bars: 'Bars', line: 'Line', area: 'Area', donut: 'Share of total', table: 'Table' };
  let a0 = -Math.PI / 2; const arcs = data.filter(d => d.v > 0).map((d, i) => { const a1 = a0 + d.v / total * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0, p = [Math.cos(a0), Math.sin(a0), Math.cos(a1), Math.sin(a1)].map(v => v * 60 + 70); const path = d.v === total ? 'M70 10 A60 60 0 1 1 69.99 10' : `M${p[0]} ${p[1]} A60 60 0 ${big} 1 ${p[2]} ${p[3]}`; a0 = a1; return { ...d, path, c: PAL[i % PAL.length] }; });
  return (<div><div style={{ marginBottom: 8 }}><Seg value={t} onChange={setT} items={types.map(k => [k, NAMES[k]])} /></div>
    {t === 'bars' && <Bars data={data} fmt={fmt} aria={aria} />}
    {(t === 'line' || t === 'area') && <svg viewBox={`0 -18 ${W} ${H + 44}`} style={{ width: '100%', maxHeight: 200 }} role="img" aria-label={aria + ' as a ' + t + ' chart'}>
      {[0, .5, 1].map(g => <line key={g} x1="0" x2={W} y1={H - g * H} y2={H - g * H} stroke="var(--line)" strokeDasharray="3 4" />)}
      {t === 'area' && <polygon points={`${x(0)},${H} ${pts} ${x(n - 1)},${H}`} fill="var(--brand2)" opacity=".18" />}
      <polyline points={pts} fill="none" stroke="var(--brand2)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {data.map((d, i) => <g key={i}><circle cx={x(i)} cy={y(d.v)} r="3.5" fill="var(--brand2)" />{(n <= 10 || i % Math.ceil(n / 8) === 0) && <text x={x(i)} y={H + 16} textAnchor="middle" fontSize="10.5" fill="var(--ink3)">{d.l}</text>}{n <= 8 && d.v > 0 && <text x={x(i)} y={y(d.v) - 8} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--ink2)">{fmt(d.v)}</text>}</g>)}</svg>}
    {t === 'donut' && (total <= 0 ? <p className="av-hint">Nothing to show yet.</p> : <div className="row" style={{ gap: 16, alignItems: 'center', flexWrap: 'wrap' }}><svg viewBox="0 0 140 140" width="150" role="img" aria-label={aria + ' as shares'}>{arcs.map((a, i) => <path key={i} d={a.path} fill="none" stroke={a.c} strokeWidth="22" />)}<text x="70" y="68" textAnchor="middle" fontSize="11" fill="var(--ink3)">{what} total</text><text x="70" y="85" textAnchor="middle" fontSize="14" fontWeight="800" fill="var(--ink)">{fmt(total)}</text></svg>
      <ul className="av-legend" style={{ flex: 1, minWidth: 140 }}>{arcs.map((a, i) => <li key={i}><i style={{ background: a.c }} /><span className="lg-name">{a.l}</span><b>{fmt(a.v)} · {Math.round(a.v / total * 100)}%</b></li>)}</ul></div>)}
    {t === 'table' && <div className="av-tablewrap"><table className="av-table"><thead><tr><th>{item}</th><th style={{ textAlign: 'right' }}>{what}</th><th style={{ textAlign: 'right' }}>% of total</th></tr></thead><tbody>{data.map((d, i) => <tr key={i}><td>{d.l}</td><td style={{ textAlign: 'right' }}>{fmt(d.v)}</td><td style={{ textAlign: 'right' }}>{total ? Math.round(d.v / total * 100) + '%' : '–'}</td></tr>)}</tbody></table></div>}
  </div>);
}

/* ---------- ID lookup ---------- */
export function IdLookup() {
  const { s, open } = useAdmin(), [q, setQ] = useState(''), rows = useMemo(() => (q.trim().length >= 4 ? decodeTx(s, q).slice(0, 8) : []), [s, q]);
  return (<Card title="Find a transaction by its code" sub="People see a short code like FV-7K3M2-9QX4D. Paste it here to get the full record." >
    <Search value={q} onChange={setQ} placeholder="Short code, full ID or user ID" />
    {q.trim().length >= 4 && !rows.length && <p className="av-hint">No match. Check the code, or try the first few characters.</p>}
    {rows.map(t => <div key={t.key} className="av-casenote" style={{ cursor: 'pointer' }} onClick={() => open('tx', t.key)}><b className="mono">{t.code}</b><span>{dts(t.ts)}</span><p className="mono" style={{ wordBreak: 'break-all' }}>{t.fullId}</p><p>{t.label} · {naira(t.amount)} · {t.from} to {t.to}</p></div>)}
    <details className="av-explain"><summary>How these IDs work</summary><p><b>User ID</b> (for example <span className="mono">FV-C-4K9M-X2QA</span>) is worked out from what the person gave at registration: their role, email, phone and name. The same details always give the same ID, so an admin can re-derive it to check an account. Letters show the role: C customer, R restaurant, D courier, H chef, T caterer.</p><p><b>Transaction ID</b> is the timestamp to the second, the type, both parties' user IDs, a running number for that pair (so repeat orders between the same two people never clash) and a fingerprint of the source record. People only see the short code, which is a hash of the full ID. This page looks the code up and shows the full ID.</p></details></Card>);
}
export const UserIdLine = ({ p }) => <li><span>User ID</span><b className="mono">{userId({ type: p.type, email: p.email, phone: p.phone, name: p.name, key: p.key })}</b></li>;
