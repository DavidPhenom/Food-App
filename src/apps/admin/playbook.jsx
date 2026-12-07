import React, { useState } from 'react';
import { A } from '../../store';
import { toast } from '../../core/ui';
import * as PB from '../../data/playbooks';
import { useAdmin, Badge, Btn, Field } from './ui';
import { FormAsk } from './docs';
import { dt } from './data';

const run = (r, ok) => { if (r && r.error) { toast(r.error, 'error'); return false; } toast(ok); return true; };
export function PlaybookBadge({ inc }) { const { s } = useAdmin(), p = PB.progress(PB.playbooksOf(s), inc); return <Badge kind={p.done === p.total ? 'ok' : 'blue'}>{p.done}/{p.total} steps</Badge>; }
export function PlaybookModal({ inc, onClose }) {
  const { s } = useAdmin(), P = PB.playbooksOf(s), steps = PB.stepsFor(P, inc.kind), done = (P.runs[inc.id] || {}).done || {}, [ask, setAsk] = useState(null), [edit, setEdit] = useState(false);
  const can = A.playbook && true;
  return (<><div className="av-scrim hi" onClick={onClose} /><div className="av-modal" role="dialog" aria-label="Playbook" style={{ maxWidth: 640, maxHeight: '85vh', overflow: 'auto' }}>
    <h3>Playbook for {inc.id} <span className="sub">({inc.kind})</span></h3>
    <p className="sub">Starting steps, not legal advice. Your food-safety adviser should review and edit them. Mark each step with what was done.</p>
    {steps.map(x => { const d = done[x.id]; return <div key={x.id} className="row" style={{ gap: 8, padding: '6px 0', borderTop: '1px solid var(--av-line, #0002)', alignItems: 'flex-start' }}>
      <div className="grow">{d ? <s>{x.text}</s> : x.text}{d && <div className="sub">{d.by}, {dt(d.at)}: {d.note}</div>}</div>
      {d ? <Btn sm onClick={() => setAsk({ t: 'undo', x })}>Reopen</Btn> : <Btn sm kind="pri" onClick={() => setAsk({ t: 'tick', x })}>Done</Btn>}</div>; })}
    {(P.runs[inc.id] || {}).reopened && <div className="sub" style={{ marginTop: 8 }}>Reopened {(P.runs[inc.id].reopened).length} time(s).</div>}
    <div className="row" style={{ gap: 8, justifyContent: 'flex-end', marginTop: 14 }}><Btn onClick={() => setEdit(true)}>Edit these steps</Btn><Btn kind="pri" onClick={onClose}>Close</Btn></div>
    {ask && ask.t === 'tick' && <FormAsk title="Mark step done" text={ask.x.text} label="Save" onNo={() => setAsk(null)} onYes={v => { if (run(A.playbook.tick(inc.id, ask.x.id, v.note), 'Step recorded.')) setAsk(null); }} fields={[{ k: 'note', label: 'What was done', type: 'area', required: true }]} />}
    {ask && ask.t === 'undo' && <FormAsk title="Reopen step" text={ask.x.text} label="Reopen" onNo={() => setAsk(null)} onYes={v => { if (run(A.playbook.undo(inc.id, ask.x.id, v.reason), 'Reopened.')) setAsk(null); }} fields={[{ k: 'reason', label: 'Why', type: 'area', required: true }]} />}
    {edit && <FormAsk title={'Steps for ' + inc.kind} text="One step per line. Done steps keep their record if the wording is unchanged." label="Save steps" onNo={() => setEdit(false)} init={{ t: steps.map(x => x.text).join('\n') }} onYes={v => { if (run(A.playbook.setSteps(inc.kind, String(v.t || '').split('\n')), 'Steps saved.')) setEdit(false); }} fields={[{ k: 't', label: 'Steps', type: 'area', required: true }]} />}
  </div></>);
}
