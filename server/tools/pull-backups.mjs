#!/usr/bin/env node
/* Run this on YOUR computer to keep a local copy of the newest encrypted backups. Needs Node 18+ and nothing else.
     node pull-backups.mjs https://your-server.onrender.com  <pull-token>  [folder]  [keep]
   or set FV_API, FV_BACKUP_PULL_TOKEN, FV_BACKUP_FOLDER.
   Files are saved encrypted (.fvb). They cannot be read without the server's FV_BACKUP_KEY. Schedule it (Windows Task Scheduler, or cron: 0 * * * *). */
import fs from 'node:fs'; import path from 'node:path';
const [, , a1, a2, a3, a4] = process.argv, api = (a1 || process.env.FV_API || '').replace(/\/+$/, ''), token = a2 || process.env.FV_BACKUP_PULL_TOKEN || '', dir = a3 || process.env.FV_BACKUP_FOLDER || './foodverse-backups', keep = +(a4 || 60);
if (!/^https?:\/\//.test(api) || !token) { console.error('Usage: node pull-backups.mjs <server address> <pull token> [folder] [keep]'); process.exit(2); }
const get = async p => { const r = await fetch(api + p, { headers: { 'x-backup-token': token } }); if (!r.ok) throw new Error(`${p} -> ${r.status}${r.status === 401 ? ' (wrong token, or the server has no FV_BACKUP_KEY / FV_BACKUP_PULL_TOKEN)' : ''}`); return r.json(); };
try {
  fs.mkdirSync(dir, { recursive: true });
  const { backups } = await get('/backup-pull/list'); let got = 0;
  for (const name of backups.slice(0, 5)) { const out = path.join(dir, name.replace(/\.json$/, '') + '.fvb'); if (fs.existsSync(out)) continue; const j = await get('/backup-pull/get/' + encodeURIComponent(name)); fs.writeFileSync(out + '.part', Buffer.from(j.data, 'base64')); fs.renameSync(out + '.part', out); got++; console.log('saved ' + out); }
  /* every evidence file, once: they never change, so a file already saved is skipped */
  const fdir = path.join(dir, 'files'); fs.mkdirSync(fdir, { recursive: true }); let fgot = 0; const { files } = await get('/backup-pull/files');
  for (const f of files) { const out = path.join(fdir, 'fvfile-' + f.id + '.fvf'); if (fs.existsSync(out)) continue; const j = await get('/backup-pull/file/' + encodeURIComponent(f.id)); fs.writeFileSync(out + '.part', Buffer.from(j.data, 'base64')); fs.renameSync(out + '.part', out); fgot++; }
  const all = fs.readdirSync(dir).filter(f => f.endsWith('.fvb')).sort(); while (all.length > keep) fs.unlinkSync(path.join(dir, all.shift()));
  console.log((got ? `Done: ${got} new.` : 'Already up to date.') + ` Evidence files: ${files.length} on the server, ${fgot} new here (folder: files/).`);
} catch (e) { console.error('Pull failed: ' + e.message); process.exit(1); }
