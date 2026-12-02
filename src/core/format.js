/* Prices are always charged in naira. Customers may choose to see an estimate in another currency at the rate FoodVerse sets. */
export const DISPLAY = { code: 'NGN', rate: 1, sym: '₦' };
export const CURRENCIES = { NGN: ['₦', 'Naira'], USD: ['$', 'US dollar'], GBP: ['£', 'Pound'], EUR: ['€', 'Euro'] };
export const setDisplay = (code, rates) => { const r = code !== 'NGN' && rates && rates[code] > 0 ? 1 / rates[code] : 1; Object.assign(DISPLAY, r === 1 ? { code: 'NGN', rate: 1, sym: '₦' } : { code, rate: r, sym: CURRENCIES[code][0] }); };
export const VAT = { pct: 7.5 };
export const vatIn = fee => Math.round((Number(fee) || 0) * VAT.pct / (100 + VAT.pct));
export const naira = n => { const v = Number(n) || 0; return DISPLAY.code === 'NGN' ? '₦' + (r => r.toLocaleString('en-NG', { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 }))(+Number(v).toFixed(2)) : '≈ ' + DISPLAY.sym + (v * DISPLAY.rate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAYS = DAY;
const p2 = n => String(n).padStart(2, '0');
export const isoDay = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const addDays = (n, from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() + n); return d; };
export const parseDay = s => new Date(s + 'T12:00:00');
export const fmtDate = s => { const d = parseDay(s); return `${DAY[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`; };
export const fmtDateLong = s => { const d = parseDay(s); return `${DAY[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
export const fmtTime = t => { const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${p2(m)} ${h < 12 ? 'AM' : 'PM'}`; };
export const serviceTs = (date, time) => new Date(`${date}T${time}:00`).getTime();
export const clock = ts => { const d = new Date(ts); return fmtTime(`${p2(d.getHours())}:${p2(d.getMinutes())}`); };
export const ago = (ts, now = Date.now()) => {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 45) return 'Just now'; if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 172800) return 'Yesterday'; return `${DAY[new Date(ts).getDay()]} ${new Date(ts).getDate()} ${MON[new Date(ts).getMonth()]}`;
};
export const countdown = ms => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h ${p2(m)}m` : `${p2(m)}:${p2(s % 60)}`; };
export const uid = (p = '', n = 5) => p + Math.random().toString(36).slice(2, 2 + n).toUpperCase();
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const luhn = num => { const d = String(num).replace(/\D/g, ''); if (d.length < 13) return false; let s = 0, alt = false; for (let i = d.length - 1; i >= 0; i--) { let n = +d[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } s += n; alt = !alt; } return s % 10 === 0; };
export const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e).trim());
export const canon = o => Array.isArray(o) ? '[' + o.map(canon).join(',') + ']' : o && typeof o === 'object' ? '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + canon(o[k])).join(',') + '}' : JSON.stringify(o);

export const BANKS_NG = ['Access Bank', 'Citibank Nigeria', 'Ecobank Nigeria', 'Fidelity Bank', 'First Bank of Nigeria', 'First City Monument Bank (FCMB)', 'Globus Bank', 'Guaranty Trust Bank (GTBank)', 'Heritage Bank', 'Keystone Bank', 'Kuda Bank', 'Moniepoint MFB', 'OPay', 'PalmPay', 'Polaris Bank', 'Providus Bank', 'Stanbic IBTC Bank', 'Standard Chartered Bank', 'Sterling Bank', 'SunTrust Bank', 'TAJBank', 'Titan Trust Bank', 'Union Bank of Nigeria', 'United Bank for Africa (UBA)', 'Unity Bank', 'Wema Bank', 'Zenith Bank'];

/* CBN bank codes for the banks offered when adding a payout account. A bank not listed here cannot be paid out from the live server until its code is added. */
export const BANK_CODE = { 'Access Bank': '044', 'GTBank': '058', 'Guaranty Trust Bank (GTBank)': '058', 'Zenith Bank': '057', 'First Bank': '011', 'First Bank of Nigeria': '011', 'UBA': '033', 'Opay': '999992', 'OPay': '999992', 'Kuda': '50211', 'Kuda Bank': '50211', 'Moniepoint': '50515', 'Moniepoint MFB': '50515', 'Wema Bank': '035', 'Sterling Bank': '232', 'Fidelity Bank': '070', 'Union Bank': '032', 'PalmPay': '999991', 'Polaris Bank': '076', 'Stanbic IBTC Bank': '221', 'Citibank Nigeria': '023', 'Ecobank Nigeria': '050', 'First City Monument Bank (FCMB)': '214', 'Globus Bank': '00103', 'Heritage Bank': '030', 'Keystone Bank': '082', 'Providus Bank': '101', 'Standard Chartered Bank': '068', 'SunTrust Bank': '100', 'TAJBank': '000026', 'Titan Trust Bank': '000025', 'Union Bank of Nigeria': '032', 'United Bank for Africa (UBA)': '033', 'Unity Bank': '215' };

/* 1 order, 2 orders: pl(n, 'order') or pl(n, 'batch', 'batches') */
export const pl = (n, one, many) => (n === 1 ? one : many || one + 's');
