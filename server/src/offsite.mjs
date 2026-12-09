/* Automatic off-site copies of the database.
   Every backup is encrypted here (AES-256-GCM, key from FV_BACKUP_KEY) BEFORE it leaves the server, so GitHub or Google only ever hold scrambled files.
   Destinations (each optional, any mix):
     GitHub         GITHUB_BACKUP_REPO=owner/private-repo  GITHUB_BACKUP_TOKEN=<fine-grained token, Contents: read and write>  [GITHUB_BACKUP_BRANCH=main]
     Google Drive   GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN   (your own Drive; the app makes its own folder "FoodVerse backups"; GDRIVE_FOLDER_ID only if you use the wider permission)
     Your computer  tools/pull-backups.mjs downloads the newest encrypted copy using FV_BACKUP_PULL_TOKEN
     Server disk    FV_BACKUP_COPY_DIR (already built in)
   Errors never include tokens. */
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const MAGIC = Buffer.from('FVB1');
export function encryptBackup(plain, passphrase) {
  if (!passphrase || String(passphrase).length < 16) throw new Error('FV_BACKUP_KEY must be at least 16 characters.');
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.scryptSync(String(passphrase), salt, 32);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv), body = Buffer.concat([c.update(zlib.gzipSync(Buffer.from(plain))), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), body]);
}
export function decryptBackup(blob, passphrase) {
  const b = Buffer.from(blob); if (b.length < 48 || !b.subarray(0, 4).equals(MAGIC)) throw new Error('This is not a FoodVerse backup file.');
  try {
    const key = crypto.scryptSync(String(passphrase || ''), b.subarray(4, 20), 32), d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(20, 32));
    d.setAuthTag(b.subarray(32, 48)); return zlib.gunzipSync(Buffer.concat([d.update(b.subarray(48)), d.final()]));
  } catch { throw new Error('Could not open the backup: wrong key, or the file was damaged or changed.'); }
}

export const clean = (e, secrets) => { let m = String((e && e.message) || e || 'failed'); for (const s of secrets) if (s) m = m.split(s).join('***'); return m.slice(0, 240); };
const guard = async (f, ms = 60_000) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { return await f(c.signal); } finally { clearTimeout(t); } };

export function githubDest(env, fetchImpl = fetch) {
  const repo = String(env.GITHUB_BACKUP_REPO || ''), tok = env.GITHUB_BACKUP_TOKEN, branch = env.GITHUB_BACKUP_BRANCH || 'main', dir = (env.GITHUB_BACKUP_DIR || 'foodverse-backups').replace(/^\/+|\/+$/g, '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !tok) return null;
  const api = (method, path, body, signal) => fetchImpl('https://api.github.com/repos/' + repo + path, { method, signal, headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'foodverse-backup', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const need = async (r, what) => { if (!r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch { /* */ } throw new Error(`GitHub ${what} failed (${r.status}${m ? ': ' + m : ''})`); } return r; };
  return {
    name: 'GitHub',
    async push(name, blob) { if (blob.length > 50e6) throw new Error('Backup is over 50 MB, too big for GitHub. Use Google Drive.'); await guard(async s => { await need(await api('PUT', `/contents/${dir}/${name}`, { message: 'backup ' + name, content: blob.toString('base64'), branch }, s), 'upload'); }); },
    /* One evidence file as its own encrypted object. A copy that is already there counts as done. */
    async putFile(name, blob) { if (blob.length > 90e6) throw new Error('A file is over 90 MB, too big for GitHub.'); await guard(async s => { const r = await api('PUT', `/contents/${dir}/files/${name}`, { message: 'file ' + name, content: blob.toString('base64'), branch }, s); if (r.status === 422) { const e = await api('GET', `/contents/${dir}/files/${name}?ref=${encodeURIComponent(branch)}`, null, s); if (e.ok) return; } await need(r, 'file upload'); }, 120_000); },
    async prune(keep) { await guard(async s => { const r = await api('GET', `/contents/${dir}?ref=${encodeURIComponent(branch)}`, null, s); if (r.status === 404) return; const list = (await (await need(r, 'listing')).json()).filter(f => /\.fvb$/.test(f.name)).sort((a, b) => a.name < b.name ? -1 : 1); while (list.length > keep) { const f = list.shift(); await need(await api('DELETE', `/contents/${dir}/${f.name}`, { message: 'remove old backup', sha: f.sha, branch }, s), 'cleanup'); } }); },
    secrets: [tok],
  };
}

export function driveDest(env, fetchImpl = fetch) {
  const { GDRIVE_CLIENT_ID: id, GDRIVE_CLIENT_SECRET: sec, GDRIVE_REFRESH_TOKEN: rt } = env; if (!id || !sec || !rt) return null;
  let cache = { t: '', exp: 0 }, folderId = env.GDRIVE_FOLDER_ID || '';
  const token = async signal => { if (cache.exp > Date.now() + 30e3) return cache.t; const r = await fetchImpl('https://oauth2.googleapis.com/token', { method: 'POST', signal, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: id, client_secret: sec, refresh_token: rt, grant_type: 'refresh_token' }).toString() }); if (!r.ok) throw new Error('Google sign-in failed (' + r.status + '). The refresh token may have been revoked.'); const j = await r.json(); cache = { t: j.access_token, exp: Date.now() + (j.expires_in || 3000) * 1000 }; return cache.t; };
  const need = async (r, what) => { if (!r.ok) throw new Error(`Google Drive ${what} failed (${r.status})`); return r; };
  /* With the narrow "files this app made" permission the app cannot see a folder you made yourself, so it finds or creates its own folder. */
  const folder = async (t, s) => { if (folderId) return folderId; const nm = env.GDRIVE_FOLDER_NAME || 'FoodVerse backups', q = encodeURIComponent(`name='${nm.replace(/'/g, '')}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const f = await (await need(await fetchImpl(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&pageSize=1`, { signal: s, headers: { Authorization: 'Bearer ' + t } }), 'folder lookup')).json(); if (f.files && f.files[0]) return (folderId = f.files[0].id);
    const c = await (await need(await fetchImpl('https://www.googleapis.com/drive/v3/files', { method: 'POST', signal: s, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nm, mimeType: 'application/vnd.google-apps.folder' }) }), 'folder creation')).json(); return (folderId = c.id); };
  return {
    name: 'Google Drive',
    async push(name, blob) { await guard(async s => { const t = await token(s), fid = await folder(t, s), bd = 'fv' + crypto.randomBytes(8).toString('hex'), meta = JSON.stringify({ name, parents: [fid] });
      const body = Buffer.concat([Buffer.from(`--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${bd}\r\nContent-Type: application/octet-stream\r\n\r\n`), blob, Buffer.from(`\r\n--${bd}--`)]);
      await need(await fetchImpl('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', { method: 'POST', signal: s, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'multipart/related; boundary=' + bd }, body }), 'upload'); }, 120_000); },
    async putFile(name, blob) { await guard(async s => { const t = await token(s), fid = await folder(t, s), q = encodeURIComponent(`'${fid}' in parents and trashed=false and name='${name.replace(/[^\w.-]/g, '')}'`);
      const have = await (await need(await fetchImpl(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=5`, { signal: s, headers: { Authorization: 'Bearer ' + t } }), 'file lookup')).json(); if ((have.files || []).some(x => x.name === name)) return;
      const bd = 'fv' + crypto.randomBytes(8).toString('hex'), meta = JSON.stringify({ name, parents: [fid] }), body = Buffer.concat([Buffer.from(`--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${bd}\r\nContent-Type: application/octet-stream\r\n\r\n`), blob, Buffer.from(`\r\n--${bd}--`)]);
      await need(await fetchImpl('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', { method: 'POST', signal: s, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'multipart/related; boundary=' + bd }, body }), 'file upload'); }, 120_000); },
    async prune(keep) { await guard(async s => { const t = await token(s), fid = await folder(t, s), q = encodeURIComponent(`'${fid}' in parents and trashed=false and name contains '.fvb'`);
      const r = await need(await fetchImpl(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=1000&orderBy=name`, { signal: s, headers: { Authorization: 'Bearer ' + t } }), 'listing'); const list = (await r.json()).files || [];
      while (list.length > keep) { const f = list.shift(); await need(await fetchImpl('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f.id), { method: 'DELETE', signal: s, headers: { Authorization: 'Bearer ' + t } }), 'cleanup'); } }); },
    secrets: [id, sec, rt],
  };
}

export const offsiteFromEnv = (env = process.env, fetchImpl = fetch) => ({ key: env.FV_BACKUP_KEY || '', dests: [githubDest(env, fetchImpl), driveDest(env, fetchImpl)].filter(Boolean), pullToken: env.FV_BACKUP_PULL_TOKEN || '' });

/* Encrypts once and pushes to every destination. A failure in one never stops the others. Returns one result per destination. */
export async function pushOffsite(cfg, name, plainJson, keep = 30) {
  if (!cfg.dests.length) return [];
  let blob; try { blob = encryptBackup(plainJson, cfg.key); } catch (e) { return cfg.dests.map(d => ({ dest: d.name, ok: false, error: e.message })); }
  const file = name.replace(/\.json$/, '') + '.fvb', out = [];
  for (const d of cfg.dests) { try { await d.push(file, blob); out.push({ dest: d.name, ok: true }); try { await d.prune(Math.max(keep, 7)); } catch { /* old copies stay; not an error */ } } catch (e) { out.push({ dest: d.name, ok: false, error: clean(e, d.secrets) }); } }
  return out;
}
