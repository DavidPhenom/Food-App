/* Writes the register as a CSV and a Markdown specification: node scripts/gen-register.mjs */
import { writeFileSync, mkdirSync } from 'node:fs';
import * as R from '../src/data/register.js';
mkdirSync(new URL('../docs/', import.meta.url), { recursive: true });
const list = R.BASE; writeFileSync(new URL('../docs/MASTER-INFORMATION-REGISTER.csv', import.meta.url), R.csv(list));
const cov = R.coverage(list); let md = '# FoodVerse Master Information Register\n\nGenerated from `src/data/register.js`. Retention periods, mandatory or optional choices, access lists, verification rules and lawful bases are **left blank for you or your adviser to set**. Priorities follow your paper where it maps and are otherwise a proposal. Sensitivity levels are proposed starting points.\n\n';
md += '## Classification levels\n' + Object.entries(R.LEVELS).map(([k, v]) => `${k}. ${v}`).join('\n') + '\n\n## Priorities\n' + Object.entries(R.PRIORITY).map(([k, v]) => `- ${k}: ${v}`).join('\n') + '\n\n## Coverage in this app\n| # | Area | Priority | Fields | Built | Partly | Not built |\n|---|---|---|---|---|---|---|\n' + cov.map(c => `| ${c.n} | ${c.name} | ${c.prio} | ${c.total} | ${c.built} | ${c.partly} | ${c.none} |`).join('\n') + '\n\n';
for (const a of R.AREAS) { const r = list.filter(x => x.area === a.id); md += `## ${a.n}. ${a.name}\n*Priority ${a.prio} · department: ${a.dept} · usual source: ${a.src}*\n\n${a.note ? '> ' + a.note + '\n\n' : ''}| ID | Field | Type | Class | Status | Where |\n|---|---|---|---|---|---|\n` + r.map(x => `| ${x.id} | ${x.name} | ${x.type} | ${R.LEVELS[x.sens]} | ${R.STATE[x.state]} | ${x.module} |`).join('\n') + '\n\n'; }
writeFileSync(new URL('../docs/MASTER-INFORMATION-REGISTER.md', import.meta.url), md); console.log('rows', list.length);
