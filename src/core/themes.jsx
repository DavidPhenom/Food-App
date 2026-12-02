import React, { useState } from 'react';
import { A, useStore } from '../store';
import { Sheet, Ic, ListRow } from './ui';
import { LANGS } from './i18n';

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
      <div className="col" style={{ gap: 8, overflow: 'auto' }} role="radiogroup" aria-label={tab === 'theme' ? 'Theme' : tab === 'font' ? 'Font' : 'Text size'}>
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
      </div>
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
  const s = useStore(), [open, setOpen] = useState(false), [lg, setLg] = useState(false);
  return (<><ListRow icon="spark" title="Appearance" sub={`Theme: ${themeOf(s).name}${s.ui.font && s.ui.font !== 'default' ? ' · ' + fontOf(s).name + ' font' : ''}${s.ui.text && s.ui.text !== 'normal' ? ' · ' + (SIZES.find(z => z.id === s.ui.text) || SIZES[0]).name + ' text' : ''}`} onClick={() => setOpen(true)} />{open && <ThemeSheet onClose={() => setOpen(false)} />}<ListRow icon="globe" title="Language" sub={langOf(s).native} onClick={() => setLg(true)} />{lg && <LanguageSheet onClose={() => setLg(false)} />}</>);
}

/* One card for the whole look. Tap Theme or Font to see the full list and choose. */
export function ThemeStrip() {
  const s = useStore(), cur = themeOf(s), f = fontOf(s), [open, setOpen] = useState(null);
  const Field = ({ id, label, children }) => <button type="button" aria-haspopup="dialog" data-testid={id} onClick={() => setOpen(id === 'look-font' ? 'font' : 'theme')} className="card row" style={{ flex: 1, minWidth: 0, padding: '10px 12px', gap: 10, textAlign: 'left', boxShadow: 'inset 0 0 0 1px var(--line)' }}><div className="grow" style={{ minWidth: 0 }}><div className="xs muted">{label}</div>{children}</div><Ic n="right" s={16} c="var(--ink3)" /></button>;
  return (
    <div className="card col" style={{ padding: 14, gap: 10 }} data-testid="theme-strip">
      <b>Your look</b>
      <div className="row" style={{ gap: 8 }}>
        <Field id="look-theme" label="Theme"><div className="row" style={{ gap: 8, alignItems: 'center' }}><span style={{ display: 'flex', width: 26, height: 26, borderRadius: 9, overflow: 'hidden', flex: 'none', boxShadow: '0 0 0 1px rgba(128,128,128,.4)' }}>{cur.sw.map((c, i) => <i key={i} style={{ flex: i === 0 ? 2 : 1, background: c }} />)}</span><b style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cur.name.replace('Contrast Night', 'Contrast')}</b></div></Field>
        <Field id="look-font" label="Font"><b style={{ fontFamily: f.head, fontStyle: f.italic ? 'italic' : 'normal', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.name}</b></Field>
      </div>
      {open && <ThemeSheet tab={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
