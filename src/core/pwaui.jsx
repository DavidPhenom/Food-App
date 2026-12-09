import React from 'react';
import { usePwa, applyUpdate, promptInstall, isIOS } from './pwa';

/* Banners that sit inside the phone frame: no signal, and "new version ready". Plain markup so ui.jsx can import this safely. */
export function PwaBar() {
  const p = usePwa();
  return (<>
    {!p.online && <div role="status" data-testid="offline-bar" style={{ position: 'absolute', left: 12, right: 12, top: 50, zIndex: 60, background: 'var(--ink, #1c1c1c)', color: 'var(--bg, #fff)', borderRadius: 14, padding: '8px 12px', fontSize: 13, fontWeight: 600, textAlign: 'center', boxShadow: '0 6px 18px rgba(0,0,0,.25)' }}>You are offline. You can still look around; orders and payments need a connection.</div>}
    {p.waiting && <div role="status" data-testid="update-bar" style={{ position: 'absolute', left: 12, right: 12, bottom: 96, zIndex: 60, display: 'flex', alignItems: 'center', gap: 10, background: 'var(--brand2, #0B6B47)', color: '#fff', borderRadius: 16, padding: '10px 12px', fontSize: 13.5, boxShadow: '0 8px 22px rgba(0,0,0,.28)' }}>
      <span style={{ flex: 1, fontWeight: 600 }}>A new version of FoodVerse is ready.</span>
      <button type="button" data-testid="update-reload" onClick={applyUpdate} style={{ background: '#fff', color: 'var(--brand2, #0B6B47)', border: 0, borderRadius: 10, padding: '7px 12px', fontWeight: 700 }}>Reload</button>
    </div>}
  </>);
}

/* "Add to home screen" card. Shown only where it can work: a browser that offers install, or iPhone/iPad Safari (manual steps). Hidden once installed. */
export function InstallCard() {
  const p = usePwa();
  if (p.standalone) return null;
  if (p.canInstall) return (
    <div className="card row" style={{ padding: 14, gap: 12 }} data-testid="install-card">
      <img src="icon-192.png" alt="" width="44" height="44" style={{ borderRadius: 12, flex: 'none' }} />
      <div className="grow"><b>Install FoodVerse</b><div className="xs muted">Opens like an app, starts faster, and works with no signal.</div></div>
      <button type="button" className="btn sm" style={{ width: 'auto' }} data-testid="install-btn" onClick={promptInstall}>Install</button>
    </div>);
  if (isIOS() && p.supported) return (
    <div className="card row" style={{ padding: 14, gap: 12 }} data-testid="install-card-ios">
      <img src="icon-192.png" alt="" width="44" height="44" style={{ borderRadius: 12, flex: 'none' }} />
      <div className="grow"><b>Add to your home screen</b><div className="xs muted">Tap the Share button in Safari, then "Add to Home Screen".</div></div>
    </div>);
  return null;
}
