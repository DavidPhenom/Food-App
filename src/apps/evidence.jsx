import React, { useState } from 'react';
import { useNow } from '../core/now';
import { A } from '../store';
import { Chip, Sheet, Banner, Ic, toast } from '../core/ui';
import { ago } from '../core/format';
import { PhotoPick, VideoPick } from '../core/photopick';

export const CHEF_STAGES = ['Ingredients received', 'Cooking in progress', 'Sealed and labelled', 'Handed over'];
export const CATER_STAGES = ['Venue setup', 'Food on arrival', 'Service in progress', 'Cleared and finished'];
export const CUSTOMER_STAGES = ['Condition on arrival', 'Problem found'];

/* Photo evidence for a job. Each photo is fingerprinted and written to the contract's tamper-evident log,
   so either side can show what happened if there is a dispute. Photos cannot be deleted. */
export function EvidenceCard({ kind, b, me, stages, canAdd = true, hint }) {
  useNow();
  const list = b.evidence || [], [stage, setStage] = useState(stages[0]), [note, setNote] = useState(''), [view, setView] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const pick = async (photo, video) => {
    setBusy(true); setErr('');
    try { const r = A.evidence.add(kind, b.id, { stage, note, photo, video, by: me }); if (r.error) setErr(r.error); else { setNote(''); toast(video ? 'Video saved to the contract log' : 'Photo saved to the contract log'); } }
    catch (x) { setErr(x.message); } setBusy(false);
  };
  const open = list.find(x => x.id === view);
  return (
    <div className="card col" style={{ padding: 16, gap: 10 }}>
      <div className="row between"><b style={{ fontSize: 16 }}>Evidence photos and videos</b><span className="num xs muted">{list.length} saved</span></div>
      {hint && <div className="xs muted">{hint}</div>}
      {canAdd && <>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Stage">{stages.map(x => <Chip key={x} on={stage === x} onClick={() => setStage(x)} icon={false}>{x}</Chip>)}</div>
        <div className="input"><input value={note} onChange={e => setNote(e.target.value)} placeholder="Short note (optional)" aria-label="Evidence note" maxLength={200} /></div>
        <div className="row" style={{ gap: 8 }}>
          <PhotoPick has={false} label="item" max={760} q={0.62} onPhoto={pick} />
        </div>
        <div className="row" style={{ gap: 8 }}>
          <VideoPick onVideo={v => pick(null, v)} />

        </div>
        {err && <div role="alert" className="xs" style={{ color: 'var(--danger)', fontWeight: 600 }}>{err}</div>}
      </>}
      {!list.length ? <Banner kind={me === 'customer' ? 'info' : 'gold'} icon="camera">{me === 'customer' ? 'No photos yet.' : 'No photos yet. Photos protect you if the customer disputes the job.'}</Banner>
        : <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{list.map(e => <button key={e.id} type="button" onClick={() => setView(e.id)} aria-label={`Open ${e.video ? 'video' : 'photo'}: ${e.stage}`} style={{ width: 84, borderRadius: 12, overflow: 'hidden', textAlign: 'left', background: 'var(--surface2)' }}>{e.video ? <div style={{ width: 84, height: 70, display: 'grid', placeItems: 'center', background: '#111', color: '#fff' }}><Ic n="camera" s={22} /><span className="xs">Video</span></div> : <img src={e.photo} alt={e.stage} style={{ width: 84, height: 70, objectFit: 'cover', display: 'block' }} />}<div className="xs" style={{ padding: '3px 6px', lineHeight: 1.2 }}><b>{e.stage}</b><div className="muted">{e.by}</div></div></button>)}</div>}
      {open && <Sheet close={() => setView(null)} tall label="Evidence photo">{open.video ? <video src={open.video} controls playsInline style={{ width: '100%', maxHeight: '55%', borderRadius: 14, background: '#000' }} /> : <img src={open.photo} alt={open.stage} style={{ width: '100%', maxHeight: '55%', objectFit: 'contain', borderRadius: 14, background: '#000' }} />}<div className="col" style={{ gap: 4, marginTop: 10 }}><b>{open.stage}</b>{open.note && <div className="sm">{open.note}</div>}<div className="xs muted">Added by {open.by} · {ago(open.ts)} ago · {new Date(open.ts).toLocaleString('en-NG')}</div><div className="xs muted num">Fingerprint {open.sha.slice(0, 20)}… (in the contract log)</div></div></Sheet>}
    </div>
  );
}
export const EvidenceStrip = ({ b }) => (b.evidence || []).filter(e => !e.video).length ? <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{b.evidence.filter(e => !e.video).map(e => <img key={e.id} src={e.photo} alt={e.stage} title={`${e.stage} · ${e.by}`} style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 10 }} />)}</div> : null;
