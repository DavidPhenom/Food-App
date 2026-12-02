import React, { useState, useEffect } from 'react';
import { useStore, A } from '../store';
import * as GEO from '../data/geo';
import { Field, TextInput, Banner, toast, naira } from '../core/ui';

/* Delivery address for an online booking: pick or add one, pin it with the phone's location, and see exactly how the delivery charge is made up. */
const pin = (done, setMsg) => {
  if (!navigator.geolocation) { setMsg('This browser cannot share a location.'); return; } setMsg('Finding you…');
  navigator.geolocation.getCurrentPosition(p => { setMsg(''); done(+p.coords.latitude.toFixed(5), +p.coords.longitude.toFixed(5)); }, e => setMsg(e.code === 1 ? 'Location is blocked. Allow it for this site in your browser settings.' : 'Could not get your location. Try again outside.'), { enableHighAccuracy: true, timeout: 10000 });
};
export function ChargeLines({ q }) {
  if (!q) return null;
  return <div className="card col xs" style={{ padding: 12, gap: 4 }} data-testid="charge-lines">
    <div className="row between"><b>Delivery charge</b><b>{naira(q.amt)}</b></div>
    <div className="muted">{q.estimated ? 'Estimated at ' + q.km + ' km until the address has a map point.' : q.approx ? 'About ' + q.km + ' km, worked out from the area. Add a map point to make it exact.' : q.km + ' km by road from the kitchen.'}</div>
    {(q.parts || []).map((p, i) => <div key={i} className="row between muted"><span>{p.label}</span><span>{p.amt < 0 ? '-' : ''}{naira(Math.abs(p.amt))}</span></div>)}
  </div>;
}
export function DropPicker({ addrId, onPick, q, requirePoint }) {
  const s = useStore(), list = s.user.addresses, cur = list.find(a => a.id === addrId) || list[0];
  const [adding, setAdding] = useState(false), [f, setF] = useState({ label: '', line: '', forName: '', forPhone: '', paste: '' }), [msg, setMsg] = useState(''), [paste, setPaste] = useState('');
  const pt = cur ? GEO.pointOf(cur) : null, has = !!(pt && pt.exact);
  const applyPaste = (text, done) => { const r = GEO.parseMapPoint(text); if (!r) { setMsg('That does not look like a map link or coordinates. Paste a Google Maps or OpenStreetMap link, or two numbers like 6.4474, 3.4723.'); return; } setMsg(''); done(+Number(r.lat).toFixed(5), +Number(r.lng).toFixed(5)); };
  const save = () => {
    if (f.line.trim().length < 10) { setMsg('Enter the full street address.'); return; }
    const r = A.addAddress({ label: f.label.trim() || 'Delivery', line: f.line.trim(), notes: '', lat: f.lat, lng: f.lng, forName: f.forName.trim(), forPhone: f.forPhone.trim() });
    if (r && r.error) { setMsg(r.error); return; } setAdding(false); setMsg(''); setF({ label: '', line: '', forName: '', forPhone: '', paste: '' }); if (r && r.id) onPick(r.id);
  };
  return <div className="col" style={{ gap: 8 }} data-testid="drop-picker">
    <div className="input"><select value={cur ? cur.id : ''} onChange={e => onPick(e.target.value)} aria-label="Address">{list.map(a => <option key={a.id} value={a.id}>{a.label}{a.forName ? ' (for ' + a.forName + ')' : ''} · {a.line.split(',').slice(0, 2).join(',')}</option>)}</select></div>
    {cur && cur.forName && <div className="xs" data-testid="drop-recipient">Delivering to <b>{cur.forName}</b>{cur.forPhone ? ' · ' + cur.forPhone : ''}</div>}
    {cur && !has && pt && <Banner kind="info">No exact map point yet. The price uses the middle of {pt.area}, so it is a guide. Paste a map link, or stand at the spot and tap the button, to make it exact.</Banner>}
    {cur && !pt && <Banner kind={requirePoint ? 'warn' : 'info'}>We could not place this address on the map, so the distance is a guess. Paste a map link or share your location so the price is exact.</Banner>}
    {cur && <div className="col" style={{ gap: 8 }}>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn sec sm" onClick={() => pin((la, lo) => { A.updateAddress(cur.id, { lat: la, lng: lo }); toast('Map point saved'); }, setMsg)}>{has ? 'Update map point' : 'Use my current location'}</button>
        <button type="button" className="btn sec sm" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : 'Deliver somewhere else'}</button></div>
      <div className="row" style={{ gap: 8 }}><div className="input" style={{ flex: 1, minWidth: 0 }}><input value={paste} onChange={e => setPaste(e.target.value)} placeholder="Paste a map link or coordinates" aria-label="Paste map link" /></div>
        <button type="button" className="btn sec sm" style={{ width: 'auto' }} onClick={() => applyPaste(paste, (la, lo) => { A.updateAddress(cur.id, { lat: la, lng: lo }); setPaste(''); toast('Map point saved'); })}>Use</button></div>
    </div>}
    {adding && <div className="card col" style={{ padding: 12, gap: 8 }} data-testid="new-address">
      <div className="xs muted">The address you enter here is the one the delivery charge is worked out from.</div>
      <Field label="Name"><TextInput value={f.label} onChange={e => setF({ ...f, label: e.target.value })} placeholder="Mum's place" aria-label="New address name" /></Field>
      <Field label="Street address"><TextInput value={f.line} onChange={e => setF({ ...f, line: e.target.value })} placeholder="12 Adeola Odeku Street, Victoria Island, Lagos" aria-label="New street address" /></Field>
      <Field label="Who receives it? (leave empty if it is you)"><TextInput value={f.forName} onChange={e => setF({ ...f, forName: e.target.value })} placeholder="Name of the person" aria-label="Recipient name" /></Field>
      {f.forName.trim() && <Field label="Their phone number"><TextInput value={f.forPhone} onChange={e => setF({ ...f, forPhone: e.target.value })} placeholder="0803 000 0000" aria-label="Recipient phone" /></Field>}
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button type="button" className="btn sec sm" onClick={() => pin((la, lo) => setF(x => ({ ...x, lat: la, lng: lo })), setMsg)}>{f.lat != null ? 'Map point set' : 'Use my current location'}</button>
        <div className="input" style={{ flex: 1, minWidth: 140 }}><input value={f.paste} onChange={e => setF({ ...f, paste: e.target.value })} onBlur={() => f.paste.trim() && applyPaste(f.paste, (la, lo) => setF(x => ({ ...x, lat: la, lng: lo })))} placeholder="Or paste a map link" aria-label="New address map link" /></div></div>
      <button type="button" className="btn sm" onClick={save} data-testid="save-address">Save and use this address</button></div>}
    {msg && <div className="xs muted" role="status">{msg}</div>}
    <ChargeLines q={q} />
  </div>;
}

/* The server's exact figure (road distance) replaces the local estimate once it arrives; demo mode keeps the estimate. */
export function useServerQuote(local, args) {
  const [live, setLive] = useState(null), key = JSON.stringify(args || null);
  useEffect(() => { let off = false; setLive(null); if (!args) return; A.rateCard.liveQuote(args).then(r => { if (!off && r && Number.isFinite(r.amt)) setLive(r); }); return () => { off = true; }; }, [key]);
  return live && local ? { ...local, km: live.km, estimated: live.estimated, amt: live.amt, parts: live.parts, ...(live.delta != null ? { delta: live.delta, was: live.was } : {}), exact: true } : local;
}
