/* Who may choose whether the customer sees their location. Default: nobody. Location sharing during a delivery is on and the courier cannot turn it off.
   Only when an admin grants the choice to a rider, a whole fleet or a zone can that courier switch it off and on. */
export const KINDS = [['rider', 'One rider', 'Rider ID or email'], ['fleet', 'A whole fleet', 'Fleet code, e.g. SWF'], ['zone', 'A zone', 'Zone or area name, e.g. Victoria Island']];
const norm = v => String(v || '').trim().toLowerCase();
export const grantsOf = s => (s.admin && s.admin.locGrants) || [];
/* who = { email, riderId, fleet, zone } */
export const grantFor = (s, who) => grantsOf(s).find(g => (g.kind === 'rider' && [who.email, who.riderId].some(x => x && norm(x) === norm(g.value))) || (g.kind === 'fleet' && who.fleet && norm(who.fleet) === norm(g.value)) || (g.kind === 'zone' && who.zone && norm(who.zone) === norm(g.value))) || null;
export const mayChoose = (s, who) => !!grantFor(s, who);
/* Location is shared unless the courier has been given the choice and has switched it off. */
export const sharing = (s, who, pref) => (mayChoose(s, who) ? pref !== false : true);
