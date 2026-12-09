import React, { useState } from 'react';
import { A, useStore } from '../store';
import { Sheet, Ic, ListRow } from './ui';
import { LANGS } from './i18n';
import { useAccess, setAccess, say, repeatLast, playTour } from './access';
import { speakText } from './voiceengine';
import { openTour } from './tour';
import { CATS, valertsOf, setValerts, sampleOf } from './voicealert';
import { playClip } from './voiceclips';

/* Six looks, each with a personality. `dark` themes switch the dark styling set. */
export const THEMES = [
  { id: 'garden', name: 'Garden', dark: false, blurb: 'Fresh and friendly. The default.', sw: ['#FAF6EE', '#0B6B47', '#E4572E'] },
  { id: 'night', name: 'Night', dark: true, blurb: 'Calm and easy on the eyes after dark.', sw: ['#0C1511', '#34C183', '#FF8A63'] },
  { id: 'contrast', name: 'Contrast Night', dark: true, blurb: 'Maximum legibility: pure black, bright yellow, thick outlines.', sw: ['#000000', '#FFD60A', '#FFFFFF'] },
  { id: 'sunrise', name: 'Sunrise', dark: false, blurb: 'Warm and appetising, like a kitchen at lunchtime.', sw: ['#FFF7ED', '#B93A0A', '#F59E0B'] },
  { id: 'ocean', name: 'Ocean', dark: false, blurb: 'Clean, calm and trustworthy. Good for money screens.', sw: ['#F0F7F9', '#0E7490', '#F97316'] },
  { id: 'berry', name: 'Berry', dark: false, blurb: 'Playful and bold, with plenty of personality.', sw: ['#FBF5FF', '#6D28D9', '#DB2777'] },
];
export const SIZES = [{ id: 'normal', name: 'Standard' }, { id: 'large', name: 'Large' }, { id: 'xl', name: 'Extra large' }];
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
export const FONTS = [
  { id: 'default', name: 'FoodVerse Fun', head: "'Fredoka', 'Nunito', " + SANS, body: "'Nunito', " + SANS, blurb: 'Round, playful headings with a very easy-to-read body.', who: 'Everyone' },
  { id: 'classic', name: 'Classic FoodVerse', head: "'Plus Jakarta Sans', " + SANS, body: "'Plus Jakarta Sans', " + SANS, blurb: 'The earlier look. Friendly and sharp.', who: 'Anyone who liked it before' },
  { id: 'warm', name: 'Warm market', head: "'Fraunces', Georgia, serif", body: "'Nunito Sans', " + SANS, blurb: 'Soft headings, easy body text. Feels like a neighbourhood kitchen.', who: 'Families and home cooks' },
  { id: 'clear', name: 'Clear and easy', head: "'Lexend', " + SANS, body: "'Atkinson Hyperlegible', Verdana, " + SANS, blurb: 'Wide, steady letters that are hard to mix up.', who: 'Reading in bright light or a busy kitchen' },
  { id: 'fresh', name: 'Fresh and modern', head: "'Sora', " + SANS, body: "'DM Sans', " + SANS, blurb: 'Bold, clean headings with a light body.', who: 'Younger customers and couriers on the move' },
  { id: 'menu', name: 'Chef\u2019s menu', head: "'Playfair Display', Georgia, serif", body: "'Source Sans 3', " + SANS, blurb: 'Menu-card headings with a calm body.', who: 'Chefs, caterers and event guests' },
  { id: 'office', name: 'Office work', head: "'Manrope', " + SANS, body: "'Inter', " + SANS, blurb: 'Tight and neat, made for tables and numbers.', who: 'Admin, restaurant and partner teams' },
  { id: 'slant', name: 'Gentle slant', head: "'Nunito', " + SANS, body: "'Nunito', " + SANS, blurb: 'Soft italic letters that stay easy to read.', who: 'Anyone who likes a flowing, handwritten feel', italic: true },
  { id: 'bubble', name: 'Bubble pop', head: "'Baloo 2', 'Fredoka', " + SANS, body: "'Nunito', " + SANS, blurb: 'Big, bouncy, chunky headings. Pure fun.', who: 'Kids\u2019 menus and party orders' },
  { id: 'note', name: 'Handwritten note', head: "'Caveat', cursive", body: "'Nunito', " + SANS, blurb: 'Headings look pen-written, body stays clear.', who: 'Home cooks and personal touches' },
  { id: 'diner', name: 'Retro diner', head: "'Lilita One', 'Fredoka', " + SANS, body: "'Quicksand', " + SANS, blurb: 'Thick sign-painter headings, light rounded body.', who: 'Street food and snack stalls' },
  { id: 'market', name: 'Street market', head: "'Archivo Black', 'Arial Black', " + SANS, body: "'Barlow', " + SANS, blurb: 'Loud, bold headings like a market banner.', who: 'Busy lunch crowds' },
  { id: 'story', name: 'Storybook', head: "'Young Serif', Georgia, serif", body: "'Literata', Georgia, serif", blurb: 'Warm book-style serif for headings and text.', who: 'Menus with a story, long reading' },
  { id: 'system', name: 'Your device', head: SANS, body: SANS, blurb: 'The font your phone uses everywhere.', who: 'Fastest to load' },
  { id: 'mono', name: 'Typewriter', head: "ui-monospace, Menlo, Consolas, monospace", body: "ui-monospace, Menlo, Consolas, monospace", blurb: 'Even-width letters.', who: 'Codes and receipts' },
].map(f => ({ ...f, stack: f.body }));
const OLD_FONT = { readable: 'clear', rounded: 'warm', serif: 'menu' };
export const fontOf = s => { const id = s.ui.font || 'default'; return FONTS.find(f => f.id === (OLD_FONT[id] || id)) || FONTS[0]; };
export const useFont = () => { const f = (OLD_FONT[useStore().ui.font] || useStore().ui.font) || 'default'; React.useEffect(() => { try { document.documentElement.setAttribute('data-font', f); } catch (e) { /* no document */ } }, [f]); return f; };
export const themeOf = s => THEMES.find(t => t.id === (s.ui.theme || 'garden')) || THEMES[0];

/* Help for people who cannot see the screen. Everything here is saved on this device and works on every screen. */
function AccessPanel() {
  const a = useAccess();
  const Sw = ({ k, title, text, on }) => <button type="button" role="switch" aria-checked={!!a[k]} data-testid={'access-' + k} className="card row" style={{ padding: '12px 14px', gap: 12, textAlign: 'left', boxShadow: a[k] ? 'inset 0 0 0 2.5px var(--brand2)' : undefined }} onClick={() => { setAccess({ [k]: !a[k] }); say(`${title} is ${!a[k] ? 'on' : 'off'}.`); if (on) on(!a[k]); }}>
    <div className="grow"><b>{title}</b><div className="xs muted" style={{ marginTop: 2 }}>{text}</div></div><b aria-hidden="true">{a[k] ? 'On' : 'Off'}</b></button>;
  return (<div className="col" style={{ gap: 8, overflow: 'auto' }} data-testid="access-panel">
    <Sw k="sr" title="Screen-reader mode" text="Names each screen when it opens and moves the cursor to its title. Makes buttons and boxes larger and the focus outline thicker." />
    <Sw k="readback" title="Read my order back" text="Adds a button at checkout that reads your whole order, delivery address and total aloud before you pay." />
    <Sw k="speak" title="Speak updates aloud" text="Reads order updates and results out loud, even without a screen reader. Uses your phone's voice." />
    <Sw k="buzz" title="Vibrate on updates" text="A short buzz when your order moves on, and a double buzz when it arrives." />
    <div className="card col" style={{ padding: 12, gap: 8 }} role="group" aria-label="Speaking speed">
      <b>Speaking speed</b>
      <div className="row" style={{ gap: 8 }}>{[['Slow', .8], ['Normal', 1], ['Fast', 1.3]].map(([l, v]) => <button type="button" key={l} className="btn sec sm" aria-pressed={Number(a.rate || 1) === v} data-testid={'rate-' + l.toLowerCase()} onClick={() => { setAccess({ rate: v }); speakText('This is how fast I will speak.', v); }}>{l}</button>)}</div>
      <button type="button" className="btn sec sm" data-testid="hear-last" onClick={repeatLast}>Hear the last message again</button>
      <button type="button" className="btn sec sm" data-testid="hear-tour" onClick={playTour}>Hear a short tour</button>
    </div>
    <div className="card col" style={{ padding: 12, gap: 8 }} role="group" aria-label="How much I say">
      <b>How much I say</b>
      <div className="row" style={{ gap: 8 }}>{[['Brief', 'brief'], ['Normal', 'normal'], ['Detailed', 'detailed']].map(([l, v]) => <button type="button" key={v} className="btn sec sm" aria-pressed={(a.detail || 'normal') === v} data-testid={'detail-' + v} onClick={() => { setAccess({ detail: v }); say(v === 'brief' ? 'Brief. I will say only the main facts.' : v === 'detailed' ? 'Detailed. I will say everything, including descriptions and allergens.' : 'Normal.'); }}>{l}</button>)}</div>
    </div>
    <p className="muted xs">Voice search is on the Search screen. Say what you want, or say "my usual" to add your last order again. Order numbers and bank details are read one character at a time.</p>
  </div>);
}

function VoicePanel() {
  const s = useStore(), acc = useAccess(), v = valertsOf(s, acc, s.session && s.session.role), groups = [...new Set(CATS.map(c => c.group))];
  const hear = c => { playClip(v.voice, sampleOf(c, v), v.vol).then(ok => { if (!ok) speakText(c.label, acc.rate, v.voice); }); };
  const Seg = ({ items, val, onPick, label, id }) => <div className="row" style={{ gap: 8 }} role="group" aria-label={label}>{items.map(([l, k]) => <button type="button" key={k} className="btn sec sm" aria-pressed={val === k} data-testid={id + '-' + k} onClick={() => onPick(k)}>{l}</button>)}</div>;
  return (<div className="col" style={{ gap: 10, overflow: 'auto' }}>
    <div className="card row between" style={{ padding: 12, gap: 10 }}><div><b>Speak alerts out loud</b><div className="xs muted">New order, food ready, courier arrived and more. The tone and buzz still play when this is off.</div></div>
      <button type="button" role="switch" aria-checked={!!v.on} aria-label="Speak alerts out loud" className="btn sec sm" style={{ width: 'auto' }} data-testid="va-on" onClick={() => { setValerts({ on: !v.on }); if (!v.on) playClip(v.voice, 'va_on', v.vol); }}>{v.on ? 'On' : 'Off'}</button></div>
    <div className="card col" style={{ padding: 12, gap: 8 }}><b>Voice</b>
      <Seg id="va-voice" label="Voice" val={v.voice} items={[['Female', 'female'], ['Male', 'male']]} onPick={k => { setValerts({ voice: k }); playClip(k, k === 'male' ? 'va_male' : 'va_female', v.vol); }} />
      <div className="xs muted">Recorded studio voices built into the app. They sound the same on every phone and work without internet.</div></div>
    <div className="card col" style={{ padding: 12, gap: 8 }}><b>How much to say</b>
      <Seg id="va-detail" label="How much to say" val={v.detail} items={[['Short', 'brief'], ['Descriptive', 'detailed']]} onPick={k => setValerts({ detail: k })} />
      <div className="xs muted">{v.detail === 'detailed' ? 'Says the alert, then reads the details, like what was ordered and how much.' : 'Just the main fact, like "New order."'}</div></div>
    <div className="card col" style={{ padding: 12, gap: 8 }}><b>Volume</b>
      <input type="range" min="0.3" max="1" step="0.1" value={v.vol} aria-label="Voice volume" data-testid="va-vol" onChange={e => setValerts({ vol: Number(e.target.value) })} onPointerUp={() => playClip(v.voice, 'va_on', v.vol)} /></div>
    {groups.map(g => <div key={g} className="card col" style={{ padding: 12, gap: 6 }}><b>{g}</b>
      {CATS.filter(c => c.group === g).map(c => { const on = !v.off.includes(c.id); return <div key={c.id} className="row between" style={{ gap: 8 }}><span className="sm grow">{c.label}</span>
        <button type="button" className="btn ghost sm" style={{ width: 'auto' }} aria-label={'Hear ' + c.label} data-testid={'va-hear-' + c.id} onClick={() => hear(c)}>Hear</button>
        <button type="button" role="switch" aria-checked={on} aria-label={c.label} className="btn sec sm" style={{ width: 'auto' }} data-testid={'va-cat-' + c.id} onClick={() => setValerts({ off: on ? [...v.off, c.id] : v.off.filter(x => x !== c.id) })}>{on ? 'On' : 'Off'}</button></div>; })}</div>)}
  </div>);
}

/* Sounds, voice and access: its own sheet, so "Look and font" stays only about how the app looks */
export function VoiceSheet({ onClose }) {
  const [tab, setTab] = useState('voice');
  return (
    <Sheet close={onClose} tall label="Voice and accessibility">
      <h2 className="d" style={{ marginBottom: 4 }}>Voice and accessibility</h2>
      <p className="muted sm" style={{ marginBottom: 10 }}>How alerts sound, and help for using the app without looking.</p>
      <div className="row" style={{ gap: 6, marginBottom: 10 }} role="tablist" aria-label="Voice and accessibility">
        {[['voice', 'Voice alerts'], ['access', 'Screen reader']].map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} data-testid={'look-tab-' + k} className={'btn sm ' + (tab === k ? '' : 'sec')} style={{ flex: 1 }} onClick={() => setTab(k)}>{n}</button>)}
      </div>
      {tab === 'voice' ? <VoicePanel /> : <AccessPanel />}
    </Sheet>
  );
}

export function ThemeSheet({ onClose, tab: t0 = 'theme' }) {
  const s = useStore(), cur = themeOf(s), [tab, setTab] = useState(t0), fcur = fontOf(s);
  const Row = ({ on, onClick, id, children }) => <button type="button" role="radio" aria-checked={on} data-testid={id} onClick={onClick} className="card row" style={{ padding: '10px 12px', gap: 12, textAlign: 'left', boxShadow: on ? 'inset 0 0 0 2.5px var(--brand2)' : 'inset 0 0 0 1px var(--line)' }}>{children}{on && <Ic n="check" s={20} w={2.6} c="var(--brand2)" />}</button>;
  return (
    <Sheet close={onClose} tall label="Look and font">
      <h2 className="d" style={{ marginBottom: 4 }}>Look and font</h2>
      <p className="muted sm" style={{ marginBottom: 10 }}>Applies to every screen in this app. Saved on this device.</p>
      <div className="row" style={{ gap: 6, marginBottom: 10 }} role="tablist" aria-label="What to change">
        {[['theme', 'Theme'], ['font', 'Font'], ['size', 'Text size']].map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} data-testid={'look-tab-' + k} className={'btn sm ' + (tab === k ? '' : 'sec')} style={{ flex: 1 }} onClick={() => setTab(k)}>{n}</button>)}
      </div>
      {<div className="col" style={{ gap: 8, overflow: 'auto' }} role="radiogroup" aria-label={tab === 'theme' ? 'Theme' : tab === 'font' ? 'Font' : 'Text size'}>
        {tab === 'theme' && THEMES.map(t => (
          <Row key={t.id} id={'theme-' + t.id} on={cur.id === t.id} onClick={() => A.ui({ theme: t.id })}>
            <div style={{ display: 'flex', borderRadius: 12, overflow: 'hidden', flex: 'none', width: 78, height: 52, boxShadow: '0 0 0 1px rgba(128,128,128,.35)' }}>{t.sw.map((c, i) => <i key={i} style={{ flex: i === 0 ? 2 : 1, background: c }} />)}</div>
            <div className="grow"><b>{t.name}</b>{t.dark && <span className="xs muted"> · dark</span>}<div className="xs muted" style={{ marginTop: 2 }}>{t.blurb}</div></div>
          </Row>))}
        {tab === 'font' && FONTS.map(f => (
          <Row key={f.id} id={'font-' + f.id} on={fcur.id === f.id} onClick={() => A.ui({ font: f.id })}>
            <div className="grow" style={{ minWidth: 0, fontStyle: f.italic ? 'italic' : 'normal' }}><b style={{ fontFamily: f.head, fontSize: 17 }}>{f.name}</b><div className="xs" style={{ fontFamily: f.body, marginTop: 2 }}>{f.blurb}</div><div className="xs muted" style={{ fontFamily: f.body, marginTop: 2 }}>Best for: {f.who}</div><div style={{ fontFamily: f.body, marginTop: 4, fontSize: 13 }}><span style={{ fontFamily: f.head, fontWeight: 700 }}>Jollof rice</span> · Pay ₦4,500 · 25 min</div></div>
          </Row>))}
        {tab === 'size' && <>{SIZES.map(z => <Row key={z.id} id={'size-' + z.id} on={(s.ui.text || 'normal') === z.id} onClick={() => A.ui({ text: z.id })}><div className="grow"><b>{z.name}</b></div></Row>)}<p className="muted xs">Good for reading in a busy kitchen. Everything reflows to fit.</p></>}
      </div>}
    </Sheet>
  );
}

/* the settings row every role uses; the choice is saved on this device */
export const langOf = s => LANGS.find(l => l.id === (s.ui.lang || 'en')) || LANGS[0];
export function LanguageSheet({ onClose }) {
  const s = useStore(), cur = langOf(s);
  return (
    <Sheet close={onClose} label="Choose a language">
      <h2 className="d" style={{ marginBottom: 4 }}>Language</h2>
      <p className="muted sm" style={{ marginBottom: 12 }}>Changes the main labels and buttons. Saved on this device. Anything not translated yet stays in English.</p>
      <div className="col" style={{ gap: 10 }} role="radiogroup" aria-label="Language">
        {LANGS.map(l => (
          <button key={l.id} type="button" role="radio" aria-checked={cur.id === l.id} onClick={() => A.ui({ lang: l.id })} className="card row" style={{ padding: 12, gap: 12, textAlign: 'left', boxShadow: cur.id === l.id ? 'inset 0 0 0 2.5px var(--brand2)' : undefined }}>
            <div className="grow"><b>{l.native}</b>{l.native !== l.name && <span className="xs muted"> · {l.name}</span>}{l.draft && <div className="xs muted" style={{ marginTop: 2 }}>First draft. Please have a native speaker check it.</div>}</div>
            {cur.id === l.id && <Ic n="check" s={20} w={2.6} c="var(--brand2)" />}
          </button>))}
      </div>
    </Sheet>
  );
}
export function AppearanceRow() {
  const s = useStore(), [open, setOpen] = useState(false), [lg, setLg] = useState(false), [va, setVa] = useState(false);
  return (<><ListRow icon="spark" title="Appearance" sub={`Theme: ${themeOf(s).name}${s.ui.font && s.ui.font !== 'default' ? ' · ' + fontOf(s).name + ' font' : ''}${s.ui.text && s.ui.text !== 'normal' ? ' · ' + (SIZES.find(z => z.id === s.ui.text) || SIZES[0]).name + ' text' : ''}`} onClick={() => setOpen(true)} />{open && <ThemeSheet onClose={() => setOpen(false)} />}<ListRow icon="globe" title="Language" sub={langOf(s).native} onClick={() => setLg(true)} />{lg && <LanguageSheet onClose={() => setLg(false)} />}<ListRow icon="bell" title="Voice and accessibility" sub="Alert voice, sounds, screen reader" onClick={() => setVa(true)} />{va && <VoiceSheet onClose={() => setVa(false)} />}<ListRow icon="help" title="Quick tour" sub="A short guide to how this works" onClick={() => openTour()} /></>);
}
