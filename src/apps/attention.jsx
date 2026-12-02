import React, { useEffect, useRef } from 'react';
import { useStore, A } from '../store';
import { Page, Box, Toggle, Chip, Banner, Ic, useNav, toast } from '../core/ui';
import { attentionFor, prefsOf, ROUTES, playAlert, audioReady, TONES, toneOf } from '../core/attention';
import { pl } from '../core/format';

const TONE = { danger: ['var(--danger-bg)', 'var(--danger)'], warn: ['var(--gold-bg)', 'var(--gold)'] };
const soundDue = (it, p) => it.cat && p.sound && p[it.cat] && (it.sound || (it.n != null && it.n <= p.soundDays));

/* Plays a tone, once per new item, when something needs attention and sound alerts are on. */
const heard = new Set();
export function AttentionWatcher({ role }) {
  const s = useStore(), p = prefsOf(s, role), items = attentionFor(s, role), pend = useRef(false);
  const due = items.filter(it => soundDue(it, p) && !heard.has(role + it.key));
  const sig = due.map(x => x.key).join('|');
  useEffect(() => {
    if (!due.length) return;
    const sev = due.some(x => x.sev === 'danger') ? 'danger' : 'warn';
    const ok = playAlert(sev, p.tone || undefined);
    if (ok) due.forEach(x => heard.add(role + x.key)); else pend.current = true;
    toast(`${sev === 'danger' ? 'Urgent' : 'Attention'}: ${due[0].title}${due.length > 1 ? ` (+${due.length - 1} more)` : ''}`, sev === 'danger' ? 'error' : undefined);
  }, [sig, role]);   // eslint-disable-line
  useEffect(() => { // browsers keep sound locked until the first tap: play as soon as it unlocks
    const f = () => { if (pend.current && audioReady()) { pend.current = false; due.forEach(x => heard.add(role + x.key)); playAlert(due.some(x => x.sev === 'danger') ? 'danger' : 'warn', p.tone || undefined); } };
    window.addEventListener('pointerdown', f); return () => window.removeEventListener('pointerdown', f);
  });
  return null;
}

export function AttentionBanner({ role }) {
  const nav = useNav(), s = useStore(), items = attentionFor(s, role);
  if (!items.length) return null;
  const top = items[0], [bg, fg] = TONE[top.sev], nDanger = items.filter(i => i.sev === 'danger').length;
  return (
    <button type="button" className="card row" style={{ padding: 14, gap: 12, textAlign: 'left', background: bg, boxShadow: `inset 0 0 0 1.5px ${fg}`, color: 'var(--ink)' }} onClick={() => nav.go(ROUTES[role].attention)} aria-label={`${items.length} {pl(items.length, 'item')} need attention`}>
      <div className="ico-tile" style={{ background: 'transparent', color: fg }}><Ic n={top.sev === 'danger' ? 'alert' : 'clock'} s={22} w={2.2} /></div>
      <div className="grow" style={{ minWidth: 0 }}><b style={{ color: fg }}>{nDanger ? `${nDanger} urgent` : `${items.length} to watch`}{items.length > 1 && nDanger && items.length > nDanger ? ` · ${items.length - nDanger} more` : ''}</b><div className="xs" style={{ marginTop: 2 }}>{top.title}</div></div>
      <Ic n="right" s={17} c={fg} />
    </button>
  );
}

export function AttentionScreen({ role }) {
  const nav = useNav(), s = useStore(), p = prefsOf(s, role), items = attentionFor(s, role), R = ROUTES[role];
  const set = patch => A.alertPrefs(role, patch);
  const go = it => nav.go(it.go === 'docs' ? R.docs : it.go, it.params);
  return (
    <Page title="Attention centre" sub="Deadlines, complaints and sanctions" back>
      <div className="pad col" style={{ gap: 12 }}>
        {!items.length && <Banner kind="ok" icon="check">Nothing needs attention. Documents are valid and there are no open complaints or sanctions.</Banner>}
        {items.map(it => { const [bg, fg] = TONE[it.sev]; return (
          <div key={it.key} className="card row" style={{ padding: 14, gap: 12, background: bg, boxShadow: `inset 4px 0 0 ${fg}` }}>
            <div className="ico-tile" style={{ background: 'transparent', color: fg }}><Ic n={it.icon} s={20} w={2.2} /></div>
            <div className="grow" style={{ minWidth: 0 }}><b style={{ color: fg }}>{it.title}</b><div className="xs" style={{ marginTop: 2 }}>{it.sub}</div></div>
            <button type="button" className="btn sm" style={{ width: 'auto', background: fg, color: '#fff' }} onClick={() => go(it)}>{it.cta}</button>
          </div>); })}
        <Box title="Sound alerts" hint="A short tone when something new needs you.">
          <div className="row between"><span className="sm">Play a sound</span><Toggle on={p.sound} set={v => set({ sound: v })} label="Sound alerts" /></div>
          {p.sound && <>
            {[['docs', 'Document deadlines'], ['complaints', 'Complaints and disputes'], ['sanctions', 'Sanctions and warnings']].map(([k, l]) => <div key={k} className="row between"><span className="sm">{l}</span><Toggle on={p[k]} set={v => set({ [k]: v })} label={l} /></div>)}
            <div><div className="sm" style={{ marginBottom: 6 }}>Start the document tone this many days before expiry</div><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{[3, 7, 14, 30].map(d => <Chip key={d} on={p.soundDays === d} onClick={() => set({ soundDays: d })} icon={false}>{d} days</Chip>)}</div></div>
            <div><div className="sm" style={{ marginBottom: 6 }}>Choose your alert sound. Pick one that does not match other apps on your phone.</div>
              <div className="col" style={{ gap: 6 }}>{TONES.map(x => { const cur = toneOf(p.tone, role).id === x.id; return (<div key={x.id} className="row between card" style={{ padding: '8px 10px', boxShadow: cur ? 'inset 0 0 0 1.5px var(--brand2)' : undefined }}><button type="button" className="row grow" style={{ gap: 10, textAlign: 'left', background: 'none', border: 0, color: 'inherit', font: 'inherit' }} onClick={() => { set({ tone: x.id }); if (!playAlert('warn', x.id)) toast('Your browser blocked sound. Tap again.', 'error'); }} aria-pressed={cur}><span style={{ width: 18, height: 18, borderRadius: 9, border: '2px solid var(--brand2)', background: cur ? 'var(--brand2)' : 'transparent', flex: 'none' }} /><b className="sm">{x.name}</b></button><button type="button" className="btn sec sm" style={{ width: 'auto' }} aria-label={'Play ' + x.name} onClick={() => playAlert('warn', x.id)}><Ic n="play" s={14} /></button></div>); })}</div></div>
            <button type="button" className="btn sec" onClick={() => { if (!playAlert('danger', p.tone || undefined)) toast('Your browser blocked sound. Tap again.', 'error'); }}><Ic n="bell" s={18} />Test the urgent version (plays twice)</button>
          </>}
          <div className="xs muted">Colours still show with sound off: gold means attention soon, red means expired, missing or urgent. Expired items sound even if a deadline tone is off, unless sound is off here.</div>
        </Box>
      </div>
    </Page>
  );
}

/* Customer alerts: when an order is declined or cancelled the customer hears a tone and gets a pop-up,
   plus a system notification when the browser allows it, unless they switched this off in Settings. */
const seenAlert = new Set(), mountedAt = Date.now();
export function CustomerAlertWatcher({ role = 'customer' }) {
  const s = useStore(), nav = useNav(), n = role === 'customer' ? ((s.user && s.user.notif) || {}) : {}, on = n.orders !== false && n.alerts !== false, tone = n.tone || (role === 'customer' ? undefined : prefsOf(s, role).tone);
  const fresh = (s.notifs[role] || []).filter(x => x.alert && !x.read && x.ts >= mountedAt - 2000 && !seenAlert.has(x.id));
  const sig = fresh.map(x => x.id).join('|');
  useEffect(() => {
    if (!fresh.length) return;
    fresh.forEach(x => seenAlert.add(x.id));
    if (!on) return;
    const x = fresh[0];
    playAlert('danger', tone || 'chime');
    toast(`${x.title}: ${x.body}`, 'error');
    try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') { const nt = new Notification(x.title, { body: x.body, tag: x.id }); nt.onclick = () => { try { window.focus(); } catch (e) { /* */ } nav.go(x.screen || 'notifications', x.params || {}); }; } } catch (e) { /* system notifications not available here */ }
  }, [sig]);   // eslint-disable-line
  return null;
}
