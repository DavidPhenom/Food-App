import { S, set, hooks } from './core';
import { uid } from '../core/format';
import { A } from './actions';
import * as AT from '../core/attach';

const clean = (t, n) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, n);
/* One place that checks and keeps evidence files for every record in the admin (cases, record books, registers).
   The file itself stays on this device; the record keeps only name, kind and size. */
export function keepFiles(files) {
  files = Array.isArray(files) ? files : [];
  if (files.length > AT.MAX_COUNT) return { error: 'At most ' + AT.MAX_COUNT + ' files at a time.' };
  for (const x of files) {
    if (!x || typeof x.url !== 'string' || !/^data:[^,]*,/.test(x.url)) return { error: 'A file could not be read. Choose it again.' };
    if (!AT.allowed({ name: x.name, type: x.type })) return { error: '"' + clean(x.name, 60) + '" is not a kind of file we can keep.' };
    if (!(x.size > 0) || x.size > AT.MAX_EACH || x.url.length > AT.MAX_EACH * 1.4 + 200) return { error: '"' + clean(x.name, 60) + '" is too large. Each file can be up to ' + AT.humanSize(AT.MAX_EACH) + '.' };
  }
  return { files };
}
export function storeFiles(files) {
  const meta = files.map(x => ({ fid: uid('F'), name: clean(x.name, 120) || 'file', type: clean(x.type, 100) || 'application/octet-stream', size: Math.round(x.size) }));
  set(s => ({ ...s, admin: { ...s.admin, caseFiles: { ...(s.admin.caseFiles || {}), ...Object.fromEntries(meta.map((m, i) => [m.fid, files[i].url])) }, caseFileMeta: { ...(s.admin.caseFileMeta || {}), ...Object.fromEntries(meta.map(m => [m.fid, { name: m.name, type: m.type }])) } } }));
  if (hooks.files) setTimeout(() => hooks.files(), 0); /* a linked server keeps the bytes; this device then lets go of its copy */
  return meta;
}
export function install_evidence() { A.evidence = { check: keepFiles, keep: f => { const r = keepFiles(f); return r.error ? r : { meta: storeFiles(r.files) }; } }; }
