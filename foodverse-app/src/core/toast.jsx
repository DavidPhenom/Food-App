import React, { useSyncExternalStore } from 'react';
import { Ic } from './icons';

let cur = null, timer = null;
const subs = new Set();
const emit = () => subs.forEach(f => f());
export const toast = (text, kind = 'ok') => { cur = { text, kind, id: Math.random() }; emit(); clearTimeout(timer); timer = setTimeout(() => { cur = null; emit(); }, 2800); };
const sub = f => { subs.add(f); return () => subs.delete(f); };
export function ToastHost() {
  const t = useSyncExternalStore(sub, () => cur);
  if (!t) return null;
  return <div className="toast" role="status" key={t.id} style={t.kind === 'error' ? { background: 'var(--danger)', color: '#fff' } : undefined}><Ic n={t.kind === 'error' ? 'alert' : 'check'} s={18} />{t.text}</div>;
}
