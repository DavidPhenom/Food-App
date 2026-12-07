/* the rate card is handed in by the plans store at start-up, so this file imports nothing and cannot form an import loop */
let A = null; export const bindA = a => { A = a; };
/* Where one day of a plan is delivered and what that costs. A day with no address of its own follows the main booking and is left alone. */
export const dayDrop = (s, chef, h, d) => {
  if (!h || h.mode !== 'online' || !d || !d.addressId) return {};
  const list = (s.user && s.user.addresses) || [], main = h.addressId || (list[0] || {}).id; if (d.addressId === main) return {};
  const addr = list.find(a => a.id === d.addressId); if (!addr || !chef) return {};
  if (!A || !A.rateCard) return {};
  const hc = A.rateCard.charge(chef, addr, { time: d.time, portions: d.portions, area: addr.line });
  return { addressId: addr.id, area: addr.line.split(',')[1]?.trim() || 'Lagos', dropLine: addr.line, dropKm: hc.km == null ? null : hc.km, ...(hc.dropGeo ? { dropGeo: hc.dropGeo } : {}), logisticsFixed: hc.amt, recipient: addr.forName ? { name: addr.forName, phone: addr.forPhone || '' } : null };
};
export const addrName = (s, id) => { const a = ((s.user && s.user.addresses) || []).find(x => x.id === id); return a ? a.label + (a.forName ? ' (for ' + a.forName + ')' : '') : ''; };
