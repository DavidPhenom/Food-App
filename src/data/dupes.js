/* Finding customers who are probably the same person. Only a SUGGESTION: matching phone or email after tidying. Merging is a person's decision, approved by a second admin. */
export const normEmail = e => { const s = String(e || '').trim().toLowerCase(); const m = s.match(/^([^@]+)@(.+)$/); if (!m) return ''; let u = m[1].split('+')[0]; if (['gmail.com', 'googlemail.com'].includes(m[2])) u = u.replace(/\./g, ''); return u + '@' + (m[2] === 'googlemail.com' ? 'gmail.com' : m[2]); };
export const normPhone = p => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };
/* people: [{ id, name, email, phone }] -> groups of two or more with the reason they match */
export function groups(people) {
  const parent = new Map(people.map(p => [p.id, p.id])), find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; }, why = new Map(), seen = new Map();
  for (const p of people) for (const [kind, k] of [['email', normEmail(p.email)], ['phone', normPhone(p.phone)]]) { if (!k) continue; const key = kind + ':' + k; if (seen.has(key)) { const a = find(seen.get(key)), b = find(p.id); if (a !== b) parent.set(b, a); why.set(find(a), new Set([...(why.get(find(a)) || []), kind])); } else seen.set(key, p.id); }
  const out = new Map(); for (const p of people) { const r = find(p.id); (out.get(r) || out.set(r, []).get(r)).push(p); }
  return [...out.values()].filter(g => g.length > 1).map(g => { const kinds = new Set(); for (const [r, s] of why) if (g.some(p => find(p.id) === find(r))) s.forEach(x => kinds.add(x)); return { people: g, why: [...kinds].map(k => 'same ' + k).join(' and ') || 'similar details' }; });
}
export const mergeCheck = (a, b, pending = []) => { if (!a || !b) return 'Choose two customers.'; if (a.id === b.id) return 'Choose two different customers.'; if (a.mergedInto || b.mergedInto) return 'One of these accounts was already merged.'; if (pending.some(m => m.status === 'pending' && [m.primary, m.secondary].some(x => x === a.id || x === b.id))) return 'A merge involving one of them is already waiting for approval.'; return ''; };
