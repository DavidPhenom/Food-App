/* Money in kobo. Amounts are naira with up to two decimals. Every sum and comparison goes through whole kobo, so 0.1 + 0.2 style drift can never put the books out by a kobo. */
export const kobo = n => { const v = Number(n); return Number.isFinite(v) ? Math.round(v * 100 + (v < 0 ? -1e-7 : 1e-7)) : 0; };
export const r2 = n => kobo(n) / 100;
export const addM = (...xs) => xs.reduce((t, x) => t + kobo(x), 0) / 100;
export const subM = (a, b) => (kobo(a) - kobo(b)) / 100;
export const sameM = (a, b) => kobo(a) === kobo(b);
export const ltM = (a, b) => kobo(a) < kobo(b);
/* money typed or imported: "₦1,525.37" -> 1525.37; NaN for anything with more than two decimals or letters, so a typo is never silently rounded */
export const parseMoney = v => { const t = String(v == null ? '' : v).replace(/[₦,\s]/g, ''); return /^-?\d+(\.\d{1,2})?$/.test(t) ? r2(Number(t)) : NaN; };
export const fmtM = n => { const r = r2(n); return r.toLocaleString('en-NG', { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 }); };
