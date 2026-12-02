import React, { useState, useEffect } from 'react';
import { useStore, A } from '../store';
import * as K from '../data/kitchen';
import * as X from '../data/extras';
import { Box, TextInput, Chip, toast, saveFile } from '../core/ui';
import { enablePush, disablePush } from '../core/push';
import { ago } from '../core/format';

const Err = ({ e }) => (e ? <div className="xs" role="alert" style={{ color: 'var(--danger)', fontWeight: 600 }}>{e}</div> : null);

/* Say or type one short sentence. It is read back, and nothing is saved until you confirm. */
function Voice({ who }) {
  const [t, setT] = useState(''), [p, setP] = useState(null), [e, setE] = useState(''), [hear, setHear] = useState(false);
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const parse = txt => { const r = A.kitchen.voiceParse(txt); if (r.error) { setP(null); setE(r.error); } else { setE(''); setP(r); } };
  const listen = () => { try { const r = new SR(); r.lang = 'en-NG'; r.onresult = ev => { const x = ev.results[0][0].transcript; setT(x); parse(x); }; r.onend = () => setHear(false); r.onerror = () => { setHear(false); setE('The microphone did not work. Type it instead.'); }; setHear(true); r.start(); } catch (x) { setE('The microphone is not available here. Type it instead.'); } };
  return (
    <Box title="Voice entry" hint="Say or type one sentence. It is read back to you and nothing is saved until you confirm.">
      <div className="row" style={{ gap: 6 }}><div style={{ flex: 1 }}><TextInput placeholder='"Fridge 4 degrees"' aria-label="Say or type" data-testid="voice-text" value={t} onChange={x => setT(x.target.value)} /></div>
        {SR && <button type="button" className="btn sec" style={{ width: 'auto' }} data-testid="voice-listen" onClick={listen} aria-label="Speak">{hear ? 'Listening…' : 'Speak'}</button>}
        <button type="button" className="btn sec" style={{ width: 'auto' }} data-testid="voice-go" onClick={() => parse(t)}>Read</button></div>
      <div className="xs muted">Understood: a temperature (“fridge 4 degrees”), “start cooling jollof rice”, “note …”. Anything else is refused, not guessed.{!SR && ' Speaking needs a browser with speech recognition; typing always works.'}</div>
      <Err e={e} />
      {p && <div className="card col" style={{ padding: 10, gap: 6 }} data-testid="voice-proposal"><b className="sm">{p.say}?</b>
        <div className="row" style={{ gap: 8 }}><button type="button" className="btn" data-testid="voice-confirm" onClick={() => { const r = A.kitchen.voiceConfirm(who, p); if (r.error) return setE(r.error); toast('Saved'); setP(null); setT(''); }}>Yes, save it</button><button type="button" className="btn sec" onClick={() => setP(null)}>No</button></div></div>}
    </Box>
  );
}

function Claim({ who, kit }) {
  const [id, setId] = useState(''), [pol, setPol] = useState(''), [cl, setCl] = useState(''), [txt, setTxt] = useState(''), [lk, setLk] = useState(null), [e, setE] = useState('');
  return (
    <Box title="Incident pack for an insurer" hint="Puts the records around one incident into one readable file. FoodVerse does not send it or judge a claim. The data file is FoodVerse’s own format, not an insurer standard.">
      {!kit.incidents.length ? <div className="xs muted">Write an incident first.</div> : <>
        <div className="input"><select aria-label="Incident" data-testid="claim-pick" value={id} onChange={x => { setId(x.target.value); setTxt(''); }}><option value="">Choose an incident</option>{kit.incidents.map(i => <option key={i.id} value={i.id}>{i.kind} · {ago(i.ts)}</option>)}</select></div>
        <TextInput placeholder="Policy reference (optional)" aria-label="Policy reference" value={pol} onChange={x => setPol(x.target.value)} />
        <TextInput placeholder="Prepared for (optional)" aria-label="Prepared for" value={cl} onChange={x => setCl(x.target.value)} />
        <button type="button" className="btn" data-testid="claim-build" disabled={!id} onClick={() => setTxt(A.kitchen.claimPack(who, id, { policy: pol, claimant: cl }) || '')}>Build the pack</button>
        <button type="button" className="btn sec" data-testid="claim-json" disabled={!id} onClick={() => { const j = A.kitchen.claimJson(who, id, { policy: pol, claimant: cl }); if (j) saveFile('incident-pack-' + id + '.json', j, 'Data file saved'); }}>Download as data file (JSON)</button>
        {txt && <><pre className="xs" data-testid="claim-text" style={{ whiteSpace: 'pre-wrap', maxHeight: 220, overflow: 'auto', background: 'var(--surface2, #F2F2EF)', padding: 8, borderRadius: 8 }}>{txt}</pre><button type="button" className="link" style={{ textAlign: 'left' }} onClick={() => saveFile('incident-pack-' + id + '.txt', txt, 'Pack saved')}>Save as a file</button>
          <button type="button" className="btn sec" data-testid="claim-share" onClick={async () => { const r = await A.kitchen.shareDoc(who, 'pack', 'Incident record pack ' + id, txt, 'ok', 7); if (r.error) { setE(r.error); setLk(null); } else { setE(''); setLk(r); } }}>Make a 7-day link to send</button><Err e={e} />
          {lk && <div className="sm" data-testid="claim-link" style={{ wordBreak: 'break-all' }}><b>{lk.url}</b><div className="xs muted">Anyone with this link can read the pack until it expires or you withdraw it. Every view is logged. Withdraw it under Watch view and links.</div></div>}</>}
      </>}
    </Box>
  );
}

/* A small, high-contrast summary sized for a watch-sized screen. It runs in the browser; there is no app for a smartwatch. */
export function Glance({ who, onClose }) {
  const [, tick] = useState(0); useEffect(() => { const i = setInterval(() => tick(x => x + 1), 15000); return () => clearInterval(i); }, []);
  const g = A.kitchen.glance(who), bad = g.level !== 'ok';
  return (
    <div role="dialog" aria-label="Watch view" data-testid="glance" style={{ position: 'fixed', inset: 0, zIndex: 90, background: bad ? '#7A1F1F' : '#0B3B2A', color: '#fff', display: 'grid', placeItems: 'center', padding: 16, textAlign: 'center' }}>
      <div className="col" style={{ gap: 10, maxWidth: 260 }}>
        <div style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.1 }} data-testid="glance-head">{g.headline}</div>
        {g.count > 1 && <div style={{ fontSize: 16 }}>{g.count} things need you</div>}
        {g.clocks.map((c, i) => <div key={i} style={{ fontSize: 18 }}>{c.item}: {c.state === 'running' ? (c.left || 'running') + ' left' : c.state === 'late' ? 'late' : 'over limit'}</div>)}
        <button type="button" onClick={onClose} style={{ marginTop: 8, padding: '10px 18px', borderRadius: 999, border: '2px solid #fff', background: 'transparent', color: '#fff', fontWeight: 700 }}>Close</button>
      </div>
    </div>
  );
}

function Links({ who }) {
  const s = useStore(), docs = A.kitchen.docs(who), [e, setE] = useState(''); void s;
  return (<>
    <button type="button" className="btn sec" data-testid="watch-link" onClick={async () => { const g = A.kitchen.glance(who), r = await A.kitchen.shareDoc(who, 'watch', 'Kitchen status', [g.headline, ...g.clocks.map(c => `${c.item}: ${c.left || c.state}`)].join('\n'), g.level, 30); setE(r.error || ''); }}>Make a 30-day link for a watch or second phone</button>
    <Err e={e} />
    <div className="card col" style={{ padding: 8, gap: 6 }} data-testid="alert-box"><div className="xs"><b>Alerts to your phone, and a watch that mirrors it</b></div>
      <div className="xs muted">When something needs you (an incident, a late cooling clock, a held delivery, a recheck), the live server sends a phone notification. Most smartwatches repeat phone notifications. There is no FoodVerse watch app. Alerts are found while the app is open on the kitchen device, and each one is sent once. Needs the live server and notification permission.</div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button type="button" className="btn sec sm" style={{ width: 'auto' }} data-testid="alert-on" onClick={async () => { const r = await enablePush(); toast(r.ok ? 'Phone alerts are on for this device' : r.why, r.ok ? undefined : 'error'); }}>Turn on phone alerts</button><button type="button" className="btn sec sm" style={{ width: 'auto' }} onClick={async () => { const r = await disablePush(); toast(r.ok ? 'Phone alerts are off for this device' : r.why, r.ok ? undefined : 'error'); }}>Turn off</button><button type="button" className="btn sec sm" style={{ width: 'auto' }} data-testid="alert-now" onClick={async () => { const r = await A.kitchen.alertSync(who); toast(r.off ? 'Needs the live server' : r.sent ? r.sent + ' alert(s) sent' : 'Nothing new to alert', r.off ? 'error' : undefined); }}>Check now</button></div></div>
    {docs.map(d => <div key={d.token} className="card col" style={{ padding: 8, gap: 4 }} data-testid="doc-row"><div className="xs"><b>{d.kind === 'watch' ? 'Watch link' : 'Pack link'}</b> · expires {new Date(d.expires).toLocaleDateString()}</div><div className="xs" style={{ wordBreak: 'break-all' }}>{d.url}</div><button type="button" className="link" style={{ textAlign: 'left' }} data-testid="doc-withdraw" onClick={async () => { const r = await A.kitchen.revokeDoc(who, d.token); setE(r.error || ''); }}>Withdraw this link</button></div>)}
  </>);
}

export function More({ who, kit }) {
  const [w, setW] = useState(false);
  return (
    <>
      <Voice who={who} />
      <Claim who={who} kit={kit} />
      <Box title="Watch view and links" hint="A big, simple summary for a small screen. The link can be opened on any other device."><button type="button" className="btn sec" data-testid="glance-open" onClick={() => setW(true)}>Open watch view</button><Links who={who} /><div className="xs muted">The link opens a plain page that refreshes itself every 30 seconds and is kept up to date from this device while it is open. Any watch with a web browser can show it. There is no native smartwatch app and nothing buzzes the watch. Needs the live server.</div></Box>
      {w && <Glance who={who} onClose={() => setW(false)} />}
    </>
  );
}
