import React, { useState } from 'react';
import { A } from '../store';

/* The one place staff sign in: your-address/admin. It talks to the server (password, then the two-step code), never to demo accounts. */
export function isAdminPage() { try { const p = window.location.pathname.replace(/\/+$/, ''); return p.endsWith('/admin') || /^#\/?admin$/.test(window.location.hash) || /[?&]admin(=|&|$)/.test(window.location.search); } catch (e) { return false; } }

export function AdminSignIn() {
  const [em, setEm] = useState(''), [pw, setPw] = useState(''), [code, setCode] = useState(''), [ticket, setTicket] = useState(null), [er, setEr] = useState(''), [busy, setBusy] = useState(false), [fp, setFp] = useState(false);
  const go = async e => { e && e.preventDefault(); if (busy) return; setBusy(true); setEr('');
    const r = await A.acct.adminSignIn(em, pw, ticket ? { ticket, code } : null); setBusy(false);
    if (r.mfa) { setTicket(r.ticket); setCode(''); return; } if (r.error) { setEr(r.error); if (r.restart) { setTicket(null); setPw(''); } return; }
    try { window.history.replaceState(null, '', window.location.pathname.replace(/\/admin\/?$/, '/') + window.location.search.replace(/[?&]admin(=[^&]*)?/, '')); } catch (x) { /* the address stays; the console still opens */ } };
  const forgot = async () => { if (!em) return setEr('Enter your work email first.'); await A.acct.forgot(em); setFp(true); };
  const box = { width: '100%', maxWidth: 380, margin: '0 auto', padding: 28, borderRadius: 18, background: 'var(--card, #fff)', color: 'var(--ink, #14211B)', boxShadow: '0 10px 40px rgba(0,0,0,.12)', display: 'grid', gap: 14 }, inp = { width: '100%', height: 46, borderRadius: 10, border: '1px solid var(--line, #cfd8d3)', padding: '0 12px', font: 'inherit', background: 'transparent', color: 'inherit', boxSizing: 'border-box' };
  return (<main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 16, background: 'var(--page-bg, #F4F7F5)' }}>
    <form style={box} onSubmit={go} aria-label="Staff sign in">
      <div><div style={{ fontWeight: 800, fontSize: 22 }}>FoodVerse staff</div><div style={{ opacity: .7, fontSize: 14 }}>Sign in to the admin console. Only people given an admin account can enter.</div></div>
      {er && <div role="alert" style={{ background: '#FDECEA', color: '#8A1C12', padding: '10px 12px', borderRadius: 10, fontSize: 14 }}>{er}</div>}
      {fp && <div role="status" style={{ background: '#E8F5EC', color: '#14532D', padding: '10px 12px', borderRadius: 10, fontSize: 14 }}>If that email has an account, a link to choose a new password is on its way.</div>}
      {!ticket ? <>
        <label style={{ display: 'grid', gap: 6, fontSize: 14 }}>Work email<input style={inp} type="email" autoComplete="username" value={em} onChange={e => setEm(e.target.value)} aria-label="Work email" required /></label>
        <label style={{ display: 'grid', gap: 6, fontSize: 14 }}>Password<input style={inp} type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} aria-label="Password" required /></label>
      </> : <label style={{ display: 'grid', gap: 6, fontSize: 14 }}>Code from your authenticator app<input style={{ ...inp, letterSpacing: '.2em' }} inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={e => setCode(e.target.value)} aria-label="Two-step code" required /><span style={{ opacity: .65, fontSize: 12 }}>Lost your phone? Type one of your recovery codes instead.</span></label>}
      <button type="submit" disabled={busy} style={{ height: 48, borderRadius: 12, border: 0, background: 'var(--brand, #1F7A4D)', color: '#fff', font: '700 16px system-ui', cursor: 'pointer' }}>{busy ? 'Checking…' : ticket ? 'Verify and enter' : 'Sign in'}</button>
      {!ticket ? <button type="button" onClick={forgot} style={{ background: 'none', border: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit', opacity: .8 }}>Forgot your password?</button> : <button type="button" onClick={() => { setTicket(null); setCode(''); }} style={{ background: 'none', border: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit', opacity: .8 }}>Start again</button>}
      <div style={{ opacity: .6, fontSize: 12 }}>Every sign-in is recorded. Sessions end after a short idle time.</div>
    </form></main>);
}
