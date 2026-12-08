import React, { useState } from 'react';
import { useNow } from '../core/now';
import * as C from '../engine/contract';
import { ALLERGENS, GOALS } from '../data/seed';
import { Pill, Chip, Toggle, Seg, Field, TextInput, Banner, Ic, Divider, AllergenChips } from '../core/ui';
import { fmtDate, fmtTime, clock } from '../core/format';

export const statusPill = b => <Pill kind={C.STATUS[b.status][1]}>{C.statusLabel(b)}</Pill>;
export const modeLabel = m => (m === 'online' ? 'Online · delivered' : 'On-site · at your home');
export const fitKind = l => (l === 'great' ? 'ok' : l === 'ok' ? 'gold' : 'warn');
export const slotsFor = c => { const l = c && c.hours ? slots.filter(t => t >= c.hours.from && t <= c.hours.to) : slots; return l.length ? l : slots; };
export const slots = (() => { const a = []; for (let h = 7; h <= 21; h++) { a.push(`${String(h).padStart(2, '0')}:00`); if (h < 21) a.push(`${String(h).padStart(2, '0')}:30`); } return a; })();

const Row = ({ title, sub, on, set }) => (
  <div className="row" style={{ gap: 12, padding: '10px 0' }}>
    <div className="grow"><div style={{ fontWeight: 600, fontSize: 14.5 }}>{title}</div>{sub && <div className="xs muted" style={{ marginTop: 1 }}>{sub}</div>}</div>
    <Toggle on={on} set={set} label={title} />
  </div>
);
const Group = ({ title, sub, children }) => (
  <div className="card" style={{ padding: '16px 16px 8px', marginBottom: 12 }}>
    <div style={{ fontFamily: "'Fredoka','Nunito',system-ui,sans-serif", fontWeight: 700, fontSize: 17 }}>{title}</div>
    {sub && <div className="xs muted" style={{ margin: '2px 0 8px' }}>{sub}</div>}
    <div style={{ marginTop: 6 }}>{children}</div>
  </div>
);


/* A list of free-text items the person can add and remove. */
export function TextList({ items, set, placeholder, label, empty }) {
  const [v, setV] = useState('');
  const add = () => { const x = v.trim(); if (!x) return; set([...items, x]); setV(''); };
  return (
    <div className="col" style={{ gap: 8, paddingBottom: 8 }}>
      {!items.length && <div className="xs muted">{empty}</div>}
      {items.map((x, i) => <div key={i} className="card row" style={{ padding: '8px 12px', gap: 10, boxShadow: 'none', background: 'var(--surface2)' }}><span className="sm grow">{x}</span><button type="button" className="iconbtn" aria-label={`Remove ${x}`} onClick={() => set(items.filter((_, j) => j !== i))}><Ic n="x" s={16} /></button></div>)}
      <div className="row" style={{ gap: 8 }}><div className="grow"><TextInput value={v} onChange={e => setV(e.target.value)} placeholder={placeholder} aria-label={`Add ${label}`} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /></div><button type="button" className="btn sec sm" disabled={!v.trim()} onClick={add}><Ic n="plus" s={16} />Add</button></div>
    </div>
  );
}
/* Free-form rules, each either must-follow (signed and enforced) or a preference. */
export function CustomRules({ items, set }) {
  const [v, setV] = useState(''), [must, setMust] = useState(true);
  const add = () => { const x = v.trim(); if (!x) return; set([...items, { text: x, must }]); setV(''); };
  return (
    <div className="col" style={{ gap: 8, paddingBottom: 8 }}>
      {!items.length && <div className="xs muted">No extra rules yet.</div>}
      {items.map((x, i) => <div key={i} className="card row" style={{ padding: '8px 12px', gap: 10, boxShadow: 'none', background: x.must ? 'var(--danger-bg)' : 'var(--surface2)' }}><span className="sm grow">{x.text}</span><Pill kind={x.must ? 'danger' : undefined}>{x.must ? 'Must follow' : 'Preference'}</Pill><button type="button" className="iconbtn" aria-label={`Remove ${x.text}`} onClick={() => set(items.filter((_, j) => j !== i))}><Ic n="x" s={16} /></button></div>)}
      <TextInput value={v} onChange={e => setV(e.target.value)} placeholder="No pork anywhere in the house" aria-label="Add a rule" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
      <div className="row" style={{ gap: 8 }}><Seg style={{ flex: 1 }} options={[{ v: 'must', label: 'Must follow' }, { v: 'pref', label: 'Preference' }]} value={must ? 'must' : 'pref'} onChange={x => setMust(x === 'must')} /><button type="button" className="btn sec sm" disabled={!v.trim()} onClick={add}><Ic n="plus" s={16} />Add rule</button></div>
    </div>
  );
}

/* The rulebook: everything the customer wants enforced. Used while hiring and from the profile. */
export function RulebookEditor({ rules, set, mode = 'online' }) {
  const up = (k, v) => set({ ...rules, [k]: v });
  const nest = (k, p) => set({ ...rules, [k]: { ...rules[k], ...p } });
  const has = n => rules.allergens.some(a => a.name === n);
  const toggleA = n => up('allergens', has(n) ? rules.allergens.filter(a => a.name !== n) : [...rules.allergens, { name: n, severity: 'severe' }]);
  const sev = (n, v) => up('allergens', rules.allergens.map(a => (a.name === n ? { ...a, severity: v } : a)));
  const goalNames = GOALS.map(g => g[0]).filter(g => g !== 'No preference');
  const toggleG = g => up('goals', rules.goals.includes(g) ? rules.goals.filter(x => x !== g) : [...rules.goals, g]);
  const on = mode === 'online';
  return (
    <div>
      <Group title="Allergens to exclude" sub="Each one becomes a MUST FOLLOW clause the chef signs before accepting.">
        <div style={{ marginBottom: 12 }}><AllergenChips list={ALLERGENS} value={rules.allergens.map(a => a.name)} onToggle={toggleA} onAdd={n => up('allergens', [...rules.allergens, { name: n, severity: 'severe', custom: true }])} /></div>
        {rules.allergens.map(a => (
          <div key={a.name} className="row between" style={{ padding: '6px 0 12px', gap: 10 }}>
            <b style={{ fontSize: 14 }}>{a.name}</b>
            <Seg style={{ width: 210 }} options={[{ v: 'severe', label: 'Severe' }, { v: 'sensitive', label: 'Sensitivity' }]} value={a.severity} onChange={v => sev(a.name, v)} />
          </div>
        ))}
        {!rules.allergens.length && <div className="xs muted" style={{ paddingBottom: 10 }}>No allergens selected. The chef is not asked to avoid anything specific.</div>}
        {rules.allergens.length > 0 && <>
          <Divider />
          <div className="xs muted" style={{ margin: '10px 0 2px', fontWeight: 600 }}>Cross-contact controls</div>
          <Row title="Separate, freshly washed utensils" on={rules.cross.utensils} set={v => nest('cross', { utensils: v })} />
          <Row title="Sanitised surfaces and cookware" on={rules.cross.surfaces} set={v => nest('cross', { surfaces: v })} />
          <Row title="Fresh oil, no shared fryer" on={rules.cross.oil} set={v => nest('cross', { oil: v })} />
        </>}
      </Group>

      <Group title="Ingredient checks" sub="The chef lists every ingredient and you approve it before any cooking starts.">
        <Field label="Submit the list at least"><Seg options={[{ v: '12', label: '12 hours' }, { v: '24', label: '24 hours' }, { v: '48', label: '48 hours' }]} value={rules.ingredients.approval} onChange={v => nest('ingredients', { approval: v })} /></Field>
        <Row title="Photo proof of every packaged label" sub="Seasoning cubes, oils and spice mixes are where allergens hide." on={rules.ingredients.labels} set={v => nest('ingredients', { labels: v })} />
        <div style={{ padding: '6px 0 12px' }}><Field label="Who buys the groceries" hint={rules.ingredients.buyer === 'customer' ? 'You provide the ingredients. No grocery estimate is added to the price.' : 'The chef shops for them. An estimate is added to the price.'}><Seg options={[{ v: 'chef', label: 'Chef buys' }, { v: 'customer', label: 'I buy them' }]} value={rules.ingredients.buyer} onChange={v => nest('ingredients', { buyer: v })} /></Field></div>
      </Group>

      <Group title="Diet goals and taste" sub="Soft preferences. The chef aims for them, but they are not blocking.">
        <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>{goalNames.map(g => <Chip key={g} on={rules.goals.includes(g)} onClick={() => toggleG(g)}>{g}</Chip>)}</div>
        <Field label={`Calories per portion: about ${rules.kcal} kcal`}>
          <input type="range" min={300} max={1200} step={50} value={rules.kcal} onChange={e => up('kcal', +e.target.value)} aria-label="Calories per portion" style={{ width: '100%', accentColor: 'var(--brand2)' }} />
        </Field>
        <div style={{ height: 12 }} />
        <Field label="Spice level"><Seg options={['Mild', 'Medium', 'Hot']} value={rules.spice} onChange={v => up('spice', v)} /></Field>
        <div style={{ height: 12 }} />
        <Field label="Likes"><TextInput value={rules.likes} onChange={e => up('likes', e.target.value)} placeholder="Smoky flavours, plantain" /></Field>
        <div style={{ height: 10 }} />
        <Field label="Dislikes"><TextInput value={rules.dislikes} onChange={e => up('dislikes', e.target.value)} placeholder="Mushrooms, coriander" /></Field>
        <div style={{ height: 12 }} />
      </Group>

      <Group title="Privacy" sub={on ? 'Your address and identity stay hidden from the chef.' : 'The chef is coming to your home. Set how much they can see.'}>
        <Row title="Use an alias with the chef" sub="They never see your full name, phone or email." on={rules.privacy.alias} set={v => nest('privacy', { alias: v })} />
        <Row title={on ? 'No social media mention' : 'No photos or videos'} sub={on ? 'The chef will not post about you or the order.' : 'Of you, your family, your home or documents.'} on={rules.privacy.noPhotos} set={v => nest('privacy', { noPhotos: v })} />
        {!on && <Row title="Check ID and arrival code at the door" sub="You see the chef's verified ID and a one-time code first." on={rules.privacy.idCheck} set={v => nest('privacy', { idCheck: v })} />}
        {!on && <Row title="Chef arrives alone" sub="No assistants or visitors." on={rules.privacy.alone} set={v => nest('privacy', { alone: v })} />}
        <Row title="Confidentiality agreement (NDA)" sub="Everything seen or heard stays private." on={rules.privacy.nda} set={v => nest('privacy', { nda: v })} />
      </Group>

      <Group title="Hygiene" sub="Standard clauses. Switch off what you do not need.">
        <Row title="Hand-wash before cooking" on={rules.hygiene.handwash} set={v => nest('hygiene', { handwash: v })} />
        <Row title="Gloves for ready-to-eat food" on={rules.hygiene.gloves} set={v => nest('hygiene', { gloves: v })} />
        {!on && <Row title="Chef brings their own equipment" on={rules.hygiene.equipment} set={v => nest('hygiene', { equipment: v })} />}
        {!on && <Row title="Kitchen cleaned before leaving" on={rules.hygiene.cleanup} set={v => nest('hygiene', { cleanup: v })} />}
        <Divider />
        <div className="xs muted" style={{ margin: '10px 0 6px', fontWeight: 600 }}>Your own hygiene requirements</div>
        <TextList items={rules.customHygiene || []} set={l => up('customHygiene', l)} placeholder="Remove shoes and wear a hair net" label="hygiene requirement" empty="None added. Anything you add here is a must-follow rule the chef signs." />
      </Group>

      <Group title="Any other rules" sub="Anything the lists above do not cover: religious, cultural, medical, household or kitchen rules.">
        <CustomRules items={rules.custom || []} set={l => up('custom', l)} />
      </Group>
    </div>
  );
}

/* Compact read-only summary of the rules inside a booking. */
export function RuleChips({ rules }) {
  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
      {rules.allergens.map(a => <Pill key={a.name} kind="danger" icon="ban">No {a.name.toLowerCase()}{a.severity === 'severe' ? ' (severe)' : ''}</Pill>)}
      {rules.goals.map(g => <Pill key={g} kind="ok">{g}</Pill>)}
      {rules.privacy.alias && <Pill icon="eyeoff">Alias only</Pill>}
      {rules.privacy.noPhotos && <Pill icon="camera">No photos</Pill>}
      {rules.privacy.idCheck && <Pill icon="key">ID check</Pill>}
      {rules.privacy.nda && <Pill icon="lock">NDA</Pill>}
      {((rules.custom || []).filter(x => x.must).length + (rules.customHygiene || []).length) > 0 && <Pill kind="danger" icon="contract">{(rules.custom || []).filter(x => x.must).length + (rules.customHygiene || []).length} custom rules</Pill>}
      {!rules.allergens.length && !rules.goals.length && <span className="xs muted">No special rules</span>}
    </div>
  );
}

/* The contract text, section by section. */
export function Clauses({ b, chef, open0 = true, secs: given }) {
  const secs = given || C.buildClauses(b, chef);
  const [open, setOpen] = useState(open0 ? { 2: true } : {});
  return (
    <div className="col" style={{ gap: 8 }}>
      {secs.map(sec => {
        const hard = sec.items.filter(i => i.kind === 'hard').length, isOpen = !!open[sec.n];
        return (
          <div key={sec.n} className="card" style={{ overflow: 'hidden' }}>
            <button type="button" className="row between" style={{ width: '100%', padding: '13px 14px', textAlign: 'left' }} aria-expanded={isOpen} onClick={() => setOpen({ ...open, [sec.n]: !isOpen })}>
              <span style={{ fontWeight: 700, fontSize: 14.5 }}>{sec.n}. {sec.title}</span>
              <span className="row" style={{ gap: 8 }}>{hard > 0 && <Pill kind="danger">{hard} must follow</Pill>}<Ic n={isOpen ? 'up' : 'down'} s={17} c="var(--ink3)" /></span>
            </button>
            {isOpen && <div className="col" style={{ padding: '0 14px 12px', gap: 10 }}>
              {sec.items.map(i => (
                <div key={i.id} style={{ fontSize: 13.5, lineHeight: 1.45, padding: i.kind === 'hard' ? '9px 11px' : 0, borderRadius: 12, background: i.kind === 'hard' ? 'var(--danger-bg)' : 'transparent', color: i.kind === 'hard' ? 'var(--ink)' : 'var(--ink2)' }}>
                  <b className="num" style={{ marginRight: 6 }}>{i.id}</b>{i.kind === 'hard' && <b style={{ color: 'var(--danger)', fontSize: 11.5, letterSpacing: '.02em', marginRight: 6 }}>MUST FOLLOW</b>}{i.text}
                </div>
              ))}
            </div>}
          </div>
        );
      })}
    </div>
  );
}

/* Tamper-evident ledger: re-computes every hash and says whether the chain is intact. */
export function LedgerView({ b }) {
  useNow();
  const v = C.verifyLedger(b.ledger);
  return (
    <div>
      <Banner kind={v.ok ? 'ok' : 'danger'} icon={v.ok ? 'shield' : 'alert'}>{v.ok ? `Chain verified. All ${v.n} entries link to each other and none were altered.` : `Entry #${v.at} does not match. This record was altered.`}</Banner>
      <div className="col" style={{ marginTop: 12, gap: 0 }}>
        {b.ledger.map((e, i) => (
          <div key={e.i} className="row" style={{ gap: 12, alignItems: 'flex-start', paddingBottom: 14 }}>
            <div className="col" style={{ alignItems: 'center', alignSelf: 'stretch' }}>
              <i style={{ width: 10, height: 10, borderRadius: 5, background: 'var(--brand2)', marginTop: 5, flex: 'none' }} />
              {i < b.ledger.length - 1 && <i style={{ width: 2, flex: 1, background: 'var(--line)', marginTop: 3 }} />}
            </div>
            <div className="grow" style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{C.EVENT_LABEL[e.type] || e.type}</div>
              <div className="xs muted">{fmtDate(new Date(e.ts).toISOString().slice(0, 10))}, {clock(e.ts)} · {e.actor}</div>
              <div className="xs faint num" style={{ marginTop: 2, wordBreak: 'break-all' }}>#{e.i} · {e.hash.slice(0, 20)}…</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export const when = b => `${fmtDate(b.date)} · ${fmtTime(b.time)}`;
