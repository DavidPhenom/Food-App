/* The payment password the person typed, kept in memory only for two minutes so one entry covers a short run of payments. Never saved to disk. */
let pw = '', until = 0;
export const payMem = { set: p => { pw = String(p || ''); until = Date.now() + 120000; }, get: () => (Date.now() < until ? pw : ''), clear: () => { pw = ''; until = 0; } };
