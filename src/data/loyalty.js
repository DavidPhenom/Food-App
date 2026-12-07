/* Loyalty points. The scheme is an admin's choice and is OFF until an admin switches it on. Nothing here is a legal figure.
   Points are earned on the food subtotal of delivered orders (not fees or tips), expire after a number of days, and are redeemed into the customer's FoodVerse wallet.
   The same rules run in the app and on the server, so the two always agree. */
export const defCfg = () => ({ on: false, earnPer: 100, redeemValue: 1, minRedeem: 500, expiryDays: 365, tiers: [['Bronze', 0], ['Silver', 1000], ['Gold', 3000]] });
export const cfgOf = c => ({ ...defCfg(), ...(c || {}) });
export function checkCfg(c) {
  const e = []; if (!(c.earnPer >= 10 && c.earnPer <= 10000)) e.push('Spend per point must be ₦10 to ₦10,000.'); if (!(c.redeemValue > 0 && c.redeemValue <= 5)) e.push('A point must be worth more than ₦0 and no more than ₦5.');
  if (!(c.minRedeem >= 100 && c.minRedeem <= 100000)) e.push('Smallest redemption must be 100 to 100,000 points.'); if (!(c.expiryDays >= 30 && c.expiryDays <= 1095)) e.push('Points must last 30 to 1,095 days.');
  const t = c.tiers; if (!Array.isArray(t) || t.length < 1 || t.length > 6) e.push('Use 1 to 6 tiers.'); else { if (t[0][1] !== 0) e.push('The first tier must start at 0 points.'); for (let i = 0; i < t.length; i++) { if (!String(t[i][0] || '').trim() || String(t[i][0]).length > 20) e.push('Each tier needs a name of up to 20 characters.'); if (i && !(t[i][1] > t[i - 1][1])) e.push('Tier points must go up.'); } }
  /* the value of all the points earned per ₦ spent must never be more than 10% back, so the scheme cannot cost more than it earns */
  if (c.redeemValue / c.earnPer > 0.1) e.push('That gives back more than 10% of spend. Lower the point value or raise the spend per point.'); return e;
}
const day = 864e5;
const subOf = o => Math.max(0, Number(o.sub != null ? o.sub : o.total) || 0);
export const pointsFor = (cfg, o) => Math.floor(subOf(o) / cfg.earnPer);
const mine = o => o.status === 'delivered' && !o.refunded;
/* earned: points from delivered orders; live: those not yet expired; lifetime: all time (decides the tier) */
export function earned(cfg, orders, now = Date.now()) {
  const os = orders.filter(mine), lifetime = os.reduce((t, o) => t + pointsFor(cfg, o), 0), live = os.filter(o => (o.tDone || o.t0 || now) >= now - cfg.expiryDays * day).reduce((t, o) => t + pointsFor(cfg, o), 0);
  const soon = os.filter(o => { const t = (o.tDone || o.t0 || now) + cfg.expiryDays * day; return t >= now && t <= now + 30 * day; }).reduce((t, o) => t + pointsFor(cfg, o), 0);
  return { lifetime, live, soon };
}
export const balance = (cfg, orders, redeemed = 0, now = Date.now()) => Math.max(0, earned(cfg, orders, now).live - redeemed);
export const tierOf = (cfg, lifetime) => { let t = cfg.tiers[0]; for (const x of cfg.tiers) if (lifetime >= x[1]) t = x; const i = cfg.tiers.indexOf(t), nx = cfg.tiers[i + 1] || null; return { name: t[0], next: nx ? { name: nx[0], need: nx[1] - lifetime } : null }; };
export const valueOf = (cfg, pts) => Math.floor(pts * cfg.redeemValue);
export function redeemCheck(cfg, bal, pts) { if (!cfg.on) return 'The rewards scheme is not switched on.'; if (!Number.isInteger(pts) || pts <= 0) return 'Enter a whole number of points.'; if (pts < cfg.minRedeem) return 'The smallest redemption is ' + cfg.minRedeem + ' points.'; if (pts > bal) return 'You have ' + bal + ' points.'; return ''; }
