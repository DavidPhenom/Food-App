import { fileToDataUrl } from '../core/img';
import { FileButton, readDoc } from '../core/filepick';
import React, { useState, useEffect, useRef, useContext, createContext } from 'react';
import { Page, Ic, Art, Field, TextInput, PasswordInput, Chip, Pill, Banner, SuccessMark, toast, useNav, Divider, copyText, AllergenChips } from '../core/ui';
import { A, useStore, getState } from '../store';
import { GOALS, ALLERGENS } from '../data/seed';
import { emailOk } from '../core/format';
import { isProduction, takeEmailToken } from '../core/config';

const StoryCtx = createContext(null);
const useStory = () => useContext(StoryCtx);
const Dots = ({ n, i }) => <div className="row" style={{ gap: 6 }} aria-label={`Step ${i + 1} of ${n}`}>{Array.from({ length: n }, (_, k) => <i key={k} style={{ width: k === i ? 22 : 6, height: 6, borderRadius: 3, background: k === i ? 'var(--brand2)' : 'var(--line)', transition: '.3s' }} />)}</div>;

function Splash() {
  const nav = useNav();
  useEffect(() => { const tk = takeEmailToken(); if (tk) A.acct.setToken(tk); const t = setTimeout(() => nav.replace(tk || getState().ui.emailToken ? 'reset' : 'onb1'), tk ? 300 : 2000); return () => clearTimeout(t); }, []);
  return (
    <div className="page"><div className="screen no-nav" style={{ display: 'grid', placeItems: 'center', background: 'radial-gradient(120% 70% at 50% 40%, var(--info-bg), var(--bg))' }}>
      <div className="col" style={{ alignItems: 'center', gap: 20 }}>
        <div className="pop" style={{ width: 96, height: 96, borderRadius: 30, background: '#0E4A36', display: 'grid', placeItems: 'center', boxShadow: '0 20px 40px rgba(14,74,54,.35)' }}><Ic n="utensils" s={46} c="#C8F26B" w={1.7} /></div>
        <div className="d" style={{ fontSize: 36, fontWeight: 800, color: 'var(--brand)' }}>FoodVerse</div>
        <div className="muted sm">Food that fits you.</div>
      </div>
      <div style={{ position: 'absolute', bottom: 72 }}><div className="load"><i /></div></div>
    </div></div>
  );
}

/* First open: name, logo and tagline for a few seconds, then the logo glides up to its place in the welcome header while the page appears. Once per launch. */
let splashShown = false;
const LOGO_BOX = { background: '#0E4A36', display: 'grid', placeItems: 'center' };
function SplashOverlay({ onDone }) {
  const logo = useRef(null), done = useRef(false), [out, setOut] = useState(false);
  const finish = () => { if (done.current) return; done.current = true; onDone(); };
  useEffect(() => {
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t1 = setTimeout(() => {
      const tgt = document.querySelector('[data-logo-target]'), L = logo.current;
      if (tgt && L && !reduce) {
        const a = L.getBoundingClientRect(), b = tgt.getBoundingClientRect(), k = a.width / (L.offsetWidth || a.width) || 1, sc = b.width / a.width;
        L.style.transformOrigin = '0 0'; L.style.transition = 'transform .95s cubic-bezier(.65,0,.2,1)';
        L.style.transform = `translate(${(b.left - a.left) / k}px, ${(b.top - a.top) / k}px) scale(${sc})`;
      }
      setOut(true);
    }, 2300);
    const t2 = setTimeout(finish, reduce ? 2900 : 3350);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  return (
    <div role="status" aria-label="FoodVerse. Your Smart Personal Food Intelligence Platform" data-splash onClick={finish}
      style={{ position: 'absolute', inset: 0, zIndex: 60, display: 'grid', placeItems: 'center', pointerEvents: out ? 'none' : 'auto' }}>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'radial-gradient(120% 70% at 50% 40%, var(--info-bg), var(--bg))', opacity: out ? 0 : 1, transition: 'opacity .8s ease .15s' }} />
      <div className="col" style={{ alignItems: 'center', gap: 18, padding: '0 28px', textAlign: 'center', position: 'relative', zIndex: 2 }}>
        <div ref={logo} className="pop" style={{ ...LOGO_BOX, width: 96, height: 96, borderRadius: 30, boxShadow: '0 20px 40px rgba(14,74,54,.35)', position: 'relative', zIndex: 2 }}><Ic n="utensils" s={46} c="#C8F26B" w={1.7} /></div>
        <div style={{ position: 'relative', zIndex: 2, opacity: out ? 0 : 1, transform: out ? 'translateY(-12px)' : 'none', transition: 'all .5s ease' }}>
          <div className="d" style={{ fontSize: 36, fontWeight: 800, color: 'var(--brand)' }}>FoodVerse</div>
          <div className="muted" style={{ marginTop: 8, fontSize: 15, maxWidth: 260 }}>Your Smart Personal Food Intelligence Platform</div>
        </div>
      </div>
      <div style={{ position: 'absolute', bottom: 72, opacity: out ? 0 : 1, transition: 'opacity .3s' }}><div className="load"><i /></div></div>
    </div>
  );
}

function Onb1() {
  const nav = useNav(), story = useStory();
  const [splash, setSplash] = useState(() => !splashShown && typeof window !== 'undefined' && (window.__FV_TEST__ !== 1 || window.__FV_SPLASH__ === 1) && !getState().session.guest);
  const end = () => { splashShown = true; setSplash(false); };
  useEffect(() => { if (splash) splashShown = true; }, []);
  return (<>
    <Onb1Page nav={nav} story={story} hideLogo={splash} />
    {splash && <SplashOverlay onDone={end} />}
  </>);
}

function Onb1Page({ nav, story, hideLogo }) {
  return (
    <Page footer={<><button type="button" className="btn" onClick={() => story.to(1)}>Get started</button><div className="xs faint" style={{ textAlign: 'center', marginTop: 10 }}>Already have an account? <button type="button" className="link xs" onClick={() => nav.go('login')}>Log in</button> · <button type="button" className="link xs" onClick={() => A.guest()}>Just browsing</button></div></>}>
      <div className="pad row between"><span data-logo-target aria-hidden="true" style={{ ...LOGO_BOX, width: 36, height: 36, borderRadius: 11, visibility: hideLogo ? 'hidden' : 'visible' }}><Ic n="utensils" s={18} c="#C8F26B" w={1.7} /></span><span /><button type="button" className="link" onClick={() => story.to(1)}>Skip intro</button></div>
      <div className="col" style={{ alignItems: 'center', gap: 28, padding: '34px 24px 0' }}>
        <div style={{ position: 'relative', width: 250, height: 250 }}>
          <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'radial-gradient(circle,var(--info-bg),transparent 70%)' }} />
          <svg viewBox="0 0 250 250" width="250" height="250" aria-hidden="true">
            <circle cx="112" cy="112" r="68" fill="var(--surface)" stroke="var(--brand)" strokeWidth="7" />
            <g stroke="var(--brand2)" strokeWidth="1.5" opacity=".7">{[[80, 95, 110, 80], [110, 80, 145, 100], [80, 95, 95, 135], [95, 135, 135, 130], [145, 100, 135, 130], [110, 80, 110, 115], [110, 115, 95, 135], [110, 115, 145, 100]].map((l, i) => <line key={i} x1={l[0]} y1={l[1]} x2={l[2]} y2={l[3]} />)}</g>
            {[[80, 95], [110, 80], [145, 100], [95, 135], [135, 130], [110, 115]].map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="5" fill="var(--brand)" />)}
            <line x1="162" y1="162" x2="214" y2="214" stroke="var(--brand)" strokeWidth="13" strokeLinecap="round" />
            <path d="M171 56l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#C8F26B" stroke="var(--brand)" strokeWidth="1.5" />
          </svg>
          <div style={{ position: 'absolute', left: -6, top: 48 }}><Art k="salad" h={56} r={28} style={{ width: 56 }} /></div>
          <div style={{ position: 'absolute', right: 0, top: 150 }}><Art k="jollof" h={64} r={32} style={{ width: 64 }} /></div>
        </div>
        <div style={{ textAlign: 'center' }}><h1 className="d" style={{ marginBottom: 10 }}>Food that fits you, found in seconds</h1>
          <p className="muted" style={{ maxWidth: 300, margin: '0 auto' }}>Say what you feel like eating, the way you would to a friend. We match it to your goals and flag allergens before you order, never after.</p></div>
      </div>
    </Page>
  );
}

function Onb2() {
  const s = useStore(), story = useStory();
  const pre = s.ui.onbPrefs || { goals: [], allergens: [] };
  const [g, setG] = useState(pre.goals.filter(x => x !== 'No preference')), [a, setA] = useState(pre.allergens), [t, setT] = useState({ spice: pre.spice || '', home: pre.home || '', budget: pre.budget || '', addr: pre.addr || '' });
  const pickT = (k, v) => setT({ ...t, [k]: t[k] === v ? '' : v });
  const tg = (arr, set, v) => set(arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);
  const next = () => { A.ui({ onbPrefs: { goals: g.length ? g : ['No preference'], allergens: a, ...t } }); story.to(3); };
  const nothing = !g.length && !a.length && !t.spice && !t.home && !t.budget && !t.addr.trim();
  return (
    <Page footer={<><button type="button" className="btn" onClick={next}>{nothing ? 'Continue without choosing' : 'Continue'}</button><div className="xs faint" style={{ textAlign: 'center', marginTop: 8 }}>You can change any of this later in Profile.</div></>}>
      <div className="pad row between" style={{ marginBottom: 16 }}><button type="button" className="iconbtn" onClick={story.back} aria-label="Back"><Ic n="back" /></button><span /><button type="button" className="link" onClick={() => { A.ui({ onbPrefs: null }); story.to(3); }}>Skip</button></div>
      <div className="pad">
        <h1 className="d" style={{ fontSize: 28 }}>Make your matches personal</h1>
        <p className="muted sm" style={{ margin: '6px 0 18px' }}>A few quick questions, about a minute in all. Every one is optional.</p>
        <h2 className="d" style={{ fontSize: 17, margin: '0 0 4px' }}>What are you eating for?</h2>
        <p className="muted xs" style={{ marginBottom: 10 }}>Choose as many as you like. We rank dishes by how well they fit.</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {GOALS.map(([t, sub, i]) => { const on = g.includes(t); return (
            <button type="button" key={t} onClick={() => tg(g, setG, t)} aria-pressed={on} className="card" style={{ padding: 14, textAlign: 'left', boxShadow: on ? 'inset 0 0 0 2px var(--brand2),var(--e2)' : 'var(--e1)', background: on ? 'var(--info-bg)' : 'var(--surface)', transition: '.2s', position: 'relative' }}>
              <div className="ico-tile" style={{ marginBottom: 10, background: on ? 'var(--btn)' : 'var(--info-bg)', color: on ? 'var(--btn-ink)' : 'var(--brand2)' }}><Ic n={i} s={20} /></div>
              <div style={{ fontWeight: 700 }}>{t}</div><div className="xs muted" style={{ marginTop: 2 }}>{sub}</div>
              {on && <div className="pop" style={{ position: 'absolute', top: 12, right: 12, width: 22, height: 22, borderRadius: 11, background: 'var(--btn)', color: 'var(--btn-ink)', display: 'grid', placeItems: 'center' }}><Ic n="check" s={13} w={3} /></div>}
            </button>); })}
        </div>
        <h2 className="d" style={{ fontSize: 17, margin: '24px 0 4px' }}>Any allergies or sensitivities?</h2>
        <p className="muted xs" style={{ marginBottom: 10 }}>We check every dish against these and warn you before you order. Choose none if you have none.</p>
        <AllergenChips list={ALLERGENS} value={a} onToggle={x => tg(a, setA, x)} onAdd={x => setA([...a, x])} />
        <h2 className="d" style={{ fontSize: 17, margin: '24px 0 10px' }}>Your usual order</h2>
        <div className="col" style={{ gap: 14 }}>
          <div><div className="sm" style={{ fontWeight: 700, marginBottom: 6 }}>Spice level</div><PrefChips items={['Mild', 'Medium', 'Hot']} on={x => t.spice === x} pick={x => pickT('spice', x)} /></div>
          <div><div className="sm" style={{ fontWeight: 700, marginBottom: 6 }}>Who do you usually order for?</div><PrefChips items={['Just me', '2 adults', 'Family with kids', 'Large household']} on={x => t.home === x} pick={x => pickT('home', x)} /></div>
          <div><div className="sm" style={{ fontWeight: 700, marginBottom: 6 }}>Budget per meal</div><PrefChips items={['Under ₦3,000', '₦3,000–6,000', '₦6,000–10,000', '₦10,000+']} on={x => t.budget === x} pick={x => pickT('budget', x)} /></div>
          <Field label="Usual delivery address"><TextInput placeholder="e.g. 12 Allen Avenue, Ikeja" value={t.addr} onChange={e => setT({ ...t, addr: e.target.value })} /></Field>
        </div>
      </div>
    </Page>
  );
}

const BIZ = [
  ['restaurant', 'Run a restaurant', 'Take orders, manage your menu and reach diners who search by health goal.', 'store', 'Reviewed within 1 to 2 business days'],
  ['courier', 'Deliver orders', 'Choose your hours and zone, and earn on every delivery.', 'bike', 'Paid every Monday to your bank'],
  ['chef', 'Cook as a chef', 'Take private cooking jobs under clear contracts for customers who need it done safely.', 'chef', 'Payment held safely until the job is done'],
  ['caterer', 'Cater events', 'Quote and deliver bulk orders, parties and corporate events.', 'users', 'Deposits secured before you cook'],
  ['helper', 'Work as a helper', 'Cook, serve, drive or wash up on events. Switch on when you are free and caterers invite you.', 'users', 'You choose which slots to take'],
];
/* Two questions only: what do you want to do? Order food, or run a business. A business then picks its module. */
function Role() {
  const nav = useNav(), story = useStory(), [biz, setBiz] = useState(false);
  const card = ([id, t, d, i, b], go) => (
    <button type="button" key={id} className="card raise" data-testid={'role-' + id} onClick={go} style={{ display: 'flex', gap: 14, padding: 16, textAlign: 'left', alignItems: 'center' }}>
      <div style={{ width: 58, height: 58, borderRadius: 18, background: 'var(--btn)', color: 'var(--btn-ink)', display: 'grid', placeItems: 'center', flex: 'none' }}><Ic n={i} s={28} w={1.7} /></div>
      <div className="grow"><div className="d" style={{ fontSize: 17, fontWeight: 700 }}>{t}</div><div className="muted sm" style={{ margin: '2px 0 5px', lineHeight: 1.35 }}>{d}</div>{b && <div className="row xs" style={{ color: 'var(--brand2)', fontWeight: 600, gap: 5 }}><Ic n="check" s={13} w={2.6} />{b}</div>}</div>
      <Ic n="right" s={18} c="var(--ink3)" /></button>);
  const pickBiz = id => { if (id === 'helper') nav.go('login', { join: true }); else { resume = 1; nav.go('partner', { role: id }); } };
  return (
    <Page title={biz ? 'What kind of business?' : 'How will you use FoodVerse?'} back={biz ? () => setBiz(false) : story.back} sub={biz ? 'Pick the one that fits. You can add another later.' : 'Choose what fits you best. You can add another role later.'}>
      <div className="pad col" style={{ gap: 12 }}>
        {!biz && <>
          {card(['customer', 'Order food', 'Find meals that match your goals and allergies, or hire a chef who follows your rules.', 'bag', 'Every dish safety-checked for you'], () => story.to(2))}
          {card(['business', 'Run a business', 'Restaurant, courier, chef, caterer or event helper. Pick your module next.', 'store', 'Partner applications are checked by our team before you go live'], () => setBiz(true))}
        </>}
        {biz && <>{BIZ.map(r => card(r, () => pickBiz(r[0])))}
          <div className="xs faint" style={{ textAlign: 'center' }}>Applications take about 10 minutes and are checked by our team before you go live. Helpers only need an account.</div></>}
        <div className="muted sm" style={{ textAlign: 'center', marginTop: 4 }}>Already registered? <button type="button" className="link sm" onClick={() => nav.go('login')}>Log in</button></div>
        {!biz && <><button type="button" className="btn ghost" onClick={() => A.guest()}>Just browsing</button>
        <div className="xs faint" style={{ textAlign: 'center' }}>Look around without an account. You only sign up when you order.</div></>}
      </div>
    </Page>
  );
}

const pwRules = pw => [['8+ characters', pw.length >= 8], ['A number', /\d/.test(pw)], ['An uppercase letter', /[A-Z]/.test(pw)]];
const phoneOk = p => (p || '').replace(/\D/g, '').length >= 10;
const DEMO_CODE = '123456';
const PrefChips = ({ items, on, pick }) => <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{items.map(x => <button type="button" key={x} className="chip" aria-pressed={on(x)} onClick={() => pick(x)} style={{ height: 36 }}>{x}</button>)}</div>;
const OtpBox = ({ value, onChange, error }) => <TextInput inputMode="numeric" maxLength={6} placeholder="······" value={value} onChange={e => onChange(e.target.value.replace(/\D/g, ''))} error={error} style={{ textAlign: 'center' }} />;

/* customer sign-up: account -> verify -> about you -> in */
function Signup() {
  const nav = useNav(), story = useStory();
  const [step, setStep] = useState(0), [f, setF] = useState({ name: '', email: '', phone: '', pw: '', pw2: '', tos: false }), [er, setEr] = useState({}), [code, setCode] = useState(''), [busy, setBusy] = useState(false);
  const pf = useStore().ui.onbPrefs || {};
  const rules = pwRules(f.pw), score = rules.filter(r => r[1]).length;
  const up = k => e => { setF({ ...f, [k]: e.target.value }); setEr({ ...er, [k]: '' }); };
  const next1 = e => {
    e.preventDefault(); const x = {};
    if (f.name.trim().split(/\s+/).length < 2) x.name = 'Enter your first and last name.';
    if (!emailOk(f.email)) x.email = 'Enter a valid email address, like name@example.com.';
    if (!phoneOk(f.phone)) x.phone = 'Enter your phone number so couriers can reach you.';
    if (score < 3) x.pw = 'Your password needs to meet all three rules below.';
    if (f.pw !== f.pw2) x.pw2 = 'The two passwords do not match.';
    if (!f.tos) x.tos = 'Tick the box to accept the terms and continue.';
    setEr(x); if (!Object.keys(x).length) { if (isProduction()) finish(); else setStep(1); }
  };
  const verify = e => { e.preventDefault(); if (code !== DEMO_CODE) return setEr({ code: 'That code does not match. Check it and try again (demo code: 123456).' }); setEr({}); finish(); };
  const finish = async () => {
    setBusy(true);
    const prefs = { ...(pf.spice ? { spice: pf.spice } : {}), ...(pf.home ? { household: pf.home } : {}), ...(pf.budget ? { budget: pf.budget } : {}) };
    const extra = { ...(Object.keys(prefs).length ? { prefs } : {}), ...((pf.addr || '').trim() ? { address: pf.addr.trim() } : {}) };
    const payload = { name: f.name, email: f.email, password: f.pw, phone: f.phone, extra }; let r = await A.acct.signUp(payload); if (r.off) r = A.signup(payload);
    if (r.error) { setBusy(false); setStep(0); setEr({ email: r.error, ...(/password/i.test(r.error) ? { pw: r.error } : {}) }); } else toast(`Welcome to FoodVerse, ${f.name.trim().split(/\s+/)[0]}.`);
  };
  const social = who => { setF({ ...f, name: f.name || 'Amara Okafor', email: f.email || `amara.okafor@${who === 'Google' ? 'gmail.com' : 'privaterelay.example'}` }); toast(`Demo only: ${who} sign-in needs real OAuth keys. We filled sample details instead.`); };
  const back = () => (step ? setStep(step - 1) : story.back());
  const titles = ['Create your account', 'Confirm your number'];
  return (
    <Page title={titles[step]} back={back} sub={['Save your picks and order in a few taps.', `Enter the 6-digit code we sent to ${f.phone}.`, ''][step]}>
      <div className="pad xs muted" style={{ marginBottom: 6 }}>Step {step + 1} of 2</div>
      {step === 0 && <form className="pad" onSubmit={next1} noValidate>
        <Field label="Full name" htmlFor="n" error={er.name}><TextInput id="n" placeholder="e.g. Amara Okafor" autoComplete="name" value={f.name} onChange={up('name')} error={er.name} /></Field>
        <Field label="Email" htmlFor="e" error={er.email}><TextInput id="e" type="email" placeholder="name@example.com" autoComplete="email" value={f.email} onChange={up('email')} error={er.email} /></Field>
        <Field label="Phone number" htmlFor="ph" error={er.phone}><TextInput id="ph" type="tel" placeholder="+234 800 000 0000" autoComplete="tel" value={f.phone} onChange={up('phone')} error={er.phone} /></Field>
        <Field label="Password" htmlFor="p" error={er.pw}><PasswordInput id="p" placeholder="Create a password" autoComplete="new-password" value={f.pw} onChange={up('pw')} error={er.pw} /></Field>
        <div className="row" style={{ gap: 4, margin: '-4px 0 8px' }}>{[0, 1, 2].map(i => <i key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i < score ? ['var(--danger)', 'var(--gold)', 'var(--ok)'][score - 1] : 'var(--line)', transition: '.3s' }} />)}</div>
        <div className="row xs" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>{rules.map(([t, ok]) => <span key={t} className="row" style={{ gap: 4, color: ok ? 'var(--ok)' : 'var(--ink3)', fontWeight: 600 }}><Ic n="check" s={13} w={3} />{t}</span>)}</div>
        <Field label="Confirm password" htmlFor="p2" error={er.pw2}><PasswordInput id="p2" placeholder="Type it again" autoComplete="new-password" value={f.pw2} onChange={up('pw2')} error={er.pw2} /></Field>
        <label className="row sm" style={{ gap: 10, alignItems: 'flex-start', margin: '4px 0 6px' }}><input type="checkbox" checked={f.tos} onChange={e => { setF({ ...f, tos: e.target.checked }); setEr({ ...er, tos: '' }); }} style={{ marginTop: 3 }} /><span>I agree to the Terms and Privacy Policy. My allergy details are used only to keep me safe.</span></label>
        {er.tos && <div className="xs" role="alert" style={{ color: 'var(--danger)', fontWeight: 600, marginBottom: 6 }}>{er.tos}</div>}
        <button type="submit" className="btn" style={{ marginTop: 8 }}>Continue</button>
        {!isProduction() && <div className="xs muted" style={{ textAlign: "center", margin: "14px 0 8px" }}>or continue with</div>}
        {!isProduction() && <div className="row" style={{ gap: 10 }}><button type="button" className="btn ghost" style={{ flex: 1 }} onClick={() => social('Google')}>Google</button><button type="button" className="btn ghost" style={{ flex: 1 }} onClick={() => social('Apple')}>Apple</button></div>}
        <div className="muted sm" style={{ textAlign: 'center', padding: '18px 0 30px' }}>Already have an account? <button type="button" className="link sm" onClick={() => nav.go('login')}>Log in</button></div>
      </form>}
      {step === 1 && <form className="pad" onSubmit={verify} noValidate>
        <Field label="6-digit code" error={er.code}><OtpBox value={code} onChange={setCode} error={er.code} /></Field>
        <button type="submit" className="btn" disabled={busy}>{busy ? 'Creating your account…' : 'Confirm and see my matches'}</button>
        <div className="sm muted" style={{ textAlign: 'center', marginTop: 14 }}>Didn't receive a code? <button type="button" className="link sm" onClick={() => toast('New code sent (demo)')}>Resend code</button> · <button type="button" className="link sm" onClick={() => setStep(0)}>Change number</button></div>
        <Banner kind="info" icon="shield" style={{ marginTop: 16 }}>Demo build: no SMS is sent. Enter <b>{DEMO_CODE}</b>. A real SMS provider is connected at launch.</Banner>
      </form>}
    </Page>
  );
}

/* partner application: 6-step verified onboarding for restaurant, courier and chef */
const BANKS = ['Access Bank', 'GTBank', 'First Bank', 'UBA', 'Zenith Bank', 'Kuda', 'Opay', 'Moniepoint'];
const AREAS = ['Ikeja', 'Yaba', 'Surulere', 'Lekki', 'Victoria Island', 'Ikoyi', 'Ajah', 'Maryland'];
const DOCSET = {
  restaurant: [['cac', 'CAC registration certificate'], ['food', 'Food safety certificate'], ['menu', 'Menu or price list']],
  courier: [['id', 'National ID (NIN slip)'], ['dl', "Driver's licence (not needed for bicycles)"], ['veh', 'Vehicle papers']],
  chef: [['id', 'National ID (NIN slip)'], ['food', 'Food handler certificate'], ['kit', 'Kitchen photos']],
  caterer: [['cac', 'CAC registration certificate'], ['food', 'Food safety certificate'], ['kit', 'Kitchen photos or inspection report']],
};
const STEP_NAMES = ['Your account', 'Verify contact', 'Your details', 'Documents', 'Identity and payout', 'Review and submit'];
const LIVE = ['Centre your face in the frame', 'Slowly turn your head left', 'Slowly turn your head right', 'Blink twice'];
function Partner() {
  const nav = useNav(), role = nav.params.role || 'restaurant';
  const [r, setR] = useState(role), [step, setStep] = useState(0), [er, setEr] = useState('');
  const [f, setF] = useState({ name: '', business: '', email: '', phone: '', pw: '', pw2: '', ec: '', pc: '', cuisine: '', cac: '', area: AREAS[0], addr: '', dob: '', zone: AREAS[0], vt: 'Motorbike', plate: '', nin: '', bvn: '', bank: BANKS[0], acct: '', gn: '', gp: '', c1: false, c2: false, c3: false });
  const [pproof, setPproof] = useState(''), [smsErr, setSmsErr] = useState(''), [sent, setSent] = useState(false), [selfie, setSelfie] = useState(null), [chal, setChal] = useState(null), [bres, setBres] = useState(null), [sref0, setSref0] = useState(null), [ver, setVer] = useState({ e: false, p: false }), [docs, setDocs] = useState({}), [docErr, setDocErr] = useState({}), [acc, setAcc] = useState(0), [live, setLive] = useState(-1), [done, setDone] = useState(false);
  const set = k => e => { setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }); setEr(''); };
  const courier = r === 'courier', set_docs = DOCSET[r];
  const check = () => {
    if (step === 0) { if (f.name.trim().split(/\s+/).length < 2) return 'Enter your first and last name.'; if (!emailOk(f.email)) return 'Enter a valid email address.'; if (!phoneOk(f.phone)) return 'Enter a valid phone number, at least 10 digits.'; }
    if (step === 1 && !(ver.e && ver.p)) return 'Enter and verify both codes to continue: one for your email, one for your phone.';
    if (step === 2) { if (courier) { const age = (Date.now() - new Date(f.dob)) / 31557600000; if (!f.dob || !(age >= 18 && age <= 70)) return 'Couriers must be 18 to 70 years old.'; if (!f.addr.trim()) return 'Enter your home address.'; if (f.vt !== 'Bicycle' && !/^[A-Z]{3}[- ]?\d{3}[- ]?[A-Z]{2}$/i.test(f.plate)) return 'Enter a valid plate, e.g. KJA-318-EE.'; } else { if (f.business.trim().length < 2) return 'Enter the name customers will see.'; if (r === 'restaurant' && !/^(RC|BN|IT)\s?\d{5,8}$/i.test(f.cac)) return 'Enter a valid CAC number, e.g. RC1234567.'; if (!f.cuisine.trim() || !f.addr.trim()) return 'Add your cuisine and address.'; } }
    if (step === 3) { const m = set_docs.find(([k]) => (!docs[k] || docs[k].busy) && !(k === 'dl' && f.vt === 'Bicycle')); if (m) return docs[m[0]] && docs[m[0]].busy ? 'Wait a moment, still reading your file.' : `Upload: ${m[1]}`; }
    if (step === 4) { if (!/^\d{11}$/.test(f.nin)) return 'NIN must be 11 digits.'; if (!/^\d{11}$/.test(f.bvn)) return 'BVN must be 11 digits.'; if (acc !== 1) return 'Verify your payout account.'; if (A.acct.on() ? !selfie : live < LIVE.length) return A.acct.on() ? 'Take the selfie photo.' : 'Complete the face check.'; if (courier && (!f.gn.trim() || !phoneOk(f.gp))) return 'Add your guarantor details.'; }
    if (step === 5 && !(f.c1 && f.c2 && f.c3)) return 'Tick all three confirmations to submit.';
    return '';
  };
  const go = async () => {
    const e = check(); if (e) return setEr(e);
    if (step < 5) { setStep(step + 1); return; }
    const mk = n => '••••' + n.slice(-3);
    const lines = [courier ? `${f.vt} · ${f.plate || 'No plate'}` : `${f.cuisine}${f.cac ? ' · ' + f.cac.toUpperCase() : ''}`, `${courier ? 'Zone' : 'Area'}: ${courier ? f.zone : f.area}`, `NIN ${mk(f.nin)} · BVN ${mk(f.bvn)}`, `Payout: ${f.bank} ••••${f.acct.slice(-4)} ${A.acct.on() ? '' : ' (' + (f.acct.endsWith('0000') ? 'name mismatch' : 'name matched') + ')'}`, ...(A.acct.on() ? [] : ['Face check passed']), ...(courier ? [`Guarantor: ${f.gn}`] : [])];
    let sref = sref0; if (A.acct.on() && !sref) { const x = await A.acct.apply({ bank: { bank: f.bank, account: f.acct }, challenge: chal, phoneProof: pproof, identity: /^\d{11}$/.test(f.bvn) ? { type: 'bvn', number: f.bvn } : /^\d{11}$/.test(f.nin) ? { type: 'nin', number: f.nin } : null, role: r, business: courier ? '' : f.business, name: f.name, email: f.email, phone: f.phone, details: { area: courier ? f.zone : f.area, cuisine: courier ? '' : f.cuisine, addr: f.addr, cac: courier ? '' : f.cac, lines, docNames: set_docs.filter(([k]) => docs[k]).map(([k, n]) => n) } }); if (x.error) return setEr(x.error); sref = x.ref; setSref0(sref); }
    if (A.acct.on() && sref) { const put = [...set_docs.filter(([k]) => docs[k] && docs[k].data && !(k === 'dl' && f.vt === 'Bicycle')).map(([k]) => [k, docs[k]]), ['selfie', selfie]].filter(x => x[1] && x[1].data); for (const [k, d] of put) { const u = await A.acct.uploadFile(sref, f.email, k, d); if (u.error) return setEr('Your application is in (' + sref + '), but the file  + k +  did not upload: ' + u.error + ' Tap Submit again to retry.'); } }
    A.apply({ ref: sref || undefined, role: r, business: courier ? '' : f.business, name: f.name, email: f.email, phone: f.phone, area: courier ? f.zone : f.area, cuisine: courier ? '' : f.cuisine, addr: f.addr, cac: courier ? '' : f.cac, docs: set_docs.filter(([k]) => docs[k]).map(([k, n]) => ({ id: k, name: n, status: 'review', file: { name: docs[k].n, kb: docs[k].kb, type: docs[k].type, data: docs[k].data || null } })), lines });
    setDone(true); nav.go('submitted');
  };
  const pick = async (k, file) => { setEr(''); setDocs(d => ({ ...d, [k]: { name: file.name, kb: Math.max(1, file.size / 1024 | 0), busy: true } })); const r = await readDoc(file, { full: A.acct.on() });
    if (r.error) { setDocs(d => { const n = { ...d }; delete n[k]; return n; }); setDocErr(e => ({ ...e, [k]: r.error })); return; }
    setDocErr(e => { const n = { ...e }; delete n[k]; return n; }); setDocs(d => ({ ...d, [k]: { n: r.name, kb: r.kb, type: r.type, data: r.data, note: r.note } })); };
  const vacc = async () => { if (!/^\d{10}$/.test(f.acct)) return setEr('Account number must be 10 digits.'); setEr('');
    if (A.acct.on()) { setBres(null); const x = await A.acct.resolveBank(f.bank, f.acct, courier ? f.name : (f.business || f.name)); if (x.error) { setAcc(0); return setEr(x.error); } setBres(x); setAcc(x.match === 'match' ? 1 : 2); return; }
    setAcc(f.acct.endsWith('0000') ? 2 : 1); };
  useEffect(() => { if (step === 1 && A.acct.on() && !sent) { setSent(true); setVer(v => ({ ...v, e: true })); A.acct.phoneSend(f.phone).then(x => { if (x.error) { setSmsErr(x.error); if (x.unavailable) setVer(v => ({ ...v, p: true })); } }); } }, [step]);
  useEffect(() => { if (step === 4 && A.acct.on() && !chal) A.acct.challenge().then(c => c && c.code && setChal(c)); }, [step]);
  const codeBtn = (k, field, label) => <Field label={label}><div className="row" style={{ gap: 8 }}><div className="grow"><TextInput inputMode="numeric" maxLength={6} placeholder="6-digit code" value={f[field]} disabled={ver[k]} onChange={set(field)} /></div>{ver[k] ? <Pill kind="ok">Verified</Pill> : <button type="button" className="btn" style={{ width: 'auto', padding: '0 16px' }} onClick={async () => { if (A.acct.on() && k === 'p') { const x = await A.acct.phoneVerify(f.phone, f[field]); if (x.error) return setEr(x.error); setPproof(x.proof); setVer({ ...ver, p: true }); setEr(''); return; } if (f[field] === DEMO_CODE) { setVer({ ...ver, [k]: true }); setEr(''); } else setEr('Incorrect code. Demo code is 123456.'); }}>Verify</button>}</div></Field>;
  const sel = (k, opts, label) => <Field label={label}><div className="input"><select value={f[k]} onChange={set(k)} style={{ width: '100%', background: 'transparent', border: 0, color: 'inherit', font: 'inherit', height: 44 }}>{opts.map(o => <option key={o}>{o}</option>)}</select></div></Field>;
  const txt = (k, label, ph, extra) => <Field label={label}><TextInput placeholder={ph} value={f[k]} onChange={set(k)} {...extra} /></Field>;
  return (
    <Page title={courier ? 'Courier application' : r === 'chef' ? 'Chef application' : r === 'caterer' ? 'Caterer application' : 'Restaurant application'} back={() => (step ? setStep(step - 1) : nav.back())}>
      <div className="pad col" style={{ gap: 6 }}>
        {step === 0 && <div className="segc" role="group" aria-label="Partner type" style={{ marginBottom: 8 }}>{[['restaurant', 'Restaurant'], ['courier', 'Courier'], ['chef', 'Chef'], ['caterer', 'Caterer']].map(([v, l]) => <button type="button" key={v} aria-pressed={r === v} onClick={() => { setR(v); setDocs({}); setEr(''); }}>{l}</button>)}</div>}
        <div className="row" style={{ gap: 4 }} aria-hidden="true">{STEP_NAMES.map((_, i) => <i key={i} style={{ flex: 1, height: 5, borderRadius: 3, background: i <= step ? 'var(--brand2)' : 'var(--line)', transition: '.3s' }} />)}</div>
        <div className="xs muted">Step {step + 1} of 6 · {STEP_NAMES[step]}</div>
        {step === 0 && <Banner kind="info" icon="file">About 10 minutes. Have ready: {set_docs.filter(([k]) => !(k === 'dl' && f.vt === 'Bicycle')).map(x => x[1].replace(/ \(.*\)$/, '')).join(', ')}, your NIN and BVN, and a bank account in your name{courier ? ', plus a guarantor' : ''}.</Banner>}
        {er && <Banner kind="danger" role="alert">{er}</Banner>}
        {step === 0 && <>{txt('name', courier ? 'Full name (as on your ID)' : 'Contact person full name', 'e.g. Tola Adeyemi')}{txt('email', 'Email', 'name@example.com', { type: 'email' })}{txt('phone', 'Phone number', '+234 800 000 0000', { type: 'tel' })}<Banner kind="info" icon="shield">No password yet. When we approve you, we email a link to choose your own.</Banner></>}
        {step === 1 && A.acct.on() && <><p className="sm muted">We sent a text message with a 6-digit code to <b>{f.phone}</b>. Your email is confirmed when we email you the link to choose your password.</p>{smsErr && <Banner kind="danger">{smsErr}</Banner>}{!ver.p || pproof ? codeBtn('p', 'pc', 'Phone (SMS) code') : <Banner kind="info" icon="shield">Text messages are not available yet, so your phone will be checked by our team.</Banner>}<button type="button" className="link sm" onClick={() => { setSmsErr(''); A.acct.phoneSend(f.phone).then(x => x.error && setSmsErr(x.error)); }}>Send the code again</button></>}
        {step === 1 && !A.acct.on() && <><p className="sm muted">We sent codes to <b>{f.email}</b> and <b>{f.phone}</b>.</p>{codeBtn('e', 'ec', 'Email code')}{codeBtn('p', 'pc', 'Phone (SMS) code')}<Banner kind="info" icon="shield">Demo build: no email or SMS is sent. Use <b>{DEMO_CODE}</b> for both.</Banner></>}
        {step === 2 && (courier ? <>{txt('dob', 'Date of birth', '', { type: 'date' })}{txt('addr', 'Home address', 'Street and area')}{sel('zone', AREAS, 'Preferred delivery zone')}{sel('vt', ['Motorbike', 'Bicycle', 'Car'], 'Vehicle type')}{f.vt !== 'Bicycle' && txt('plate', 'Plate number', 'KJA-318-EE')}</> : <>{txt('business', r === 'chef' ? 'Kitchen or brand name' : 'Business or brand name', r === 'chef' ? "e.g. Amaka's Allergy-Safe Kitchen" : 'Legal or trading name')}{r === 'restaurant' && txt('cac', 'CAC registration number', 'RC1234567')}{txt('cuisine', 'Cuisine', 'e.g. Nigerian, grills')}{txt('addr', r === 'chef' ? 'Kitchen address' : 'Outlet street address', 'Street address')}{sel('area', AREAS, 'Area')}</>)}
        {step === 3 && <><p className="sm muted">PDF, JPG or PNG, up to 5 MB each. {A.acct.on() ? 'They are sent securely to our team and kept on our server, so we can check them without calling you.' : 'In this demo they stay in your browser. With the live server on, they are stored securely.'}</p>{set_docs.map(([k, l]) => { const off = k === 'dl' && f.vt === 'Bicycle'; const d = docs[k], bad = docErr[k]; return <div key={k} className="card col" style={{ padding: 12, gap: 6, opacity: off ? .5 : 1 }} data-testid={'doc-' + k}><div className="row" style={{ gap: 10 }}><div className="grow" style={{ minWidth: 0 }}><b className="sm">{l}</b><div className="xs muted" style={{ overflowWrap: 'anywhere' }}>{off ? 'Not needed' : d && d.busy ? 'Reading ' + d.name + '…' : d ? `✓ ${d.n} · ${d.kb} KB` : 'Required'}</div></div>{!off && <FileButton onFile={file => pick(k, file)} label={'Choose ' + l} testid={'upload-' + k}>{d && !d.busy ? 'Replace' : 'Upload'}</FileButton>}</div>{d && d.note && <div className="xs muted">{d.note}</div>}{bad && <div className="xs" role="alert" style={{ color: 'var(--spice)' }}>{bad}</div>}</div>; })}</>}
        {step === 4 && <>{txt('nin', 'NIN (11 digits)', '12345678901', { inputMode: 'numeric', maxLength: 11 })}{txt('bvn', 'BVN (11 digits)', '12345678901', { inputMode: 'numeric', maxLength: 11 })}<div className="xs muted" style={{ marginTop: -4 }}>Used only to confirm your identity. Never shown to customers or other partners.</div>{sel('bank', BANKS, 'Bank')}{txt('acct', 'Account number (10 digits)', '0123456789', { inputMode: 'numeric', maxLength: 10 })}<button type="button" className="btn ghost" onClick={vacc}>Verify account</button>{acc > 0 && <Banner kind={acc === 1 ? 'ok' : 'danger'}>{bres ? (acc === 1 ? <>The bank says this account belongs to <b>{bres.accountName}</b>{bres.simulated ? ' (test mode: simulated answer)' : ''}.</> : <>The bank says this account belongs to <b>{bres.accountName}</b>, which does not match <b>{courier ? f.name : f.business || f.name}</b>. Use an account in your own name.</>) : acc === 1 ? <>Account name: <b>{(courier ? f.name : f.business || f.name).toUpperCase()}</b></> : 'Account name does not match your registered name. Check the number.'}</Banner>}{!A.acct.on() && <div className="xs muted">Demo: numbers ending 0000 simulate a name mismatch. With the live server on, the bank itself is asked.</div>}
          <div className="sm" style={{ fontWeight: 700, marginTop: 8 }}>Face verification</div>
          {A.acct.on() ? <div className="card col" style={{ padding: 14, gap: 8 }}>{chal ? <><div className="sm">Write <b className="num" style={{ fontSize: 20, letterSpacing: '.1em' }}>{chal.code}</b> on a piece of paper. Hold it next to your face, look at the camera, and take one photo.</div>{selfie ? <><img alt="Your selfie" src={selfie.data} style={{ width: 120, borderRadius: 12 }} /><Banner kind="ok">Selfie ready. A person on our team compares it with your ID.</Banner></> : null}<FileButton capture="user" accept="image/*" label="Take selfie photo" onFile={async fl => { const x = await readDoc(fl, { full: true }); if (x.error) return setEr(x.error); setSelfie(x); setEr(''); }}>{selfie ? 'Retake selfie' : 'Take selfie photo'}</FileButton></> : <div className="xs muted">Getting your code...</div>}</div> : live >= LIVE.length ? <Banner kind="ok">Liveness check passed (demo, no camera used).</Banner> : live >= 0 ? <div className="card" style={{ padding: 14, textAlign: 'center' }}><div className="xs muted">Step {live + 1} of {LIVE.length}</div><div style={{ fontWeight: 700, margin: '6px 0 12px' }}>{LIVE[live]}</div><button type="button" className="btn" onClick={() => setLive(live + 1)}>{live === LIVE.length - 1 ? 'Finish' : 'Next'}</button></div> : <button type="button" className="btn ghost" onClick={() => setLive(0)}>Start selfie check</button>}
          {courier && <><div className="sm" style={{ fontWeight: 700, marginTop: 8 }}>Guarantor</div>{txt('gn', 'Guarantor full name', '')}{txt('gp', 'Guarantor phone', '+234 …', { type: 'tel' })}</>}</>}
        {step === 5 && <><div className="card" style={{ padding: 14 }}>{[['Name', f.name], ['Email', '✓ ' + f.email], ['Phone', '✓ ' + f.phone], courier ? ['Vehicle', `${f.vt} ${f.plate}`] : ['Business', f.business], courier ? ['Zone', f.zone] : ['Address', f.addr], ['Documents', `${Object.keys(docs).length} uploaded`], ['NIN / BVN', `••••${f.nin.slice(-3)} / ••••${f.bvn.slice(-3)}`], ['Payout', `${f.bank} ••••${f.acct.slice(-4)}`]].map(([k, v]) => <div key={k} className="row between sm" style={{ padding: '4px 0', gap: 10 }}><span className="muted">{k}</span><b style={{ textAlign: 'right' }}>{v}</b></div>)}</div>
          {[['c1', 'I confirm the information and documents are accurate'], ['c2', 'I accept the Partner Agreement and Terms'], ['c3', 'I consent to identity, BVN and background checks']].map(([k, l]) => <label key={k} className="row sm" style={{ gap: 10, alignItems: 'flex-start', margin: '6px 0' }}><input type="checkbox" checked={f[k]} onChange={set(k)} style={{ marginTop: 3 }} /><span>{l}</span></label>)}
          <p className="xs muted">Our team reviews every application, usually within 1 to 2 business days. We email you the outcome.</p></>}
        <button type="button" className="btn" style={{ marginTop: 10 }} disabled={done} onClick={go}>{step === 5 ? 'Submit application' : 'Continue'}</button>
      </div>
    </Page>
  );
}

function Submitted() {
  const nav = useNav(), s = useStore(), ap = s.applications.find(a => a.ref === s.ui.appRef) || s.applications[s.applications.length - 1];
  const copy = () => copyText(ap?.ref || '', 'Reference copied');
  return (
    <Page title="Application status" back={() => nav.reset('login')}>
      <div className="pad col" style={{ alignItems: 'center', textAlign: 'center' }}>
        <div className="pulse pop" style={{ width: 112, height: 112, borderRadius: '50%', background: 'var(--ok-bg)', display: 'grid', placeItems: 'center', position: 'relative', marginTop: 10 }}><Ic n="clock" s={52} c="var(--ok)" w={1.6} /><span className="pill leaf" style={{ position: 'absolute', bottom: -8 }}>In review</span></div>
        <h1 className="d" style={{ margin: '30px 0 8px' }}>Application received</h1>
        <p className="muted" style={{ maxWidth: 300 }}>Thank you. Our team will review it, usually within 1 to 2 business days. There is nothing else to do for now.</p>
        <div className="card raise" style={{ width: '100%', margin: '24px 0', textAlign: 'left' }}>
          <div className="row between" style={{ padding: 16 }}><div><div className="xs muted">Application reference</div><div className="num" style={{ fontWeight: 700, fontSize: 18, letterSpacing: '.04em', marginTop: 2 }}>{ap?.ref}</div></div><button type="button" className="iconbtn" style={{ boxShadow: 'none', background: 'var(--surface2)' }} onClick={copy} aria-label="Copy reference"><Ic n="copy" s={18} /></button></div>
          <Divider /><div className="row between" style={{ padding: 16 }}><div className="sm muted">Applying as <b style={{ color: 'var(--ink)' }}>{ap?.role}</b>{ap?.business ? ` · ${ap.business}` : ''}</div><Ic n="mail" c="var(--brand2)" /></div>
        </div>
        <div className="card col" style={{ width: '100%', padding: 16, gap: 10, textAlign: 'left', marginBottom: 18 }}><b className="sm">What happens next</b>{[['We check your documents and identity', 'clock'], [`We email ${ap?.email || 'you'} with the decision and a link to choose your password`, 'mail'], ['You open the link, choose your own password and set up your profile', 'check']].map(([t, i], n) => <div key={n} className="row sm" style={{ gap: 10, alignItems: 'flex-start' }}><span style={{ width: 24, height: 24, borderRadius: 12, background: 'var(--info-bg)', color: 'var(--brand2)', display: 'grid', placeItems: 'center', flex: 'none', fontWeight: 700 }} aria-hidden="true">{n + 1}</span><span>{t}</span></div>)}</div>
        {ap?.status === 'approved' ? <div className="card col" data-testid="approval-mail" style={{ width: '100%', padding: 16, gap: 8, textAlign: 'left', marginBottom: 14, borderColor: 'var(--ok)' }}><b className="sm">Approved. Your email has arrived.</b><div className="xs muted">To: {ap.email}<br />Subject: Welcome to FoodVerse. Choose your password.</div><div className="xs muted">Demo build: no real email is sent, so the message is shown here. A live launch sends it to your inbox.</div><button type="button" className="btn" data-testid="choose-pw" onClick={() => { A.openSetup(ap.email); nav.go('reset'); }}>Choose my password</button></div> : <div className="xs muted" style={{ marginBottom: 14 }}>Status: {ap?.status === 'info' ? 'we need more information' : ap?.status === 'rejected' ? 'not approved' : 'in review'}. This page updates when we decide.</div>}
        <button type="button" className="btn ghost" onClick={() => nav.reset('login')}>Back to log in</button>
        {ap?.status !== 'approved' && <button type="button" className="btn ghost" style={{ marginTop: 6 }} onClick={() => toast(`Reminder sent to ${ap?.email}`)}>Resend the confirmation email</button>}
      </div>
    </Page>
  );
}

const S0 = getState;
function HelperJoin({ server, onBack, onDone }) {
  const [f, setF] = useState({ srv: server || '', name: '', email: '', pw: '', skills: '', area: '', phone: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false), up = k => e => { setErr(''); setF({ ...f, [k]: e.target.value }); };
  const go = async e => { e.preventDefault(); if (f.name.trim().length < 2) return setErr('Enter your name.'); if (!emailOk(f.email)) return setErr('Enter a valid email address.'); if (f.pw.length < 8) return setErr('Use a password of at least 8 characters.'); if (!/^https?:\/\//.test((f.srv || '').trim())) return setErr('Helper sign-up opens once FoodVerse is live. Please try again soon.'); setBusy(true); const r = await A.helpers.signUp(f.srv, { ...f, password: f.pw }); setBusy(false); if (r.error) return setErr(r.error); onDone(f.srv.trim().replace(/\/$/, '')); };
  return (<Page>
    <div className="d" style={{ textAlign: 'center', fontWeight: 800, color: 'var(--brand)', fontSize: 20, margin: '0 0 14px' }}>FoodVerse</div>
    <form className="card raise col" onSubmit={go} noValidate style={{ margin: '0 16px', padding: 16, gap: 8 }} data-testid="helper-join-form">
      <h1 className="d" style={{ textAlign: 'center', margin: '4px 0' }}>Join the helper pool</h1>
      <p className="muted sm" style={{ textAlign: 'center' }}>Make an account, then switch on “Available for helper work”. Only then can caterers invite you to open slots. You can switch it off any time.</p>
      {err && <Banner kind="danger" role="alert">{err}</Banner>}
      <Field label="Your name" htmlFor="hj-n"><TextInput id="hj-n" data-testid="hj-name" value={f.name} onChange={up('name')} /></Field>
      <Field label="Email address" htmlFor="hj-e"><TextInput id="hj-e" type="email" data-testid="hj-email" value={f.email} onChange={up('email')} /></Field>
      <Field label="Password" htmlFor="hj-p"><PasswordInput id="hj-p" data-testid="hj-pw" value={f.pw} onChange={up('pw')} /></Field>
      <Field label="What can you do? (cook, server, driver, dishwasher…)" htmlFor="hj-k"><TextInput id="hj-k" data-testid="hj-skills" value={f.skills} onChange={up('skills')} /></Field>
      <Field label="Area you can work in" htmlFor="hj-a"><TextInput id="hj-a" data-testid="hj-area" value={f.area} onChange={up('area')} /></Field>
      <Field label="Phone (shown to a caterer only after you take a slot)" htmlFor="hj-t"><TextInput id="hj-t" inputMode="tel" value={f.phone} onChange={up('phone')} /></Field>
      <button type="submit" className="btn" disabled={busy} data-testid="hj-submit">{busy ? 'Creating…' : 'Create my helper account'}</button>
      <button type="button" className="link" onClick={onBack}>Back to log in</button>
    </form></Page>);
}

function Login() {
  const nav = useNav(), s = useStore(), [f, setF] = useState({ email: '', pw: '', code: '' }), [err, setErr] = useState(''), [need, setNeed] = useState(false), [setup, setSetup] = useState('');
  const known = (() => { try { const q = new URLSearchParams(window.location.search).get('server'); return (q || localStorage.getItem('fv.crewServer') || A.srv.url() || '').trim(); } catch (x) { return ''; } })();
  const [srvUrl, setSrvUrl] = useState(known), [join, setJoin] = useState(!!(nav.params && nav.params.join));
  const remember = u => { try { localStorage.setItem('fv.crewServer', u); } catch (x) { /* private mode */ } };
  const submit = async e => { e.preventDefault(); if (!emailOk(f.email)) return setErr('Enter a valid email address.'); if (!f.pw) return setErr('Enter your password.');
    const base = srvUrl.trim().replace(/\/$/, '');
    /* With a server in this build, the server says who the person is and which area to open. No server step for the user. */
    if (A.acct.on()) { const x = await A.acct.signIn(f.email, f.pw, f.code); if (x.ok) return; if (x.need2fa) return setNeed(true); if (!x.off && !x.crew) return setErr(x.error); if (x.crew && base) { const r = await A.crew.signIn(base || A.acct.base(), f.email, f.pw); if (r.error) setErr(r.error); return; } if (x.crew) { const r = await A.crew.signIn(A.acct.base(), f.email, f.pw); if (r.error) setErr(r.error); return; } }
    /* A helper's login lives on their team's server, not on this phone. If this phone has never heard of the email, try the server before saying it is wrong. */
    const viaServer = () => A.crew.signIn(base, f.email, f.pw).then(r => { if (r.error) setErr(r.error); else remember(base); return r; });
    if (base && /^https?:\/\//.test(base) && !S0().accounts.some(a => a.email === f.email.trim().toLowerCase())) { viaServer(); return; }
    const r = A.login(f.email, f.pw, f.code); if (r.need2fa) setNeed(true); if (r.setup) setSetup(f.email);
    if (r.error) { if (base && /^https?:\/\//.test(base) && /Incorrect email or password/.test(r.error)) { viaServer().then(x => { if (x.error) setErr('We could not sign you in on this phone or on your team\u2019s server. Check the email, the password and the server address.'); }); return; } setErr(r.error); } };
  const demo = [['Customer', 'samuel@foodverse.app'], ['Restaurant', 'royal@foodverse.app'], ['Courier', 'chuks@foodverse.app'], ['Chef', 'amaka@foodverse.app'], ['Caterer', 'events@foodverse.app'], ['Crew', 'kemi@foodverse.app'], ['Admin console', 'admin@foodverse.app']];
  if (join) return <HelperJoin server={srvUrl} onBack={() => setJoin(false)} onDone={u => remember(u)} />;
  return (
    <Page>
      <div className="d" style={{ textAlign: 'center', fontWeight: 800, color: 'var(--brand)', fontSize: 20, margin: '0 0 14px' }}>FoodVerse</div>
      <form className="card raise" onSubmit={submit} noValidate style={{ margin: '0 16px', padding: 16 }}>
        <Art k="salad" h={130} r={16} />
        <h1 className="d" style={{ textAlign: 'center', margin: '18px 0 4px' }}>Welcome back</h1>
        <p className="muted sm" style={{ textAlign: 'center', marginBottom: 16 }}>Log in to your FoodVerse account.</p>
        {err && <Banner kind="danger" role="alert" style={{ marginBottom: 12 }}>{err}</Banner>}
        {setup && <button type="button" className="btn" data-testid="login-choose-pw" style={{ marginBottom: 12 }} onClick={() => { A.openSetup(setup); nav.go('reset'); }}>Choose my password</button>}
        <Field label="Email address" htmlFor="le"><TextInput id="le" type="email" autoComplete="email" placeholder="name@example.com" value={f.email} onChange={e => { setErr(''); setF({ ...f, email: e.target.value }); }} /></Field>
        <Field label="Password" htmlFor="lp" right={<button type="button" className="link xs" onClick={() => nav.go('forgot')}>Forgot password?</button>}><PasswordInput id="lp" autoComplete="current-password" placeholder="Enter your password" value={f.pw} onChange={e => { setErr(''); setF({ ...f, pw: e.target.value }); }} /></Field>
        {need && <Field label="6-digit code from your authenticator app" htmlFor="lc"><TextInput id="lc" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" value={f.code} onChange={e => { setErr(''); setF({ ...f, code: e.target.value.replace(/[^\d ]/g, '') }); }} /></Field>}
        <button type="submit" className="btn">Log in</button>
        <div className="xs faint" style={{ textAlign: 'center', marginTop: 12 }}>Customer, restaurant, courier, chef or caterer: we take you to the right place for your account. <a href="/admin" data-testid="staff-link" style={{ textDecoration: 'underline' }}>Staff sign in</a></div>
      </form>
      {!isProduction() && <div className="pad" style={{ marginTop: 14 }}>
        <div className="tonal" style={{ padding: 12 }}><div className="xs muted" style={{ marginBottom: 8, fontWeight: 600 }}>Demo accounts (password: foodverse)</div><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{demo.map(([l, e]) => <button type="button" key={l} className="pill" style={{ height: 32 }} onClick={() => { setErr(''); setF({ email: e, pw: 'foodverse' }); }}>{l}</button>)}</div></div>
      </div>}
      <div className="muted sm" style={{ textAlign: 'center', padding: '16px 0 26px' }}>New here? <button type="button" className="link sm" onClick={() => nav.go('role')}>Sign up</button></div>
    </Page>
  );
}

function Forgot() {
  const nav = useNav(), [email, setEmail] = useState(''), [sent, setSent] = useState(false), [err, setErr] = useState('');
  const submit = async e => { e.preventDefault(); if (!emailOk(email)) return setErr('Enter a valid email address.'); const r = await A.acct.forgot(email); if (r.off) A.forgot(email); else if (r.error) return setErr(r.error); setSent(true); };
  return (
    <Page title="Reset password" back>
      <div className="pad">
        {!sent ? <form onSubmit={submit} noValidate>
          <p className="muted" style={{ marginBottom: 18 }}>Enter the email you signed up with and we'll send a link to choose a new password.</p>
          <Field label="Email address" error={err}><TextInput type="email" placeholder="name@example.com" value={email} onChange={e => { setErr(''); setEmail(e.target.value); }} error={err} autoFocus /></Field>
          <button type="submit" className="btn">Send reset link</button></form>
          : <div className="col" style={{ alignItems: 'center', textAlign: 'center', gap: 10 }}><SuccessMark s={84} /><h2 className="d" style={{ marginTop: 22 }}>Check your email</h2><p className="muted">If an account exists for <b>{email}</b>, a reset link is on its way. It works for 30 minutes.</p>
            {!A.acct.on() && <button type="button" className="btn" style={{ marginTop: 14 }} onClick={() => nav.go('reset')}>Open the reset link</button>}<button type="button" className="btn ghost" onClick={() => setSent(false)}>Use a different email</button></div>}
      </div>
    </Page>
  );
}
function Reset() {
  const nav = useNav(), s = useStore(), [pw, setPw] = useState(''), [err, setErr] = useState(''), rules = pwRules(pw), ok = rules.every(r => r[1]);
  const submit = async e => { e.preventDefault(); if (!ok) return setErr('Choose a password that meets all three rules.');
    if (s.ui.emailToken) { const x = await A.acct.reset(s.ui.emailToken.token, pw); if (x.error) return setErr(x.error); A.acct.setToken(null); toast(s.ui.emailToken.kind === 'setup' ? 'Password saved. Log in to get started.' : 'Password updated. Log in with your new password.'); nav.reset('login'); return; }
    const em = s.ui.resetEmail, first = !!s.ui.setupFirst, r = A.resetPassword(pw); if (r.error) return setErr(r.error); if (first) { const l = A.login(em, pw); if (l.ok) { toast('Password set. Welcome to FoodVerse.'); return; } } toast('Password updated. Log in with your new password.'); nav.reset('login'); };
  return (
    <Page title={s.ui.setupFirst || (s.ui.emailToken && s.ui.emailToken.kind === 'setup') ? 'Choose your password' : 'New password'} back>
      <form className="pad" onSubmit={submit} noValidate>
        <p className="muted" style={{ marginBottom: 18 }}>{s.ui.emailToken ? 'Choose your password.' : <>Choose a new password for <b>{s.ui.resetEmail || 'your account'}</b>.</>}</p>
        <Field label="New password" error={err}><PasswordInput placeholder="Create a password" value={pw} onChange={e => { setErr(''); setPw(e.target.value); }} autoComplete="new-password" error={err} /></Field>
        <div className="row xs" style={{ gap: 12, flexWrap: 'wrap', margin: '0 0 18px' }}>{rules.map(([t, k]) => <span key={t} className="row" style={{ gap: 4, color: k ? 'var(--ok)' : 'var(--ink3)', fontWeight: 600 }}><Ic n="check" s={13} w={3} />{t}</span>)}</div>
        <button type="submit" className="btn">{s.ui.setupFirst ? 'Save and continue' : 'Update password'}</button>
      </form>
    </Page>
  );
}


/* Onboarding as one run of stories: welcome, role, what matters (customers only), account. The role comes first so that
   partners are never asked customer questions. It ends when the account is created and the main page opens. The slide only moves when the story moves on or back.
   Tapping goals, allergens or fields inside a story never triggers a transition. */
const STORY = [Onb1, Role, Onb2, Signup];
export const toSignup = () => { resume = 3; A.logout(); };   // a guest who wants to order lands on the account step
let resume = null;   // coming back from a partner form returns to the role story, not the first one
function Segments({ i, n }) {
  return (<div aria-hidden="true" style={{ position: 'absolute', top: 46, left: 20, right: 20, display: 'flex', gap: 5, zIndex: 30, pointerEvents: 'none' }}>
    {Array.from({ length: n }, (_, k) => <i key={k} style={{ flex: 1, height: 3.5, borderRadius: 2, background: 'var(--line)', boxShadow: '0 0 0 1px rgba(255,255,255,.28)', overflow: 'hidden', display: 'block' }}>
      <b key={k === i ? 'cur' + i : k} className={k === i ? 'seg-fill' : ''} style={{ display: 'block', height: '100%', width: k <= i ? '100%' : '0%', background: 'var(--brand2)', borderRadius: 2 }} /></i>)}
  </div>);
}
function Story({ start = 0 }) {
  const nav = useNav(), [i, setI] = useState(() => { const r = resume; resume = null; return r == null ? start : r; }), [dir, setDir] = useState(1), [moved, setMoved] = useState(false);
  const to = k => { if (k === i) return; setDir(k > i ? 1 : -1); setMoved(true); setI(k); };
  const back = () => (i > start ? to(i - 1) : nav.back());
  const Cur = STORY[i];
  return (
    <StoryCtx.Provider value={{ i, n: STORY.length, to, back }}>
      <div key={i} className={'story-step' + (moved ? (dir > 0 ? ' fwd' : ' bwd') : '')} style={{ position: 'absolute', inset: 0 }}><Cur /></div>
      <Segments i={i} n={STORY.length} />
    </StoryCtx.Provider>
  );
}

export const AUTH = { root: 'onb1', tabs: [], menu: [['onb1', 'Story 1: welcome'], ['role', 'Story 2: your role'], ['onb2', 'Story 3: what matters (customers)'], ['signup', 'Story 4: account'], ['login', 'Log in'], ['forgot', 'Forgot password']], screens: { splash: Splash, onb1: () => <Story start={0} />, role: () => <Story start={1} />, onb2: () => <Story start={2} />, signup: () => <Story start={3} />, partner: Partner, submitted: Submitted, login: Login, forgot: Forgot, reset: Reset } };
export const AUTH_NOTES = {
  splash: ['Brand moment with a progress cue. Moves on by itself after two seconds.'],
  onb1: ['Onboarding runs as stories: <b>welcome, role, what matters, account</b>. The role is asked first, so partners never see customer questions. It starts here and ends when your account opens the main page.', 'The slide only moves when you go to the next story or back. Picking goals, allergens or typing never triggers a transition.'],
  onb2: ['Customers only, and the only place customer preferences are asked: goals, allergies, then usual order (spice, household, budget, address). Nothing is pre-selected. Your picks are saved when the account is created.'],
  role: ['Customer first, then the four ways to work with FoodVerse, each with one concrete benefit. Partners go straight to their application.'],
  signup: ['Live password checklist and field-level errors. Creates a real account and signs you in.'],
  partner: ['One application form for restaurants, couriers, chefs and caterers. It lists what to have ready before you start.'],
  submitted: ['Clock, not a tick, because it is pending. Reference starts with <b>FVP-</b>. Approve it from the studio panel to let that partner log in.'],
  login: ['Role is detected after login. Demo shortcuts fill the form. Wrong password and still-pending applications each get a clear message.'],
  forgot: ['Reset flow: email, confirmation, new password.'],
  reset: ['Same password rules as signup.'],
};
