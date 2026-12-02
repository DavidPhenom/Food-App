/* Review moderation. Customer reviews can be reported; hiding one is a decision with a reason, made by someone other than
   who logged it, and the business can appeal to a third person. A low rating is never a reason by itself. */
export const REASONS = { abuse: 'Abusive or threatening language', private: 'Shares private details', unrelated: 'Not about this order', spam: 'Spam or paid review', fake: 'Looks fake or planted', other: 'Other' };
export const STATUS = { reported: 'Reported', kept: 'Kept visible', hidden: 'Hidden', appealed: 'Appealed', restored: 'Restored after appeal', upheld: 'Hiding upheld' };
export const TONE = { reported: 'amber', kept: 'ok', hidden: 'red', appealed: 'blue', restored: 'ok', upheld: 'grey' };
export const defMod = () => ({ n: 0, items: [] });
export const modOf = s => s.moderation || defMod();
export const OPEN = ['reported', 'appealed'];
export const stats = M => ({ open: M.items.filter(i => OPEN.includes(i.status)).length, hidden: M.items.filter(i => i.status === 'hidden' || i.status === 'upheld').length, lowHidden: M.items.filter(i => (i.status === 'hidden' || i.status === 'upheld') && i.rating <= 2).length });
