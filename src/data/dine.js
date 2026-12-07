/* Dine-in: seats, bookings, and a timed pre-order. A booking holds seats from its time for the usual stay.
   A restaurant can list named tables (each with its seats and branch); a booking then takes the smallest free table that fits and shows its name. With no tables listed, seats are counted instead: a party of 4 uses 4 seats. A booking not claimed within the hold time becomes a no-show and frees its seats. */
export const DEFAULT = { on: false, seats: 20, stay: 90, hold: 15, maxParty: 10, maxGroup: 0, tables: [], deposit: 0 };
const cleanTables = l => (Array.isArray(l) ? l : []).slice(0, 80).map((x, i) => ({ id: String((x && x.id) || 'T' + (i + 1)).slice(0, 12), name: String((x && x.name) || 'Table ' + (i + 1)).slice(0, 24), seats: Math.max(1, Math.min(30, Math.round(Number(x && x.seats) || 2))), branch: x && x.branch ? String(x.branch).slice(0, 20) : '' }));
export const cfgOf = v => { const c = { ...DEFAULT, ...(v || {}) }; c.tables = cleanTables(c.tables); c.deposit = Math.max(0, Math.min(50000, Math.round(Number(c.deposit) || 0))); { const n = Math.round(Number(c.seats)); c.seats = Number.isFinite(n) ? n : DEFAULT.seats; } c.maxGroup = Math.max(0, Math.round(Number(c.maxGroup) || 0)); return c; };
export const tableSeats = cfg => (cfg.tables || []).reduce((n, x) => n + x.seats, 0);
/* The one place the booking settings are checked, used by the app and the server. Declared seats are the limit: tables, groups and the largest party must all fit inside it. */
export const checkCfg = v => {
  const c = cfgOf(v), ts = tableSeats(c), big = biggest(c);
  if (!Number.isInteger(c.seats) || c.seats < 1 || c.seats > 500) return 'Seats must be a whole number from 1 to 500.';
  if (c.stay < 30 || c.stay > 240) return 'Stay time is 30 to 240 minutes.';
  if (c.hold < 5 || c.hold > 60) return 'Hold time is 5 to 60 minutes.';
  if (c.tables.length && ts > c.seats) return `Your tables seat ${ts}, but you declared ${c.seats} seats. Remove ${ts - c.seats} seat${ts - c.seats > 1 ? 's' : ''} from the tables or raise the seats number.`;
  if (c.tables.length && new Set(c.tables.map(x => x.name.trim().toLowerCase())).size !== c.tables.length) return 'Two tables have the same name.';
  if (!(c.maxParty >= 1)) return 'The largest group must be at least 1.';
  if (c.maxParty > c.seats) return `The largest group (${c.maxParty}) cannot be more than your ${c.seats} seats.`;
  if (c.tables.length && c.maxParty > big) return `Your biggest table seats ${big}, so the largest group booked online cannot be ${c.maxParty}. Add a bigger table or lower it.`;
  if (c.maxGroup && (c.maxGroup <= c.maxParty || c.maxGroup > c.seats)) return `Groups by request must be more than ${c.maxParty} and no more than your ${c.seats} seats, or 0 for none.`;
  if (c.deposit > 50000) return 'Deposit is up to ₦50,000 per guest.';
  return '';
};
/* Bigger groups are not turned away by a phone number nobody has been given: they send a request in the app and the restaurant says yes or no. */
export const isGroup = (cfg, party) => cfg.maxGroup > 0 && party > cfg.maxParty && party <= cfg.maxGroup;
export const groupProblem = (cfg, party) => (!cfg.on ? 'This restaurant does not take table bookings.' : !isGroup(cfg, party) ? (cfg.maxGroup > 0 ? `Group requests are for ${cfg.maxParty + 1} to ${cfg.maxGroup} people.` : 'This restaurant does not take group requests.') : '');
export const canRequest = (cfg, party) => !groupProblem(cfg, party);
export const DEPOSIT_REFUND_HOURS = 2;   // cancelled at least this long before the booking time: the deposit is returned in full; later or no-show: the restaurant keeps it
export const depositFor = (cfg, party) => (cfg.deposit > 0 ? cfg.deposit * Math.max(1, Number(party) || 1) : 0);
export const refundable = (b, now) => b.at - now >= DEPOSIT_REFUND_HOURS * 36e5;
export const branchesOf = cfg => [...new Set((cfg.tables || []).map(x => x.branch || ''))];
const busy = (bookings, at, cfg, tableId, skip) => (bookings || []).some(b => live(b) && b.id !== skip && b.table === tableId && b.at < at + cfg.stay * 60000 && endOf(b, cfg) > at);
/* the smallest free table that fits the party (and is at the chosen branch). null when none is free. Without tables: { id: null }. */
export const assign = (bookings, at, cfg, party, branch, skip) => {
  if (!cfg.tables.length) return free(bookings, at, cfg, skip) >= party ? { id: null, name: '', branch: '' } : null;
  const ok = cfg.tables.filter(x => x.seats >= party && (!branch || x.branch === branch) && !busy(bookings, at, cfg, x.id, skip)).sort((a, b) => a.seats - b.seats);
  return ok[0] || null;
};
export const fits = (bookings, at, cfg, party, branch, skip) => !!assign(bookings, at, cfg, party, branch, skip);
export const biggest = cfg => (cfg.tables.length ? Math.max(...cfg.tables.map(x => x.seats)) : cfg.seats);
export const live = b => b && (b.status === 'booked' || b.status === 'seated');
export const isReq = b => !!b && b.status === 'request';
export const endOf = (b, cfg) => (b.until != null ? b.until : b.at + cfg.stay * 60000);
/* seats in use at a moment */
export const used = (bookings, at, cfg, skip) => (bookings || []).filter(b => live(b) && b.id !== skip && b.at < at + cfg.stay * 60000 && endOf(b, cfg) > at).reduce((n, b) => n + b.party, 0);
export const free = (bookings, at, cfg, skip) => Math.max(0, cfg.seats - used(bookings, at, cfg, skip));
export const problem = (cfg, bookings, party, at, branch) => {
  if (!cfg.on) return 'This restaurant does not take table bookings.';
  if (!Number.isInteger(party) || party < 1) return 'How many people?';
  if (party > Math.min(cfg.maxParty, biggest(cfg))) return cfg.maxGroup && party <= cfg.maxGroup ? `Groups of more than ${cfg.maxParty} are confirmed by the restaurant. Send a group request instead.` : `Online bookings are up to ${Math.min(cfg.maxParty, biggest(cfg))} people.`;
  if (!fits(bookings, at, cfg, party, branch)) return cfg.tables.length ? 'No table for that many people is free at that time. Try another time.' : 'Not enough free seats at that time. Try another time.';
  return '';
};
/* customers with 3 no-shows in 60 days cannot book until the oldest drops off */
export const blocked = (bookings, custId, now) => (bookings || []).filter(b => b.custId === custId && b.status === 'noshow' && now - b.at < 60 * 864e5).length >= 3;
