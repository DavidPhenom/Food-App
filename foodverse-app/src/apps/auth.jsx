import React, { useState, useEffect } from 'react';
import { Page, Ic, Art, Field, TextInput, PasswordInput, Chip, Pill, Banner, SuccessMark, toast, useNav, Divider, copyText } from '../core/ui';
import { A, useStore } from '../store';
import { GOALS, ALLERGENS } from '../data/seed';
import { emailOk } from '../core/format';

const Dots = ({ n, i }) => <div className="row" style={{ gap: 6 }} aria-label={`Step ${i + 1} of ${n}`}>{Array.from({ length: n }, (_, k) => <i key={k} style={{ width: k === i ? 22 : 6, height: 6, borderRadius: 3, background: k === i ? 'var(--brand2)' : 'var(--line)', transition: '.3s' }} />)}</div>;

function Splash() {
  const nav = useNav();
  useEffect(() => { const t = setTimeout(() => nav.replace('onb1'), 2000); return () => clearTimeout(t); }, []);
  return (
    <div className="page"><div className="screen no-nav" style={{ display: 'grid', placeItems: 'center', background: 'radial-gradient(120% 70% at 50% 40%, var(--info-bg), var(--bg))' }}>
      <div className="col" style={{ alignItems: 'center', gap: 20 }}>
        <div className="pop" style={{ width: 96, height: 96, borderRadius: 30, background: '#0E4A36', display: 'grid', placeItems: 'center', boxShadow: '0 20px 40px rgba(14,74,54,.35)' }}><Ic n="utensils" s={46} c="#C8F26B" w={1.7} /></div>
        <div className="d" style={{ fontSize: 36, fontWeight: 800, color: 'var(--brand)' }}>FoodVerse</div>
        <div className="muted sm">Eat what fits you.</div>
      </div>
      <div style={{ position: 'absolute', bottom: 72 }}><div className="load"><i /></div></div>
    </div></div>
  );
}

function Onb1() {
  const nav = useNav();
  return (
    <Page footer={<><button type="button" className="btn" onClick={() => nav.go('onb2')}>Next</button><div className="xs faint" style={{ textAlign: 'center', marginTop: 8 }}>Already have an account? <button type="button" className="link xs" onClick={() => nav.go('login')}>Log in</button></div></>}>
      <div className="pad row between"><span style={{ width: 42 }} /><Dots n={2} i={0} /><button type="button" className="link" onClick={() => nav.go('role')}>Skip</button></div>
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
        <div style={{ textAlign: 'center' }}><h1 className="d" style={{ marginBottom: 10 }}>Tell us what you're craving</h1>
          <p className="muted" style={{ maxWidth: 290, margin: '0 auto' }}>Search the way you talk. FoodVerse reads between the lines and finds food that fits your goals, and keeps your allergies safe.</p></div>
      </div>
    </Page>
  );
}

function Onb2() {
  const nav = useNav(), s = useStore();
  const pre = s.ui.onbPrefs || { goals: ['High protein'], allergens: [] };
  const [g, setG] = useState(pre.goals), [a, setA] = useState(pre.allergens);
  const tg = (arr, set, v) => set(arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);
  const next = () => { A.ui({ onbPrefs: { goals: g.length ? g : ['No preference'], allergens: a } }); nav.go('role'); };
  return (
    <Page footer={<><button type="button" className="btn" onClick={next}>Continue</button><div className="xs faint" style={{ textAlign: 'center', marginTop: 8 }}>Optional. You can change these any time in Profile.</div></>}>
      <div className="pad row between" style={{ marginBottom: 16 }}><button type="button" className="iconbtn" onClick={nav.back} aria-label="Back"><Ic n="back" /></button><Dots n={2} i={1} /><button type="button" className="link" onClick={() => { A.ui({ onbPrefs: null }); nav.go('role'); }}>Skip</button></div>
      <div className="pad">
        <h1 className="d" style={{ fontSize: 28 }}>What matters most to you?</h1>
        <p className="muted sm" style={{ margin: '6px 0 16px' }}>Pick as many as you like.</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {GOALS.map(([t, sub, i]) => { const on = g.includes(t); return (
            <button type="button" key={t} onClick={() => tg(g, setG, t)} aria-pressed={on} className="card" style={{ padding: 14, textAlign: 'left', boxShadow: on ? 'inset 0 0 0 2px var(--brand2),var(--e2)' : 'var(--e1)', background: on ? 'var(--info-bg)' : 'var(--surface)', transition: '.2s', position: 'relative' }}>
              <div className="ico-tile" style={{ marginBottom: 10, background: on ? 'var(--btn)' : 'var(--info-bg)', color: on ? 'var(--btn-ink)' : 'var(--brand2)' }}><Ic n={i} s={20} /></div>
              <div style={{ fontWeight: 700 }}>{t}</div><div className="xs muted" style={{ marginTop: 2 }}>{sub}</div>
              {on && <div className="pop" style={{ position: 'absolute', top: 12, right: 12, width: 22, height: 22, borderRadius: 11, background: 'var(--btn)', color: 'var(--btn-ink)', display: 'grid', placeItems: 'center' }}><Ic n="check" s={13} w={3} /></div>}
            </button>); })}
        </div>
        <h2 className="d" style={{ fontSize: 17, margin: '22px 0 4px' }}>Allergens and sensitivities</h2>
        <p className="muted xs" style={{ marginBottom: 10 }}>We flag these before you order, never after.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{ALLERGENS.map(x => <Chip key={x} warn on={a.includes(x)} onClick={() => tg(a, setA, x)}>{x}</Chip>)}</div>
      </div>
    </Page>
  );
}

const ROLES = [
  ['customer', 'For customers', 'Find food that fits your goals and hire a chef who follows your rules.', 'bag', 'Match scores on every dish'],
  ['restaurant', 'For restaurants', 'Manage your menu, orders and AI search performance.', 'store', 'Get found by health-minded diners'],
  ['courier', 'For couriers', 'Earn money delivering fresh meals in your area.', 'bike', 'Payouts every Monday'],
  ['chef', 'For chefs', 'Cook under clear contracts for customers who need it done safely.', 'chef', 'Verified, escrow-protected pay'],
];
function Role() {
  const nav = useNav();
  return (
    <Page title="How will you use FoodVerse?" back sub="Choose your main role. You can add another later.">
      <div className="pad col" style={{ gap: 12 }}>
        {ROLES.map(([id, t, d, i, b]) => (
          <button type="button" key={id} className="card raise" onClick={() => id === 'customer' ? nav.go('signup') : nav.go('partner', { role: id })} style={{ display: 'flex', gap: 14, padding: 16, textAlign: 'left', alignItems: 'center' }}>
            <div style={{ width: 58, height: 58, borderRadius: 18, background: 'var(--btn)', color: 'var(--btn-ink)', display: 'grid', placeItems: 'center', flex: 'none' }}><Ic n={i} s={28} w={1.7} /></div>
            <div className="grow"><div className="d" style={{ fontSize: 17, fontWeight: 700 }}>{t}</div><div className="muted sm" style={{ margin: '2px 0 5px', lineHeight: 1.35 }}>{d}</div><div className="row xs" style={{ color: 'var(--brand2)', fontWeight: 600, gap: 5 }}><Ic n="check" s={13} w={2.6} />{b}</div></div>
            <Ic n="right" s={18} c="var(--ink3)" /></button>))}
        <div className="muted sm" style={{ textAlign: 'center', marginTop: 8 }}>Already registered? <button type="button" className="link sm" onClick={() => nav.go('login')}>Log in</button></div>
      </div>
    </Page>
  );
}

const pwRules = pw => [['8+ characters', pw.length >= 8], ['A number', /\d/.test(pw)], ['An uppercase letter', /[A-Z]/.test(pw)]];
function Signup() {
  const nav = useNav(), [f, setF] = useState({ name: '', email: '', pw: '' }), [er, setEr] = useState({}), [busy, setBusy] = useState(false);
  const rules = pwRules(f.pw), score = rules.filter(r => r[1]).length;
  const up = k => e => { setF({ ...f, [k]: e.target.value }); setEr({ ...er, [k]: '' }); };
  const submit = e => {
    e.preventDefault(); const x = {};
    if (f.name.trim().length < 2) x.name = 'Enter your full name.'; if (!emailOk(f.email)) x.email = 'Enter a valid email address.'; if (score < 3) x.pw = 'Choose a password that meets all three rules.';
    setEr(x); if (Object.keys(x).length) return;
    setBusy(true); const r = A.signup({ name: f.name, email: f.email, password: f.pw }); if (r.error) { setBusy(false); setEr({ email: r.error }); }
  };
  return (
    <Page flush>
      <div style={{ height: 210, position: 'relative' }} className="scrimimg"><Art k="salad" h={210} /></div>
      <button type="button" className="iconbtn glass" style={{ position: 'absolute', top: 52, left: 20, zIndex: 3 }} onClick={nav.back} aria-label="Back"><Ic n="back" /></button>
      <form className="card raise" onSubmit={submit} noValidate style={{ margin: '-34px 16px 0', padding: '24px 20px', position: 'relative' }}>
        <h1 className="d" style={{ color: 'var(--brand)', fontSize: 30 }}>Create account</h1>
        <p className="muted sm" style={{ margin: '4px 0 18px' }}>Start eating food that matches your goals.</p>
        <Field label="Full name" htmlFor="n" error={er.name}><TextInput id="n" placeholder="Enter your name" autoComplete="name" value={f.name} onChange={up('name')} error={er.name} /></Field>
        <Field label="Email" htmlFor="e" error={er.email}><TextInput id="e" type="email" placeholder="name@example.com" autoComplete="email" value={f.email} onChange={up('email')} error={er.email} /></Field>
        <Field label="Password" htmlFor="p" error={er.pw}><PasswordInput id="p" placeholder="Create a password" autoComplete="new-password" value={f.pw} onChange={up('pw')} error={er.pw} /></Field>
        <div className="row" style={{ gap: 4, margin: '-4px 0 8px' }}>{[0, 1, 2].map(i => <i key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i < score ? ['var(--danger)', 'var(--gold)', 'var(--ok)'][score - 1] : 'var(--line)', transition: '.3s' }} />)}</div>
        <div className="row xs" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>{rules.map(([t, ok]) => <span key={t} className="row" style={{ gap: 4, color: ok ? 'var(--ok)' : 'var(--ink3)', fontWeight: 600 }}><Ic n="check" s={13} w={3} />{t}</span>)}</div>
        <button type="submit" className="btn" disabled={busy}>Create account</button>
        <div className="xs muted" style={{ textAlign: 'center', marginTop: 12, lineHeight: 1.4 }}>By continuing you agree to the Terms and Privacy Policy. Your allergy details are only used to keep you safe.</div>
      </form>
      <div className="muted sm" style={{ textAlign: 'center', padding: '18px 0 30px' }}>Already have an account? <button type="button" className="link sm" onClick={() => nav.go('login')}>Log in</button></div>
    </Page>
  );
}

function Partner() {
  const nav = useNav(), [role, setRole] = useState(nav.params.role || 'restaurant'), [f, setF] = useState({ business: '', name: '', email: '', phone: '' }), [er, setEr] = useState({});
  const up = k => e => { setF({ ...f, [k]: e.target.value }); setEr({ ...er, [k]: '' }); };
  const bizLabel = { restaurant: 'Business name', courier: 'Trading name (optional)', chef: 'Kitchen or brand name' }[role];
  const submit = e => {
    e.preventDefault(); const x = {};
    if (role !== 'courier' && f.business.trim().length < 2) x.business = 'Enter the name customers will see.'; if (f.name.trim().length < 2) x.name = 'Enter your full name.';
    if (!emailOk(f.email)) x.email = 'Enter a valid email address.'; if (f.phone.replace(/\D/g, '').length < 10) x.phone = 'Enter a phone number with at least 10 digits.';
    setEr(x); if (Object.keys(x).length) return;
    A.apply({ role, ...f }); nav.go('submitted');
  };
  return (
    <Page title="Partner application" back>
      <form className="pad" onSubmit={submit} noValidate>
        <h1 className="d" style={{ fontSize: 26 }}>Join the FoodVerse network</h1>
        <p className="muted" style={{ margin: '8px 0 18px' }}>Apply in two minutes. We verify every partner before they go live.</p>
        <div className="segc" role="group" aria-label="Partner type" style={{ marginBottom: 18 }}>{[['restaurant', 'Restaurant'], ['courier', 'Courier'], ['chef', 'Chef']].map(([v, l]) => <button type="button" key={v} aria-pressed={role === v} onClick={() => setRole(v)}>{l}</button>)}</div>
        <Field label={bizLabel} error={er.business}><TextInput placeholder={role === 'chef' ? 'e.g. Amaka’s Allergy-Safe Kitchen' : 'Legal name or brand name'} value={f.business} onChange={up('business')} error={er.business} /></Field>
        <Field label="Full name" error={er.name}><TextInput placeholder="Your name" autoComplete="name" value={f.name} onChange={up('name')} error={er.name} /></Field>
        <Field label="Email address" error={er.email}><TextInput type="email" placeholder="name@business.com" autoComplete="email" value={f.email} onChange={up('email')} error={er.email} /></Field>
        <Field label="Phone number" error={er.phone}><TextInput type="tel" placeholder="+234 000 000 0000" autoComplete="tel" value={f.phone} onChange={up('phone')} error={er.phone} /></Field>
        <Banner kind="info" icon="shield" style={{ margin: '6px 0 18px' }}><b>Your details stay private.</b> {role === 'chef' ? 'We check your ID, food-handler certificate and kitchen before you can take bookings.' : role === 'courier' ? 'We check your ID, licence and vehicle papers before your first delivery.' : 'We use them only to verify your business, and we email you the outcome.'}</Banner>
        <button type="submit" className="btn">Submit application</button>
      </form>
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
        <h1 className="d" style={{ margin: '30px 0 8px' }}>Application submitted</h1>
        <p className="muted" style={{ maxWidth: 290 }}>We'll review it within 1 to 2 business days and email <b>{ap?.email}</b> with a temporary password. Nothing else to do for now.</p>
        <div className="card raise" style={{ width: '100%', margin: '24px 0', textAlign: 'left' }}>
          <div className="row between" style={{ padding: 16 }}><div><div className="xs muted">Application reference</div><div className="num" style={{ fontWeight: 700, fontSize: 18, letterSpacing: '.04em', marginTop: 2 }}>{ap?.ref}</div></div><button type="button" className="iconbtn" style={{ boxShadow: 'none', background: 'var(--surface2)' }} onClick={copy} aria-label="Copy reference"><Ic n="copy" s={18} /></button></div>
          <Divider /><div className="row between" style={{ padding: 16 }}><div className="sm muted">Applying as <b style={{ color: 'var(--ink)' }}>{ap?.role}</b>{ap?.business ? ` · ${ap.business}` : ''}</div><Ic n="mail" c="var(--brand2)" /></div>
        </div>
        <button type="button" className="btn" onClick={() => nav.reset('login')}>Done</button>
        <button type="button" className="btn ghost" style={{ marginTop: 6 }} onClick={() => toast(`Confirmation re-sent to ${ap?.email}`)}>Resend confirmation email</button>
      </div>
    </Page>
  );
}

function Login() {
  const nav = useNav(), s = useStore(), [f, setF] = useState({ email: '', pw: '' }), [err, setErr] = useState('');
  const submit = e => { e.preventDefault(); if (!emailOk(f.email)) return setErr('Enter a valid email address.'); if (!f.pw) return setErr('Enter your password.'); const r = A.login(f.email, f.pw); if (r.error) setErr(r.error); };
  const demo = [['Customer', 'samuel@foodverse.app'], ['Restaurant', 'royal@foodverse.app'], ['Courier', 'chuks@foodverse.app'], ['Chef', 'amaka@foodverse.app']];
  return (
    <Page>
      <div className="d" style={{ textAlign: 'center', fontWeight: 800, color: 'var(--brand)', fontSize: 20, margin: '0 0 14px' }}>FoodVerse</div>
      <form className="card raise" onSubmit={submit} noValidate style={{ margin: '0 16px', padding: 16 }}>
        <Art k="salad" h={130} r={16} />
        <h1 className="d" style={{ textAlign: 'center', margin: '18px 0 4px' }}>Welcome back</h1>
        <p className="muted sm" style={{ textAlign: 'center', marginBottom: 16 }}>Log in to your FoodVerse account.</p>
        {err && <Banner kind="danger" role="alert" style={{ marginBottom: 12 }}>{err}</Banner>}
        <Field label="Email address" htmlFor="le"><TextInput id="le" type="email" autoComplete="email" placeholder="name@example.com" value={f.email} onChange={e => { setErr(''); setF({ ...f, email: e.target.value }); }} /></Field>
        <Field label="Password" htmlFor="lp" right={<button type="button" className="link xs" onClick={() => nav.go('forgot')}>Forgot password?</button>}><PasswordInput id="lp" autoComplete="current-password" placeholder="Enter your password" value={f.pw} onChange={e => { setErr(''); setF({ ...f, pw: e.target.value }); }} /></Field>
        <button type="submit" className="btn">Log in</button>
        <div className="xs faint" style={{ textAlign: 'center', marginTop: 12 }}>We detect whether you're a customer, restaurant, courier or chef and take you to the right place.</div>
      </form>
      <div className="pad" style={{ marginTop: 14 }}>
        <div className="tonal" style={{ padding: 12 }}><div className="xs muted" style={{ marginBottom: 8, fontWeight: 600 }}>Demo accounts (password: foodverse)</div><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{demo.map(([l, e]) => <button type="button" key={l} className="pill" style={{ height: 32 }} onClick={() => { setErr(''); setF({ email: e, pw: 'foodverse' }); }}>{l}</button>)}</div></div>
      </div>
      <div className="muted sm" style={{ textAlign: 'center', padding: '16px 0 26px' }}>New here? <button type="button" className="link sm" onClick={() => nav.go('role')}>Sign up</button></div>
    </Page>
  );
}

function Forgot() {
  const nav = useNav(), [email, setEmail] = useState(''), [sent, setSent] = useState(false), [err, setErr] = useState('');
  const submit = e => { e.preventDefault(); if (!emailOk(email)) return setErr('Enter a valid email address.'); A.forgot(email); setSent(true); };
  return (
    <Page title="Reset password" back>
      <div className="pad">
        {!sent ? <form onSubmit={submit} noValidate>
          <p className="muted" style={{ marginBottom: 18 }}>Enter the email you signed up with and we'll send a link to choose a new password.</p>
          <Field label="Email address" error={err}><TextInput type="email" placeholder="name@example.com" value={email} onChange={e => { setErr(''); setEmail(e.target.value); }} error={err} autoFocus /></Field>
          <button type="submit" className="btn">Send reset link</button></form>
          : <div className="col" style={{ alignItems: 'center', textAlign: 'center', gap: 10 }}><SuccessMark s={84} /><h2 className="d" style={{ marginTop: 22 }}>Check your email</h2><p className="muted">If an account exists for <b>{email}</b>, a reset link is on its way. It works for 30 minutes.</p>
            <button type="button" className="btn" style={{ marginTop: 14 }} onClick={() => nav.go('reset')}>Open the reset link</button><button type="button" className="btn ghost" onClick={() => setSent(false)}>Use a different email</button></div>}
      </div>
    </Page>
  );
}
function Reset() {
  const nav = useNav(), s = useStore(), [pw, setPw] = useState(''), [err, setErr] = useState(''), rules = pwRules(pw), ok = rules.every(r => r[1]);
  const submit = e => { e.preventDefault(); if (!ok) return setErr('Choose a password that meets all three rules.'); const r = A.resetPassword(pw); if (r.error) return setErr(r.error); toast('Password updated. Log in with your new password.'); nav.reset('login'); };
  return (
    <Page title="New password" back>
      <form className="pad" onSubmit={submit} noValidate>
        <p className="muted" style={{ marginBottom: 18 }}>Choose a new password for <b>{s.ui.resetEmail || 'your account'}</b>.</p>
        <Field label="New password" error={err}><PasswordInput placeholder="Create a password" value={pw} onChange={e => { setErr(''); setPw(e.target.value); }} autoComplete="new-password" error={err} /></Field>
        <div className="row xs" style={{ gap: 12, flexWrap: 'wrap', margin: '0 0 18px' }}>{rules.map(([t, k]) => <span key={t} className="row" style={{ gap: 4, color: k ? 'var(--ok)' : 'var(--ink3)', fontWeight: 600 }}><Ic n="check" s={13} w={3} />{t}</span>)}</div>
        <button type="submit" className="btn">Update password</button>
      </form>
    </Page>
  );
}

export const AUTH = { root: 'splash', tabs: [], screens: { splash: Splash, onb1: Onb1, onb2: Onb2, role: Role, signup: Signup, partner: Partner, submitted: Submitted, login: Login, forgot: Forgot, reset: Reset } };
export const AUTH_NOTES = {
  splash: ['Brand moment with a progress cue. Moves on by itself after two seconds.'],
  onb1: ['One idea per screen. "Log in" is offered right here for returning users.'],
  onb2: ['<b>Goals are cards</b> with a visible check. Allergens turn orange only when chosen. Your picks carry into signup.'],
  role: ['Four roles with equal weight and one concrete benefit each, including the new Chef role.'],
  signup: ['Live password checklist and field-level errors. Creates a real account and signs you in.'],
  partner: ['One application form for restaurants, couriers and chefs. Each type explains what we verify.'],
  submitted: ['Clock, not a tick, because it is pending. Reference starts with <b>FVP-</b>. Approve it from the studio panel to let that partner log in.'],
  login: ['Role is detected after login. Demo shortcuts fill the form. Wrong password and still-pending applications each get a clear message.'],
  forgot: ['Reset flow: email, confirmation, new password.'],
  reset: ['Same password rules as signup.'],
};
