import React, { useState } from 'react';
import { A, useStore } from '../store';
import { Banner, Ic, toast } from '../core/ui';
import * as C from '../engine/contract';
import { CHEFS } from '../data/seed';
import { naira } from '../core/format';

const OPEN = ['requested', 'countered'], LIVE = ['accepted', 'ing_sub', 'ing_ok', 'cooking', 'delivered', 'onroute', 'ready'];
const TAG = { invited: 'Waiting to accept', accepted: 'Accepted', declined: 'Declined', noshow: 'Did not show', removed: 'Removed' };

/* Lead chef's team for this job: helpers, fixed percentage shares of the chef fee, acceptance, no-shows. */
export function TeamCard({ b, me }) {
  const st = useStore(), cover = new Set(st.coverPool || []);
  const hs = ((b.team || {}).helpers || []).filter(h => h.status !== 'removed'), [pick, setPick] = useState(''), [pct, setPct] = useState('20'), [repl, setRepl] = useState('');
  const open = OPEN.includes(b.status), live = LIVE.includes(b.status) || b.status === 'disputed';
  if (!open && !hs.length) return null;
  const taken = new Set(hs.filter(h => C.teamOf(b).includes(h)).map(h => h.id)), pool = CHEFS.filter(c => !c.hidden && c.id !== b.chefId && !taken.has(c.id));
  const fee = b.price.chefFee - (b.waitCharge || 0), sp = C.teamSharePct(b), lead = 100 - sp;
  const add = () => { const c = CHEFS.find(x => x.id === pick); if (!c) return toast('Choose a helper first.', 'error'); const r = A.teamInvite(b.id, { id: c.id, name: c.name }, Number(pct)); if (r && r.error) toast(r.error, 'error'); else { setPick(''); toast('Invite sent. They must accept before you can sign.'); } };
  return (
    <div className="card col" style={{ padding: 16, gap: 10 }} data-testid="team-card">
      <div className="row" style={{ gap: 8 }}><Ic n="users" s={20} /><b style={{ fontSize: 16 }}>Team for this job</b></div>
      {!hs.length && <div className="sm muted">Cooking with helpers? Add them here and set each helper's fixed share of your fee. You sign the job and stay responsible for it.</div>}
      {hs.map(h => (
        <div key={h.id} className="row between" data-testid={`helper-${h.id}`} style={{ gap: 8, alignItems: 'center' }}>
          <div className="col grow"><b className="sm">{h.name}</b><span className="xs muted">{h.share}% · about {naira(Math.floor(fee * h.share / 100))} · {TAG[h.status]}</span></div>
          {h.status === 'invited' && h.id === me && <button type="button" className="btn sec" data-testid={`accept-${h.id}`} onClick={() => A.teamRespond(b.id, h.id, true)}>Accept</button>}
          {h.status === 'invited' && open && h.id !== me && <button type="button" className="btn ghost" data-testid={`remove-${h.id}`} onClick={() => A.teamRemove(b.id, h.id)}>Remove</button>}
          {h.status === 'accepted' && live && b.status !== 'completed' && <button type="button" className="btn ghost" data-testid={`noshow-${h.id}`} onClick={() => { const r = A.teamNoShow(b.id, h.id, CHEFS.find(c => c.id === repl) && { id: repl, name: CHEFS.find(c => c.id === repl).name }); if (r && r.error) toast(r.error, 'error'); else toast('Recorded. Their share is not paid.'); }}>Did not show</button>}
        </div>
      ))}
      {hs.some(h => h.status === 'accepted') && live && <div className="input"><select value={repl} onChange={e => setRepl(e.target.value)} aria-label="Replacement helper" data-testid="repl-pick"><option value="">If someone does not show, I cover their share</option>{pool.filter(c => cover.has(c.id)).map(c => <option key={c.id} value={c.id}>Replace with {c.name} (cover pool)</option>)}</select></div>}
      {open && <div className="col" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <div className="input grow"><select value={pick} onChange={e => setPick(e.target.value)} aria-label="Helper" data-testid="team-pick"><option value="">Choose a helper</option>{pool.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="input" style={{ width: 84 }}><input inputMode="numeric" value={pct} onChange={e => setPct(e.target.value.replace(/\D/g, ''))} aria-label="Share percent" data-testid="team-pct" /></div><span className="sm" style={{ alignSelf: 'center' }}>%</span>
        </div>
        <button type="button" className="btn sec" data-testid="team-add" onClick={add}>Add helper</button>
      </div>}
      {hs.length > 0 && <div className="sm" data-testid="team-lead">You keep {lead}% (about {naira(Math.floor(fee * lead / 100))}). Helpers are paid out of your fee on your payout day; the customer's price does not change.</div>}
      {C.teamPending(b).length > 0 && open && <Banner kind="gold" icon="clock">You can sign once every helper accepts.</Banner>}
      <div className="xs muted">If a helper does not show up you remain responsible for the job. Their share is not paid, and you may name a replacement who must accept.</div>
    </div>
  );
}
