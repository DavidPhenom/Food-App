import { useSyncExternalStore } from 'react';

/* One shared clock for screens that show "5 min ago" or a countdown. It runs only while such a screen is open,
   and it re-renders only those screens, not the whole app. */
let n = 0, tm = null;
const subs = new Set();
const sub = f => { subs.add(f); if (!tm) tm = setInterval(() => { n++; subs.forEach(g => g()); }, 1000); return () => { subs.delete(f); if (!subs.size && tm) { clearInterval(tm); tm = null; } }; };
export const useNow = () => useSyncExternalStore(sub, () => n);
