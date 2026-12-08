/* Saved data lives in IndexedDB, which holds hundreds of megabytes, instead of localStorage, which stops at about 5 MB.
   Where IndexedDB is not available (some private windows, some embedded viewers) it falls back to localStorage and the old 5 MB limit. */
let dbp = null;
const open = () => dbp || (dbp = new Promise((res, rej) => {
  try {
    if (typeof indexedDB === 'undefined') return rej(new Error('no indexedDB'));
    const rq = indexedDB.open('foodverse', 1);
    rq.onupgradeneeded = () => { rq.result.createObjectStore('kv'); };
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); rq.onblocked = () => rej(new Error('blocked'));
  } catch (e) { rej(e); }
}));
const run = (mode, fn) => open().then(db => new Promise((res, rej) => { const tx = db.transaction('kv', mode), st = tx.objectStore('kv'), r = fn(st); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('aborted')); }));
export const idbGet = k => run('readonly', st => st.get(k));
export const idbSet = (k, v) => run('readwrite', st => st.put(v, k));
export const idbDel = k => run('readwrite', st => st.delete(k));
/* how much room the browser says it has; null when it will not say */
export const quota = async () => { try { const e = await navigator.storage.estimate(); return e && e.quota ? { quota: e.quota, usage: e.usage || 0 } : null; } catch (e) { return null; } };
export const available = () => { try { return typeof indexedDB !== 'undefined' && localStorage.getItem('fv.noidb') !== '1'; } catch (e) { return false; } };
