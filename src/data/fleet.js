/* Courier welfare and dispatch rules. Welfare reports record what happened to a courier and that someone checked in.
   Numbers are starting values you set. */
export const KINDS = { accident: 'Accident or injury', harassment: 'Harassment or threat', breakdown: 'Vehicle breakdown', area: 'Unsafe area or road', pay: 'Pay or fee problem', other: 'Other' };
export const SEV = { low: 'Low', medium: 'Medium', high: 'High' };
export const STATUS = { open: 'Open', following: 'Following up', closed: 'Closed' };
export const TONE = { open: 'amber', following: 'blue', closed: 'ok' };
export const defFleet = () => ({ n: 0, reports: [], cfg: { maxShiftHours: 10, maxActiveOrders: 2 } });   // starting values
export const fleetOf = s => s.fleet || defFleet();
export const needsCheckin = r => r.sev === 'high' || r.kind === 'accident' || r.kind === 'harassment';
export const stats = F => ({ open: F.reports.filter(r => r.status !== 'closed').length, high: F.reports.filter(r => r.status !== 'closed' && r.sev === 'high').length, noContact: F.reports.filter(r => r.status !== 'closed' && needsCheckin(r) && !r.checkin).length });
