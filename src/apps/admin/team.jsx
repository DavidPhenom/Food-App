import React, { useMemo, useState, useEffect, useRef } from 'react';
import { A, chatChannels, chatAllowed, JUDGE_VERDICTS } from '../../store';
import { toast, Ic } from '../../core/ui';
import { useAdmin, Badge, Btn, Card, Seg, Ask, Field, Table, Kpi, Search } from './ui';
import { dt, dts, age, adminStats, decisions } from './data';

/* ---------- owner controls with hand-over note and (for a super admin) assignment ---------- */
export function OwnerControl({ owner, id, kind = 'exc', who, since }) {
  const { s, can } = useAdmin(), me = s.session.email, sup = can('*'), [ask, setAsk] = useState(null), [to, setTo] = useState('');
  const api = kind === 'exc' ? A.exc : A.gov, mine = owner === me, name = who || owner;
  const run = (r, ok) => { if (r && r.error) { toast(r.error, 'error'); return false; } if (ok) toast(ok); return true; };
  return (<span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
    {owner ? <Badge kind={mine ? 'blue' : 'grey'}>Owner: {mine ? 'You' : name}</Badge> : <Badge kind="grey">Unassigned</Badge>}
    {!mine && <Btn sm onClick={() => run(api.claim(id), 'You now own it')}>{owner ? 'Take over' : 'Claim'}</Btn>}
    {mine && <Btn sm onClick={() => setAsk('release')}>Release</Btn>}
    {sup && <Btn sm icon="user" onClick={() => setAsk('assign')}>Assign</Btn>}
    {since && owner ? <span className="av-hint">since {age(since)} ago</span> : null}
    {ask === 'release' && <Ask title="Hand this over" label="Release with note" required field="Hand-over note: what you did, what is left, what the next person should not repeat" text="Whoever takes it next reads this first. It is saved on the item and in the audit log." onNo={() => setAsk(null)} onYes={n => { if (run(api.release(id, n), 'Released. Your note is saved.')) setAsk(null); else return false; }} />}
    {ask === 'assign' && <Ask title="Assign to an admin" label="Assign" text="Only super admins can assign work. The admin is told in Team chat and by push." onNo={() => setAsk(null)} onYes={() => { if (!to) { toast('Pick an admin', 'error'); return false; } if (run(api.claim(id, to), 'Assigned')) setAsk(null); else return false; }}
      extra={<Field label="Admin"><select className="av-input" value={to} onChange={e => setTo(e.target.value)} aria-label="Assign to"><option value="">Choose…</option>{s.admin.team.map(m => <option key={m.email} value={m.email}>{m.name} ({m.email === me ? 'you' : m.role})</option>)}</select></Field>} />}
  </span>);
}

/* ---------- team chat, calls and push ---------- */
export function TeamChat() {
  const { s, can } = useAdmin(), me = s.session.email, ok = chatAllowed(s), chans = useMemo(() => chatChannels(s, me), [s, me]);
  const [cur, setCur] = useState('all'), [txt, setTxt] = useState(''), [push, setPush] = useState(false), [pick, setPick] = useState([]), [grp, setGrp] = useState(null), end = useRef(null);
  const ch = chans.find(c => c.id === cur) || chans[0], msgs = (s.admin.chat || []).filter(m => m.ch === ch.id || (m.sys && m.to === me && ch.id.startsWith('dm:') && false));
  const sys = (s.admin.chat || []).filter(m => m.sys && m.to === me);
  const members = ch.id === 'all' ? s.admin.team.filter(m => m.email !== me) : ch.id.startsWith('dm:') ? s.admin.team.filter(m => ch.id.slice(3).split('|').includes(m.email) && m.email !== me) : s.admin.team.filter(m => ((s.admin.chatGroups || []).find(g => 'g:' + g.id === ch.id) || { members: [] }).members.includes(m.email) && m.email !== me);
  useEffect(() => { end.current && end.current.scrollIntoView && end.current.scrollIntoView({ block: 'nearest' }); }, [msgs.length]);
  if (!ok) return (<div className="av-stack"><div className="av-note gold"><b>Team chat is off for you.</b> A super admin can turn on chat and calls for each admin on the Admin team page. Until then you still get urgent alerts.</div></div>);
  const notify = push ? (pick.length ? pick : members.map(m => m.email)) : [];
  const send = () => { const r = A.adm.chatPost(ch.id, txt, notify); if (r && r.error) return toast(r.error, 'error'); setTxt(''); if (push) toast('Sent and pushed to ' + notify.length + ' admin' + (notify.length === 1 ? '' : 's')); };
  const call = () => { const r = A.adm.startCall(ch.id, 'Call with ' + ch.name, notify.length ? notify : undefined); if (r && r.error) return toast(r.error, 'error'); try { window.open(r.url, '_blank', 'noopener'); } catch (e) { /* popup blocked: the link is in the chat */ } };
  return (<div className="av-stack">
    <div className="av-note blue"><b>How this works.</b> Messages here are kept for the admin team and are in the audit trail. <b>Push</b> sends the message to the chosen admins' phones (and email or SMS if they turned those on). <b>Calls</b> open a Jitsi Meet room. FoodVerse does not record calls and the link hides the record button. Chat is saved in this browser demo, so it only reaches admins using the same browser until the live server is connected.</div>
    {sys.length > 0 && <Card title="Notices for you" sub="Assignments and snooze alerts"><ul className="av-plain">{sys.slice(-4).reverse().map(m => <li key={m.id}><span>{m.text}</span><em>{age(m.ts)} ago</em></li>)}</ul></Card>}
    <div className="av-chat">
      <aside><h5>Conversations</h5>{chans.map(c => <button key={c.id} type="button" aria-current={c.id === ch.id} onClick={() => { setCur(c.id); setPick([]); }}><b>{c.name}</b><small>{c.sub}</small></button>)}<Btn sm icon="plus" onClick={() => setGrp({ name: '', members: [] })}>New group</Btn></aside>
      <section><header><b>{ch.name}</b><span className="av-hint">{ch.sub}</span><Btn sm icon="phone" onClick={call}>Start call</Btn></header>
        <div className="av-chatlog" role="log" aria-live="polite">{!msgs.length && <p className="av-hint">No messages yet.</p>}{msgs.map(m => <div key={m.id} className={'av-bubble ' + (m.by === me ? 'in' : '')}><b>{m.by === me ? 'You' : (s.admin.team.find(x => x.email === m.by) || {}).name || m.by}</b><span>{dts(m.ts)}</span>
          {m.call ? <p>{m.call.title} <a className="av-btn sm" href={m.call.url} target="_blank" rel="noopener noreferrer">Join call</a></p> : <p style={{ whiteSpace: 'pre-wrap' }}>{m.text}</p>}{m.pushed && m.pushed.length > 0 && <small className="av-hint">Pushed to {m.pushed.length} admin{m.pushed.length === 1 ? '' : 's'}</small>}</div>)}<div ref={end} /></div>
        <textarea className="av-input" rows={2} value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (txt.trim()) send(); } }} placeholder="Message (Enter sends, Shift+Enter for a new line)" aria-label="Team message" />
        <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}><label className="av-check" style={{ margin: 0 }}><input type="checkbox" checked={push} onChange={e => setPush(e.target.checked)} />Also push to phones</label>
          {push && members.length > 0 && <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}><button type="button" className="av-chip" onClick={() => setPick(pick.length === members.length ? [] : members.map(m => m.email))}>{pick.length === members.length ? 'Clear' : 'Everyone here'}</button>{members.map(m => <button key={m.email} type="button" className="av-chip" aria-pressed={pick.includes(m.email)} style={pick.includes(m.email) ? { background: 'var(--brand2)', color: '#fff' } : undefined} onClick={() => setPick(pick.includes(m.email) ? pick.filter(x => x !== m.email) : [...pick, m.email])}>{m.name}</button>)}</span>}
          <Btn kind="pri" sm icon="send" disabled={!txt.trim()} onClick={send}>Send</Btn></div>
        {push && <p className="av-hint">Pushing to {pick.length ? pick.length + ' chosen admin' + (pick.length === 1 ? '' : 's') : 'everyone in this conversation'}. Calls invite the same people.</p>}
      </section></div>
    {grp && <Ask title="New group" label="Create" text="Pick who is in it. Only members see it." onNo={() => setGrp(null)} onYes={() => { const r = A.adm.chatGroup(grp.name, grp.members); if (r && r.error) { toast(r.error, 'error'); return false; } setCur(r.id); setGrp(null); }}
      extra={<><Field label="Group name"><input className="av-input" value={grp.name} onChange={e => setGrp({ ...grp, name: e.target.value })} aria-label="Group name" /></Field>{s.admin.team.filter(m => m.email !== me).map(m => <label key={m.email} className="av-check"><input type="checkbox" checked={grp.members.includes(m.email)} onChange={e => setGrp({ ...grp, members: e.target.checked ? [...grp.members, m.email] : grp.members.filter(x => x !== m.email) })} />{m.name}</label>)}</>} />}
  </div>);
}

/* ---------- team activity: workload, hand-overs, snoozes, decisions and judgement ---------- */
export function Activity() {
  const { s, can } = useAdmin(), me = s.session.email, sup = can('*'), st = useMemo(() => adminStats(s), [s]), ds = useMemo(() => decisions(s), [s]);
  const [who, setWho] = useState('all'), [vf, setVf] = useState('all'), [rate, setRate] = useState(null), [v, setV] = useState('good'), exc = Object.entries(s.admin.exc || {}), handoffs = s.admin.handoffs || [];
  const rows = ds.filter(d => (who === 'all' || d.who === who) && (vf === 'all' || (vf === 'none' ? !d.verdict : d.verdict && d.verdict.verdict === vf))).slice(0, 60);
  const snoozed = exc.filter(([, x]) => x.until && x.until > Date.now());
  return (<div className="av-stack">
    <div className="av-note blue"><b>Why this page exists.</b> It shows, for every admin, what they took on, what they handed back, what they snoozed and what they decided, so work is shared fairly and nobody can quietly avoid it. Counts are signals to start a conversation, not a verdict on a person.</div>
    <Card pad={false} title="Each admin's workload" sub="From claims, releases, snoozes and decisions in the audit trail"><Table rows={st.map(x => ({ ...x, id: x.m.email }))} cols={[
      { k: 'n', h: 'Admin', r: x => <><b>{x.m.name}</b><div className="sub">{x.m.role}</div></> },
      { k: 'h', h: 'Holding now', right: true, r: x => x.holding }, { k: 'c', h: 'Claimed', right: true, r: x => x.claimed }, { k: 'a', h: 'Assigned to them', right: true, r: x => x.assigned },
      { k: 'r', h: 'Released', right: true, r: x => x.released }, { k: 's', h: 'Snoozed', right: true, r: x => x.snoozes }, { k: 'w', h: 'Became urgent', right: true, r: x => x.woke ? <Badge kind="bad">{x.woke}</Badge> : 0 },
      { k: 'd', h: 'Decisions', right: true, r: x => x.decided }, { k: 'g', h: 'Rated', right: true, r: x => <>{x.good} good · {x.bad} poor</> },
      { k: 'x', h: 'Signals', r: x => x.signals.length ? <span style={{ color: 'var(--amber)' }}>{x.signals.join('; ')}</span> : <span className="sub">None</span> }]} /></Card>
    <Card pad={false} title="Snoozed right now" sub="Who put each one to sleep, why, and when it returns. A snoozed item wakes by itself if it becomes more urgent or passes its deadline."><Table rows={snoozed.map(([k, x]) => ({ id: k, k, ...x }))} empty="Nothing is snoozed." cols={[{ k: 'k', h: 'Item', r: x => <b>{x.k}</b> }, { k: 'b', h: 'Snoozed by', r: x => (s.admin.team.find(m => m.email === x.snoozedBy) || {}).name || x.snoozedBy }, { k: 'r', h: 'Reason', r: x => x.snoozeReason }, { k: 'u', h: 'Returns in', r: x => Math.max(0, Math.round((x.until - Date.now()) / 60000)) + 'm' }]} /></Card>
    <Card pad={false} title="Hand-over notes" sub="What admins wrote when they let go of a task"><Table rows={handoffs.slice(0, 15).map(h => ({ ...h }))} empty="No hand-overs yet." cols={[{ k: 'w', h: 'From', w: 150, r: h => (s.admin.team.find(m => m.email === h.by) || {}).name || h.by }, { k: 'k', h: 'Item', w: 130, r: h => <b className="mono">{h.key}</b> }, { k: 't', h: 'Note', r: h => h.text }, { k: 'a', h: 'When', w: 110, r: h => age(h.ts) + ' ago' }]} /></Card>
    <Card pad={false} title="Judgement log" sub="Every decision an admin made. A different admin can rate how it was handled; you cannot rate your own.">
      <div className="av-toolbar" style={{ padding: '0 14px' }}><select className="av-select" value={who} onChange={e => setWho(e.target.value)} aria-label="Admin"><option value="all">All admins</option>{s.admin.team.map(m => <option key={m.email} value={m.email}>{m.name}</option>)}</select><Seg value={vf} onChange={setVf} items={[['all', 'All'], ['none', 'Not rated'], ['good', 'Well'], ['bad', 'Poorly'], ['mixed', 'Mixed'], ['follow', 'Follow-up']]} /></div>
      <Table rows={rows} empty="No decisions match." cols={[{ k: 'w', h: 'Admin', w: 140, r: d => (s.admin.team.find(m => m.email === d.who) || {}).name || d.who }, { k: 'a', h: 'Decision', r: d => <><b>{d.action}</b><div className="sub">{d.target}{d.detail ? ' · ' + d.detail.slice(0, 90) : ''}</div></> }, { k: 't', h: 'When', w: 120, r: d => dt(d.ts) },
        { k: 'v', h: 'Review', w: 220, r: d => d.verdict ? <><Badge kind={{ good: 'ok', bad: 'bad', mixed: 'gold', follow: 'blue' }[d.verdict.verdict]} dot>{JUDGE_VERDICTS[d.verdict.verdict]}</Badge><div className="sub">{d.verdict.note} · {(s.admin.team.find(m => m.email === d.verdict.by) || {}).name || d.verdict.by}</div></> : (d.who !== me || sup) ? <Btn sm onClick={() => { setRate(d); setV('good'); }}>Rate</Btn> : <span className="sub">Yours</span> }]} /></Card>
    {rate && <Ask title="Rate this decision" label="Save rating" text={rate.action + ' · ' + rate.target} field={v === 'good' ? 'Note (optional)' : 'What went well or badly, so they can learn'} required={v !== 'good'} onNo={() => setRate(null)} onYes={n => { const r = A.adm.judge(rate.id, v, n); if (r && r.error) { toast(r.error, 'error'); return false; } setRate(null); toast('Rating saved'); }} extra={<Field label="Verdict"><Seg value={v} onChange={setV} items={Object.entries(JUDGE_VERDICTS)} /></Field>} />}
  </div>);
}
