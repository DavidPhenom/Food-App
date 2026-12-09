/* Verification and Document engine. Pure functions only: nothing here touches the store or the screen.
   One engine, many requirement templates. Nothing in this file states a law: every item carries a `basis`
   ('policy' = FoodVerse's own rule, 'guidance' = regulator guidance, 'confirm' = check with the authority or your adviser)
   and the `authority` that would confirm it. Starting values are placeholders for the business to set. */

export const STATUS = {
  none: 'Not submitted', review: 'Under review', info: 'More information required', verified: 'Verified',
  rejected: 'Rejected', expired: 'Expired', waived: 'Waived with reason',
};
export const STATUS_TONE = { none: 'grey', review: 'blue', info: 'amber', verified: 'ok', rejected: 'red', expired: 'red', waived: 'amber' };
export const METHODS = [['manual', 'Checked by a person'], ['lookup', 'Official register looked up by a person'], ['issuer', 'Confirmed with the issuer'], ['partner', 'Confirmed through a partner service']];
export const LEVELS = { core: 'Core', conditional: 'Conditional', optional: 'Optional', risk: 'Risk-based' };
export const CLASSES = { general: 'General', identity: 'Identity', financial: 'Financial', health: 'Health', legal: 'Legal' };

/* What may happen next from each status (the transition table). `by` is the permission needed. */
export const TRANSITIONS = {
  none: [['review', 'docs']],
  review: [['verified', 'docs'], ['rejected', 'docs'], ['info', 'docs']],
  info: [['review', 'docs'], ['rejected', 'docs']],
  verified: [['review', 'docs'], ['expired', 'system']],
  rejected: [['review', 'docs']],
  expired: [['review', 'docs']],
  waived: [['review', 'docs']],
};
export const canMove = (from, to) => (TRANSITIONS[from || 'none'] || []).some(t => t[0] === to) || to === 'waived';

/* Things FoodVerse must never ask for. The upload form checks every label and note against these. */
export const NEVER = [
  { id: 'bvn', words: ['bvn', 'bank verification number'], why: 'Customer BVN is not collected as routine.' },
  { id: 'nin-cust', words: ['customer nin'], why: 'Customer NIN is not collected as routine.' },
  { id: 'statement', words: ['bank statement'], why: 'Bank statements are not collected as routine.' },
  { id: 'pin', words: ['card pin', 'debit card pin', 'atm pin', ' pin '], why: 'A card PIN must never be requested.' },
  { id: 'otp', words: ['otp', 'one time password', 'one-time password'], why: 'A transaction OTP must never be requested.' },
  { id: 'login', words: ['bank login', 'online banking password', 'internet banking password'], why: 'Bank login details must never be requested.' },
  { id: 'card', words: ['card number', 'full card', 'cvv', 'cvc'], why: 'Full card details are never stored here. Use the payment provider.' },
  { id: 'family', words: ['family document', 'spouse', 'relative id'], why: 'Unrelated family documents are not collected.' },
  { id: 'medical-detail', words: ['test result', 'lab result', 'medical history', 'blood group', 'genotype', 'hiv', 'diagnosis'], why: 'Only the fitness decision, issuer and dates are kept for food-handler medicals.' },
];
export const neverCollect = (...texts) => {
  const t = ' ' + texts.filter(Boolean).join(' ').toLowerCase().replace(/[^a-z0-9 -]/g, ' ') + ' ';
  const hit = NEVER.find(n => n.words.some(w => t.includes(w.includes(' ') || w.startsWith(' ') ? w : ' ' + w + ' ') || (w.length > 4 && t.includes(w))));
  return hit ? hit.why : null;
};

/* ---------- requirement templates ---------- */
const R = (id, label, level, o = {}) => ({ id, label, level, cond: '', basis: 'policy', authority: '', expires: false, method: 'manual', access: 'general', ...o });
const IDENT = { access: 'identity' }, FIN = { access: 'financial' }, LEG = { access: 'legal' }, HEALTH = { access: 'health', expires: true, method: 'issuer', basis: 'guidance', authority: 'NAFDAC / issuing facility' };
const CAC = { authority: 'CAC', method: 'lookup', basis: 'confirm', access: 'legal' };
const TAXID = { authority: 'Tax authority', basis: 'confirm', access: 'financial', cond: 'Where applicable. The Tax ID system changed in 2026: confirm the current rules with your tax adviser.' };

const BUSINESS = [
  R('cac', 'CAC certificate or business name registration', 'core', CAC),
  R('cacx', 'CAC status report or certified extract', 'core', CAC),
  R('ownid', "Owner's or director's government ID", 'core', IDENT),
  R('bo', 'Beneficial ownership information', 'risk', { ...LEG, cond: 'When risk or the size of the relationship justifies it.' }),
  R('auth', 'Authorisation letter for a representative', 'conditional', { ...LEG, cond: 'If someone other than the owner applies.' }),
  R('tax', 'Tax ID', 'core', TAXID),
  R('addr', 'Business address evidence', 'core', { cond: 'Utility bill, tenancy agreement or similar.', access: 'general' }),
  R('bank', 'Bank account verification', 'core', { ...FIN, method: 'partner', cond: 'Prefer account-name verification through the payment partner. Never ask for bank login details.' }),
];
const PREMISES = [
  R('permit', 'Food premises registration or operating permit', 'core', { expires: true, basis: 'confirm', authority: 'State or local health authority', cond: 'Check which permit applies to this business type and place.' }),
  R('insp', 'Premises hygiene inspection record', 'core', { expires: true, basis: 'guidance', authority: 'NAFDAC / state authority / FoodVerse inspector' }),
  R('fumig', 'Fumigation or pest control certificate', 'core', { expires: true, basis: 'guidance', authority: 'LASEPA (Lagos) / state authority', cond: 'A Lagos checklist lists this. Not every item applies to every business.' }),
  R('water', 'Water quality analysis', 'conditional', { expires: true, basis: 'guidance', authority: 'LASEPA (Lagos) / state authority', cond: 'Where the premises uses its own water source.' }),
  R('fire', 'Fire safety evidence', 'conditional', { expires: true, basis: 'confirm', authority: 'State fire service', cond: 'Where applicable.' }),
  R('foodsafe', 'Food safety and hygiene policy', 'core', { basis: 'guidance', authority: 'NAFDAC guidance' }),
  R('handlers', 'Food-handler fitness records for kitchen staff', 'core', HEALTH),
  R('training', 'Food hygiene training records', 'core', { basis: 'guidance', authority: 'NAFDAC guidance', expires: true }),
  R('haccp', 'HACCP-based food safety plan', 'conditional', { basis: 'guidance', authority: 'NAFDAC guidance', cond: 'Depends on business size and activity.' }),
  R('nafdac', 'NAFDAC registration or listing for packaged products', 'conditional', { basis: 'confirm', authority: 'NAFDAC', method: 'lookup', expires: true, cond: 'Only for pre-packaged or manufactured products. Freshly prepared meals need an assessment, not automatic registration.' }),
];
const AGREE = (id, label) => R(id, label, 'core', { ...LEG, cond: 'Acceptance is recorded in Legal and agreements.' });

export const TEMPLATES = {
  customer: { label: 'Customer', activation: 'Contact verified', reqs: [
    R('phone', 'Mobile number verified by one-time code', 'core', { method: 'partner', cond: 'Verify through the messaging service. The code itself is never stored.' }),
    R('email', 'Email address verified', 'core', { method: 'partner' }),
    R('caddr', 'Delivery address', 'core'),
    R('cid', 'Government ID', 'conditional', { ...IDENT, cond: 'Only when there is a justified purpose, such as an age-restricted item or a high-value account.' }),
    R('dob', 'Date of birth or age check', 'conditional', { ...IDENT, cond: 'Only when the order needs it.' }),
    R('photo', 'Profile photograph', 'optional'),
  ] },
  courier: { label: 'Courier', activation: 'Identity, the right licence for the vehicle, vehicle papers or owner permission, insurance and safety acknowledgement', reqs: [
    R('nin', 'National ID card or NIN slip', 'core', IDENT),
    R('id2', 'Second official ID (passport, driving licence or other accepted ID)', 'core', IDENT),
    R('selfie', 'Live selfie matched to the ID', 'core', { ...IDENT, method: 'manual' }),
    R('ph', 'Recent passport photograph', 'core', IDENT),
    R('caddr', 'Residential address', 'core'),
    R('emer', 'Emergency contact', 'core'),
    R('proof', 'Proof of residential address', 'conditional', { cond: 'If the address cannot be confirmed another way.' }),
    R('guar', 'Guarantor details', 'optional', { cond: 'Risk-based only.' }),
    R('police', 'Police clearance or background check', 'risk', { cond: 'Not a universal requirement. Use for higher-risk cases.', access: 'identity' }),
    R('dl', 'Driving licence of the right class', 'core', { ...IDENT, expires: true, method: 'lookup', basis: 'confirm', authority: 'FRSC', cond: 'Motorcycle, car or van only. Bicycle and on-foot couriers do not need one.', modes: ['moto', 'car'] }),
    R('veh', 'Vehicle registration and vehicle licence', 'core', { expires: true, basis: 'confirm', authority: 'State vehicle licensing authority', modes: ['moto', 'car'] }),
    R('own', 'Proof of ownership, or the owner’s authorisation letter', 'core', { cond: 'Authorisation letter if the vehicle is not the rider’s own.', modes: ['moto', 'car'] }),
    R('ins', 'Vehicle insurance suitable for delivery use', 'core', { expires: true, method: 'issuer', basis: 'confirm', authority: 'Insurer', modes: ['moto', 'car'] }),
    R('road', 'Roadworthiness certificate', 'conditional', { expires: true, basis: 'confirm', authority: 'State authority', cond: 'Where applicable.', modes: ['moto', 'car'] }),
    R('permitc', 'Local commercial transport permit', 'conditional', { expires: true, basis: 'confirm', authority: 'State or local authority', cond: 'Depends on place and vehicle.', modes: ['moto', 'car'] }),
    R('safety', 'Rider safety training record and equipment checklist', 'core', { cond: 'Helmet and thermal bag checks included for motorbike and bicycle.' }),
    AGREE('agrc', 'Signed courier agreement'),
    AGREE('privc', 'Privacy notice acknowledged'),
    R('bankc', 'Bank account verification', 'core', { ...FIN, method: 'partner' }),
  ] },
  restaurant: { label: 'Restaurant', activation: 'Business identity, premises and food safety checks, bank verification', reqs: [...BUSINESS, ...PREMISES, R('menu', 'Menu with ingredients and allergen information', 'core', { basis: 'policy', cond: 'Every dish needs its allergens declared.' }), AGREE('agrm', 'Signed merchant and settlement agreement')] },
  chef: { label: 'Chef', activation: 'Identity, food-handler fitness and restaurant link', reqs: [
    R('id', 'Government ID', 'core', IDENT),
    R('cph', 'Passport photograph', 'core', IDENT),
    R('food', 'Food-handler fitness record', 'core', HEALTH),
    R('hyg', 'Food hygiene training certificate', 'core', { basis: 'guidance', authority: 'NAFDAC guidance', expires: true }),
    R('allergen', 'Allergen-handling training record', 'core', { expires: true }),
    R('kitchen', 'Kitchen inspection', 'conditional', { expires: true, cond: 'Required if the chef cooks in their own kitchen.' }),
    R('link', 'Link to an approved restaurant, or independent food-business onboarding', 'core', { cond: 'A chef under an approved restaurant does not need a separate CAC document. An independent chef follows the restaurant list.' }),
    R('haccpt', 'HACCP training certificate', 'conditional', { cond: 'Depends on the role.' }),
    R('qual', 'Culinary qualification or portfolio', 'optional'),
    AGREE('agrch', 'Chef code of conduct signed'),
  ] },
  caterer: { label: 'Caterer', activation: 'Business, premises, food-handler records and capacity', reqs: [...BUSINESS, ...PREMISES.filter(r => r.id !== 'nafdac'),
    R('capacity', 'Preparation capacity statement', 'core'), R('equip', 'Equipment inventory', 'core'), R('transport', 'Food transport plan with temperature control', 'core'),
    R('staffreg', 'Staff and chef register', 'core'), R('cancelp', 'Cancellation and refund policy', 'core', LEG),
    R('liab', 'Public or product liability insurance', 'conditional', { expires: true, method: 'issuer', authority: 'Insurer', basis: 'confirm' }),
    R('venue', 'Event venue approval', 'conditional', { cond: 'Per event, where the venue requires it.' }),
    R('nafdac', 'NAFDAC registration for packaged products', 'conditional', { basis: 'confirm', authority: 'NAFDAC', method: 'lookup', expires: true }),
    AGREE('agrk', 'Signed catering agreement')] },
  partner: { label: 'Business partner', activation: 'Legal identity, authorised representative and signed agreement', reqs: [
    R('cac', 'CAC registration (or ID for an individual)', 'core', CAC),
    R('cacx', 'CAC status report or certified extract', 'core', CAC),
    R('tax', 'Tax ID', 'conditional', TAXID),
    R('profile', 'Company profile', 'core'),
    R('own', 'Directors and ownership information', 'core', LEG),
    R('rep', "Authorised representative's ID", 'core', IDENT),
    R('res', 'Board resolution or authorisation letter', 'core', LEG),
    R('addr', 'Business address evidence', 'core'),
    R('bank', 'Bank account verification', 'core', { ...FIN, method: 'partner' }),
    R('agr', 'Signed partnership agreement', 'core', LEG),
    R('nda', 'Non-disclosure agreement', 'conditional', { ...LEG, cond: 'Where confidential information is shared.' }),
  ] },
};

/* Partner sub-types add their own requirements on top of the general partner list. */
export const PARTNER_TYPES = {
  logistics: { label: 'Logistics', reqs: [R('fleet', 'Fleet list and vehicle details', 'core'), R('pins', 'Company insurance', 'core', { expires: true, method: 'issuer', authority: 'Insurer', basis: 'confirm' }), R('ptrans', 'Transport and operating permits', 'conditional', { expires: true, basis: 'confirm', authority: 'State or local authority' }), R('rv', 'Rider and driver verification records', 'core'), R('sla', 'Delivery service level agreement', 'core', LEG), R('dpa', 'Data protection agreement', 'core', LEG)] },
  payment: { label: 'Payment or financial', reqs: [R('lic', 'Evidence of regulatory authorisation', 'core', { basis: 'confirm', authority: 'Central bank / regulator', method: 'lookup', access: 'legal', cond: 'FoodVerse checks this itself and does not rely only on what the partner uploads.' }), R('psa', 'Payment service agreement', 'core', LEG), R('sec', 'Transaction security documentation', 'core'), R('pci', 'Card-data security evidence', 'conditional', { cond: 'Where card data is handled.' }), R('dpa', 'Data processing agreement', 'core', LEG), R('inc', 'Security incident notification procedure', 'core'), R('sla', 'Service level agreement', 'core', LEG)] },
  supplier: { label: 'Food supplier', reqs: [R('catalog', 'Product catalogue and specifications', 'core'), R('nafdac', 'NAFDAC registration for regulated products', 'conditional', { basis: 'confirm', authority: 'NAFDAC', method: 'lookup', expires: true }), R('coa', 'Certificates of analysis', 'conditional'), R('trace', 'Recall and traceability procedure', 'core'), R('sagr', 'Supplier agreement', 'core', LEG)] },
  technology: { label: 'Technology or software', reqs: [R('svc', 'Service agreement', 'core', LEG), R('dpa', 'Data processing agreement', 'core', LEG), R('infosec', 'Information security policy', 'core'), R('subp', 'Sub-processor list and data locations', 'core'), R('breach', 'Data breach notification procedure', 'core'), R('bcp', 'Disaster recovery plan', 'conditional'), R('iso', 'Security certification (such as ISO 27001 or SOC 2)', 'optional', { cond: 'Useful assurance. Not a blanket requirement for small partners.' })] },
  marketing: { label: 'Marketing or affiliate', reqs: [R('maff', 'Signed marketing or affiliate agreement', 'core', LEG), R('comm', 'Commission and payment structure', 'core'), R('camp', 'Campaign proposal', 'conditional'), R('ip', 'Content and brand usage permissions', 'core', LEG), R('adv', 'Advertising disclosure acknowledgement', 'core', LEG)] },
  strategic: { label: 'Corporate, investment or strategic', reqs: [R('mand', 'Board resolution or investment mandate', 'core', LEG), R('fin', 'Financial statements or references', 'conditional', { cond: 'Only when the transaction justifies it.' }), R('sagr2', 'Partnership, investment or franchise agreement', 'core', LEG), R('dd', 'Due diligence documentation', 'conditional'), R('coi', 'Conflict of interest declaration', 'conditional')] },
};

/* Vendor categories add food-specific items to restaurants, chefs and caterers. */
export const VENDOR_TYPES = {
  home: { label: 'Home-based kitchen', add: [R('kaddr', 'Verified kitchen address', 'core'), R('hygas', 'Hygiene assessment', 'core', { expires: true })] },
  baker: { label: 'Baker or cake vendor', add: [R('isrc', 'Ingredient sources', 'core'), R('pack', 'Packaging information', 'core')] },
  juice: { label: 'Juice and smoothie', add: [R('wsrc', 'Water and ingredient sourcing', 'core')] },
  mealprep: { label: 'Meal-prep', add: [R('temp', 'Storage and temperature records', 'core'), R('trace2', 'Ingredient traceability', 'core')] },
  frozen: { label: 'Frozen food', add: [R('cold', 'Cold-chain handling records', 'core'), R('sup', 'Supplier documents', 'core')] },
  packaged: { label: 'Packaged food maker', add: [R('lab', 'Approved labels and product specifications', 'core'), R('nafdac', 'NAFDAC registration or listing', 'core', { basis: 'confirm', authority: 'NAFDAC', method: 'lookup', expires: true })] },
  street: { label: 'Street food', add: [R('local', 'Local food premises approval', 'core', { expires: true, basis: 'confirm', authority: 'Local authority' })] },
  event: { label: 'Event caterer', add: [R('evc', 'Catering permit and event contract template', 'core')] },
};

export const DEFAULT_CFG = {
  graceDays: 14,            // starting value: days an expired core document is tolerated. Set by you or your adviser.
  reminders: [30, 14, 7],
  enforce: false,           // advisory by default: activation is shown but does not yet block anyone
  off: {},                  // {reqId@type: true} requirements switched off
  level: {},                // {reqId@type: 'core'|...} level overrides
  custom: [],               // extra requirements: {type, ...R()}
};

export const defDocs = () => ({ n: 0, recs: {}, cfg: { ...DEFAULT_CFG }, events: [] });
export const docsOf = s => s.docs || defDocs();
export const cfgOf = s => ({ ...DEFAULT_CFG, ...(docsOf(s).cfg || {}) });

/* ---------- subjects: everyone the platform may need to verify ---------- */
const vehMode = t => { const v = String(t || '').toLowerCase(); return /bicy|cycle|bike$|foot|walk/.test(v) && !/motor/.test(v) ? 'light' : /car|van|truck|bus/.test(v) ? 'car' : 'moto'; };
export const subjectsOf = s => {
  const out = [], add = x => out.push(x);
  if (s.courier) add({ key: 'courier:me', type: 'courier', name: s.courier.name || 'Courier', mode: vehMode(s.courier.vehicle && s.courier.vehicle.type), legacy: s.courier.docs || [] });
  if (s.chefAcct) add({ key: 'chef:me', type: 'chef', name: (s.chefAcct.name || 'Chef') + '', legacy: s.chefAcct.docs || [] });
  if (s.rest) add({ key: 'restaurant:me', type: 'restaurant', name: (s.rest.profile && s.rest.profile.name) || 'Restaurant', vendor: s.rest.vendor, legacy: s.rest.docs || [] });
  (s.applications || []).forEach(a => add({ key: 'app:' + a.ref, type: a.role === 'courier' ? 'courier' : a.role === 'chef' ? 'chef' : a.role === 'caterer' ? 'caterer' : 'restaurant', name: a.business || a.name, mode: vehMode(a.vehicle), applicant: a.name, appRef: a.ref, legacy: a.docs || [], pending: a.status !== 'approved' }));
  ((s.partners && s.partners.list) || []).forEach(p => add({ key: 'partner:' + p.id, type: 'partner', sub: ({ supplier: 'supplier', creator: 'marketing', franchise: 'strategic' })[p.type] || p.sub, name: p.name, legacy: p.docs || [] }));
  (s.accounts || []).filter(a => a.role === 'customer').slice(0, 20).forEach(a => add({ key: 'customer:' + a.email, type: 'customer', name: a.name || a.email, legacy: [] }));
  return out;
};
export const subjectByKey = (s, key) => subjectsOf(s).find(x => x.key === key);

/* requirements that apply to one subject, after the business's own edits */
export const reqsFor = (s, subj) => {
  const cfg = cfgOf(s), T = TEMPLATES[subj.type]; if (!T) return [];
  let list = [...T.reqs];
  if (subj.type === 'partner' && subj.sub && PARTNER_TYPES[subj.sub]) list = [...list, ...PARTNER_TYPES[subj.sub].reqs];
  if (subj.vendor && VENDOR_TYPES[subj.vendor]) list = [...list, ...VENDOR_TYPES[subj.vendor].add];
  list = [...list, ...(cfg.custom || []).filter(c => c.type === subj.type)];
  if (subj.type === 'courier') list = list.filter(r => !r.modes || r.modes.includes(subj.mode || 'moto'));
  const seen = new Set();
  return list.filter(r => { if (seen.has(r.id)) return false; seen.add(r.id); return !(cfg.off || {})[r.id + '@' + subj.type]; })
    .map(r => ({ ...r, level: (cfg.level || {})[r.id + '@' + subj.type] || r.level }));
};

/* ---------- records ---------- */
const LEG_STATUS = { verified: 'verified', expiring: 'verified', review: 'review', rejected: 'rejected', missing: 'none', pending: 'review' };
export const recKey = (subj, req) => subj + '|' + req;
/* A record is FoodVerse's own, or (if none yet) read from the older per-owner document list so nothing is lost. */
export const recOf = (s, subject, reqId) => {
  const own = docsOf(s).recs[recKey(subject.key, reqId)]; if (own) return own;
  const l = (subject.legacy || []).find(d => d.id === reqId);
  if (!l) return null;
  return { id: 'legacy', legacy: true, subject: subject.key, req: reqId, status: LEG_STATUS[l.status] || 'review', expires: l.exp || null, uploaded: l.uploadedAt || null, reviewed: l.checkedAt || null, reviewer: l.checkedAt ? 'earlier check' : null, method: null, reason: l.reason || '', history: [] };
};
const dayMs = 864e5;
export const toTs = iso => { if (!iso) return null; const t = Date.parse(iso + 'T23:59:59'); return Number.isFinite(t) ? t : null; };
export const daysLeft = (iso, now = Date.now()) => { const t = toTs(iso); return t == null ? null : Math.ceil((t - now) / dayMs); };
/* the status that counts today: a verified document past its date is Expired */
export const effStatus = (rec, now = Date.now()) => {
  if (!rec) return 'none';
  if (rec.status === 'verified' && rec.expires && daysLeft(rec.expires, now) < 0) return 'expired';
  return rec.status;
};

/* ---------- activation ---------- */
export const activationOf = (s, subject, now = Date.now()) => {
  const cfg = cfgOf(s), reqs = reqsFor(s, subject);
  const out = { allowed: false, reason: '', missingCore: [], inReview: [], expiring: [], expired: [], graceOnly: [], waived: [], optionalMissing: [], total: reqs.length, done: 0, noRequirements: false };
  if (!reqs.length) { out.noRequirements = true; out.reason = 'No requirements are set for this type, so it stays blocked until they are.'; return out; }
  reqs.forEach(r => {
    const rec = recOf(s, subject, r.id), st = effStatus(rec, now);
    if (st === 'verified') { out.done++; const d = rec.expires ? daysLeft(rec.expires, now) : null; if (d != null && d <= Math.max(...cfg.reminders)) out.expiring.push({ req: r, days: d }); return; }
    if (st === 'waived') { out.done++; out.waived.push({ req: r }); return; }
    if (r.level !== 'core') { if (r.level === 'optional' || r.level === 'conditional' || r.level === 'risk') out.optionalMissing.push({ req: r, status: st }); return; }
    if (st === 'expired') { const over = -daysLeft(rec.expires, now); if (over <= cfg.graceDays) { out.graceOnly.push({ req: r, daysOver: over }); out.expired.push({ req: r, daysOver: over, inGrace: true }); return; } out.expired.push({ req: r, daysOver: over }); out.missingCore.push({ req: r, status: 'expired' }); return; }
    if (st === 'review') out.inReview.push({ req: r });
    out.missingCore.push({ req: r, status: st });
  });
  out.allowed = out.missingCore.length === 0;
  out.reason = out.allowed ? (out.graceOnly.length ? 'Can operate, but ' + out.graceOnly.length + (out.graceOnly.length === 1 ? ' core document is' : ' core documents are') + ' past their date and inside the grace period.' : 'All core requirements are met.')
    : out.missingCore.length + ' core requirement' + (out.missingCore.length > 1 ? 's' : '') + ' not met: ' + out.missingCore.slice(0, 3).map(m => m.req.label).join('; ') + (out.missingCore.length > 3 ? '; and more' : '') + '.';
  return out;
};

/* ---------- expiry board ---------- */
export const expiryBoard = (s, now = Date.now()) => {
  const rows = [];
  subjectsOf(s).forEach(sub => reqsFor(s, sub).forEach(r => {
    const rec = recOf(s, sub, r.id); if (!rec || !rec.expires || (rec.status !== 'verified' && rec.status !== 'expired')) return;
    const d = daysLeft(rec.expires, now); rows.push({ subject: sub, req: r, rec, days: d, band: d < 0 ? 'expired' : d <= 7 ? '7' : d <= 14 ? '14' : d <= 30 ? '30' : 'later' });
  }));
  return rows.filter(x => x.band !== 'later').sort((a, b) => a.days - b.days);
};

/* ---------- review queue ---------- */
export const queueOf = (s, now = Date.now()) => {
  const rows = [];
  subjectsOf(s).forEach(sub => reqsFor(s, sub).forEach(r => {
    const rec = recOf(s, sub, r.id), st = effStatus(rec, now);
    if (st === 'review' || st === 'info') rows.push({ subject: sub, req: r, rec, st, age: rec && (rec.uploaded || rec.reviewed) ? Math.max(0, Math.round((now - (rec.uploaded || rec.reviewed)) / 36e5)) : 0 });
  }));
  return rows.sort((a, b) => b.age - a.age);
};

/* ---------- validation of one submission ---------- */
export const checkSubmission = (req, f) => {
  const bad = neverCollect(req.label, f.ref, f.issuer, f.note, f.evidence);
  if (bad) return bad;
  if (f.expires && !toTs(f.expires)) return 'Expiry must be a real date.';
  if (f.issued && !toTs(f.issued)) return 'Issue date must be a real date.';
  if (f.issued && f.expires && toTs(f.expires) < toTs(f.issued)) return 'Expiry cannot be before the issue date.';
  if (req.expires && !f.expires) return 'This document expires. Enter its expiry date.';
  if (req.access === 'health') { const keys = Object.keys(f).filter(k => !['fitness', 'issuer', 'issued', 'expires', 'ref', 'note', 'evidence'].includes(k)); if (keys.length) return 'Food-handler records keep only the fitness decision, issuer and dates.'; if (!f.fitness) return 'Record the fitness decision (fit or not fit). Do not enter test results.'; }
  return null;
};

export const evt = (d, name, id, by) => ({ ...d, events: [{ name, id, by, at: Date.now() }, ...(d.events || [])].slice(0, 60) });
