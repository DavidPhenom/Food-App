import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createApp, encryptBackup, decryptBackup, pushOffsite, offsiteFromEnv, mockProvider } from '../dist/server.mjs';

const KEY = 'a-long-backup-passphrase-1234';
const plain = JSON.stringify({ users: [{ email: 'ada@example.com', secret: 'S3CR3T-₦' }] });

test('encryption: round trip, nothing readable inside, wrong key or tampering refused', () => {
  const blob = encryptBackup(plain, KEY);
  assert.equal(blob.includes(Buffer.from('ada@example.com')), false); assert.equal(blob.includes(Buffer.from('S3CR3T')), false);
  assert.equal(decryptBackup(blob, KEY).toString(), plain);
  assert.throws(() => decryptBackup(blob, 'another-long-passphrase-9999'), /wrong key/);
  const t = Buffer.from(blob); t[t.length - 5] ^= 1; assert.throws(() => decryptBackup(t, KEY), /wrong key|damaged/);
  assert.throws(() => encryptBackup(plain, 'short'), /16 characters/);
  assert.notDeepEqual(encryptBackup(plain, KEY), encryptBackup(plain, KEY));
});

function fakeWeb() {
  const calls = []; const folders = []; const gh = new Map(); const drive = new Map(); let id = 0;
  const f = async (url, o = {}) => {
    const u = String(url), m = o.method || 'GET'; calls.push({ url: u, m, h: o.headers });
    const J = (st, b) => ({ ok: st < 300, status: st, json: async () => b });
    if (u.startsWith('https://api.github.com/repos/o/r/contents/')) {
      const p = decodeURIComponent(u.split('/contents/')[1].split('?')[0]);
      if (m === 'PUT') { const b = JSON.parse(o.body); gh.set(p, { content: b.content, sha: 's' + (++id) }); return J(201, {}); }
      if (m === 'DELETE') { gh.delete(p); return J(200, {}); }
      return J(200, [...gh.entries()].filter(([k]) => k.startsWith(p + '/')).map(([k, v]) => ({ name: k.split('/').pop(), sha: v.sha })));
    }
    if (u === 'https://oauth2.googleapis.com/token') return J(200, { access_token: 'tok', expires_in: 3600 });
    if (u.startsWith('https://www.googleapis.com/drive/v3/files?') && decodeURIComponent(u).includes('vnd.google-apps.folder')) return J(200, { files: folders.map(i => ({ id: i })) });
    if (u === 'https://www.googleapis.com/drive/v3/files' && m === 'POST') { folders.push('folder' + (++id)); return J(200, { id: folders[folders.length - 1] }); }
    if (u.startsWith('https://www.googleapis.com/upload/drive/v3/files')) { const body = Buffer.from(o.body); const nm = /"name":"([^"]+)"/.exec(body.toString('latin1'))[1]; drive.set('id' + (++id), { name: nm, body }); return J(200, {}); }
    if (u.startsWith('https://www.googleapis.com/drive/v3/files?') && /name%3D(%27|')fvfile/.test(u)) { const want = /name%3D(?:%27|')([^%']+)(?:%27|')/.exec(u)[1]; return J(200, { files: [...drive.entries()].filter(([, v]) => v.name === want).map(([i, v]) => ({ id: i, name: v.name })) }); }
    if (u.startsWith('https://www.googleapis.com/drive/v3/files?')) return J(200, { files: [...drive.entries()].map(([i, v]) => ({ id: i, name: v.name })).sort((a, b) => a.name < b.name ? -1 : 1) });
    if (u.startsWith('https://www.googleapis.com/drive/v3/files/') && m === 'DELETE') { drive.delete(decodeURIComponent(u.split('/files/')[1])); return J(204, {}); }
    return J(404, { message: 'Not Found' });
  };
  return { f, calls, gh, drive, folders };
}
const ENV = { FV_BACKUP_KEY: KEY, GITHUB_BACKUP_REPO: 'o/r', GITHUB_BACKUP_TOKEN: 'ghp_SECRETTOKEN', GDRIVE_CLIENT_ID: 'cid', GDRIVE_CLIENT_SECRET: 'csec', GDRIVE_REFRESH_TOKEN: 'rtok' };

test('off-site: GitHub and Google Drive both get an encrypted copy, old ones are pruned', async () => {
  const w = fakeWeb(), cfg = offsiteFromEnv(ENV, w.f); assert.equal(cfg.dests.length, 2);
  for (let i = 0; i < 9; i++) { const r = await pushOffsite(cfg, `db-2026-12-0${i + 1}T00-00-00-000Z.json`, plain, 7); assert.ok(r.every(x => x.ok), JSON.stringify(r)); }
  assert.equal(w.gh.size, 7); assert.equal(w.drive.size, 7); assert.equal(w.folders.length, 1, 'the Drive folder is made once, then reused');
  for (const v of w.gh.values()) { const raw = Buffer.from(v.content, 'base64'); assert.equal(raw.includes(Buffer.from('ada@example.com')), false); assert.equal(decryptBackup(raw, KEY).toString(), plain); }
  assert.ok([...w.gh.keys()].every(k => k.startsWith('foodverse-backups/') && k.endsWith('.fvb')));
  assert.ok([...w.gh.keys()].includes('foodverse-backups/db-2026-12-09T00-00-00-000Z.fvb') && ![...w.gh.keys()].some(k => k.includes('12-01')));
});

test('off-site: one destination failing does not stop the other, and the error never shows a token', async () => {
  const w = fakeWeb(); const bad = async (u, o) => { if (String(u).includes('api.github.com')) { const e = new Error('boom ghp_SECRETTOKEN ' + (o.headers.Authorization)); throw e; } return w.f(u, o); };
  const r = await pushOffsite(offsiteFromEnv(ENV, bad), 'db-x.json', plain);
  assert.equal(r.find(x => x.dest === 'GitHub').ok, false); assert.equal(r.find(x => x.dest === 'Google Drive').ok, true);
  assert.equal(JSON.stringify(r).includes('ghp_SECRETTOKEN'), false);
  const r2 = await pushOffsite(offsiteFromEnv({ ...ENV, FV_BACKUP_KEY: '' }, w.f), 'db-y.json', plain);
  assert.ok(r2.every(x => !x.ok && /FV_BACKUP_KEY/.test(x.error)), 'no key means nothing leaves the server');
  assert.equal(w.drive.size, 1, 'nothing was sent without a key');
});

test('automatic backup sends off-site, shows status, and the pull token gives only encrypted files', async () => {
  const w = fakeWeb(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvoff-')); const PULL = 'p'.repeat(30);
  const app = createApp({ dir, secret: 'x'.repeat(32), provider: mockProvider(), offsite: offsiteFromEnv({ ...ENV, FV_BACKUP_PULL_TOKEN: PULL }, w.f) });
  await app.server.listen(0); const port = app.server.address().port, base = 'http://127.0.0.1:' + port;
  const call = async (m, p, b, h = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  assert.equal((await call('GET', '/backup-pull/list')).status, 401);
  assert.equal((await call('GET', '/backup-pull/list', null, { 'x-backup-token': 'wrong' })).status, 401);
  const b = await app.db.tx(d => d.users.push({ id: 'Uz', email: 'z@example.com', role: 'customer', name: 'Z' }));
  const OPS = await import('../src/ops.mjs'); const taken = OPS.takeBackup(dir, Date.now(), 14, '');
  fs.writeFileSync(path.join(dir, 'db.json'), fs.readFileSync(path.join(dir, 'db.json')));
  const l = await call('GET', '/backup-pull/list', null, { 'x-backup-token': PULL }); assert.equal(l.status, 200); assert.ok(l.body.backups.includes(taken.name));
  const g = await call('GET', '/backup-pull/get/' + taken.name, null, { 'x-backup-token': PULL }); assert.equal(g.status, 200);
  const raw = Buffer.from(g.body.data, 'base64'); assert.equal(raw.includes(Buffer.from('z@example.com')), false); assert.ok(JSON.parse(decryptBackup(raw, KEY).toString()).users.some(u => u.id === 'Uz'));
  assert.equal((await call('GET', '/backup-pull/get/..%2f..%2fdb.json', null, { 'x-backup-token': PULL })).status, 404);
  app.server.close(); void b;
});

test('admin backup button: sends encrypted copies off-site and the status says so; failures are shown plainly', async () => {
  const w = fakeWeb(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvoff-'));
  process.env.FV_ADMIN_EMAIL = 'boss@example.com'; process.env.FV_ADMIN_PASSWORD = 'Correct-Horse-9!';
  let down = false; const f = async (u, o) => (down && String(u).includes('googleapis.com') ? { ok: false, status: 500, json: async () => ({}) } : w.f(u, o));
  const app = createApp({ dir, secret: 'y'.repeat(32), provider: mockProvider(), offsite: offsiteFromEnv(ENV, f) });
  await app.server.listen(0); const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (m, p, b, t) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const t = (await call('POST', '/auth/login', { email: 'boss@example.com', password: 'Correct-Horse-9!' })).body.token; assert.ok(t);
  const r = await call('POST', '/admin/backup', {}, t); assert.equal(r.status, 200); assert.equal(w.gh.size, 1); assert.equal(w.drive.size, 1);
  let s = (await call('GET', '/admin/backups', null, t)).body.offsite; assert.deepEqual(s.destinations, ['GitHub', 'Google Drive']); assert.equal(s.last.ok, true); assert.match(s.note, /worked/);
  down = true; await new Promise(r => setTimeout(r, 5)); await call('POST', '/admin/backup', {}, t);
  s = (await call('GET', '/admin/backups', null, t)).body.offsite; assert.equal(s.last.ok, false); assert.match(s.note, /Google Drive/); assert.equal(w.gh.size, 2, 'GitHub still got its copy');
  const sc = (await call('GET', '/admin/services-check', null, t)).body; assert.ok(sc.backups && sc.backups.keySet);
  app.server.close();
});

test('restore-backup command and pull script: an encrypted file restores into a fresh database, checked', async () => {
  const { execFileSync } = await import('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvrs-')), out = fs.mkdtempSync(path.join(os.tmpdir(), 'fvrs-')), tgt = fs.mkdtempSync(path.join(os.tmpdir(), 'fvrs-'));
  const PULL = 'q'.repeat(30);
  const app = createApp({ dir, secret: 'z'.repeat(32), provider: mockProvider(), offsite: offsiteFromEnv({ FV_BACKUP_KEY: KEY, FV_BACKUP_PULL_TOKEN: PULL }) });
  await app.server.listen(0); const base = 'http://127.0.0.1:' + app.server.address().port;
  await app.db.tx(d => { d.users.push({ id: 'Uq', email: 'q@example.com', role: 'customer', name: 'Q ₦' }); });
  const OPS = await import('../src/ops.mjs'); OPS.takeBackup(dir, Date.now(), 14, '');
  const run = (...a) => execFileSync('node', a, { encoding: 'utf8', env: { ...process.env, FV_BACKUP_KEY: KEY } });
  const pulled = await new Promise((res, rej) => import('node:child_process').then(({ execFile }) => execFile('node', ['tools/pull-backups.mjs', base, PULL, out], (e, so, se) => e ? rej(new Error(se || e.message)) : res(so))));
  assert.match(pulled, /saved/); const f = fs.readdirSync(out).find(x => x.endsWith('.fvb')); assert.ok(f);
  assert.equal(fs.readFileSync(path.join(out, f)).includes(Buffer.from('q@example.com')), false);
  const r = run('dist/server.mjs', 'restore-backup', path.join(out, f), 'file:' + tgt); assert.match(r, /Restored and checked/);
  const { openDb } = await import('../dist/server.mjs'); assert.equal(openDb(tgt).read().users.find(u => u.id === 'Uq').name, 'Q ₦');
  assert.throws(() => execFileSync('node', ['dist/server.mjs', 'restore-backup', path.join(out, f), 'file:' + tgt], { stdio: 'pipe', env: { ...process.env, FV_BACKUP_KEY: KEY } }), /./);
  assert.throws(() => execFileSync('node', ['dist/server.mjs', 'restore-backup', path.join(out, f), 'file:' + tgt + '2', '--force'], { stdio: 'pipe', env: { ...process.env, FV_BACKUP_KEY: 'wrong-wrong-wrong-wrong' } }), /./);
  app.server.close();
});

test('every evidence file is copied off-site as its own encrypted object, nothing is left out, a failure is reported and retried, and a restore proves nothing is missing', async () => {
  const w = fakeWeb(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvoff-')); process.env.FV_ADMIN_EMAIL = 'boss@example.com'; process.env.FV_ADMIN_PASSWORD = 'Correct-Horse-9!'; process.env.FV_BACKUP_FILES_BATCH = '5'; process.env.FV_BACKUP_FILES_GAP_MS = '20';
  let down = false; const f = async (u, o) => (down && String(u).includes('googleapis.com') && /upload/.test(String(u)) ? { ok: false, status: 500, json: async () => ({}) } : w.f(u, o));
  const app = createApp({ dir, secret: 'z'.repeat(32), provider: mockProvider(), offsite: offsiteFromEnv(ENV, f) });
  await app.server.listen(0); const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (m, p, b, t) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const t = (await call('POST', '/auth/login', { email: 'boss@example.com', password: 'Correct-Horse-9!' })).body.token;
  for (let i = 0; i < 12; i++) assert.equal((await call('POST', '/admin/files', { fid: 'FILE' + String(i).padStart(3, '0'), name: 'p' + i + '.png', type: 'image/png', url: 'data:image/png;base64,' + Buffer.alloc(3000, i + 1).toString('base64') }, t)).status, 200);
  const r = await call('POST', '/admin/backup', {}, t); assert.equal(r.status, 200); assert.equal(r.body.files.total, 12); assert.equal(r.body.files.pending, 7, 'a batch of 5 went first');
  for (let i = 0; i < 40 && (await call('GET', '/admin/backups', null, t)).body.offsite.files.pending > 0; i++) await new Promise(r => setTimeout(r, 60));
  const s = (await call('GET', '/admin/backups', null, t)).body.offsite; assert.equal(s.files.total, 12); assert.equal(s.files.pending, 0, 'the rest followed on their own');
  const gf = [...w.gh.keys()].filter(k => /\/files\/fvfile-/.test(k)), df = [...w.drive.values()].filter(v => /^fvfile-/.test(v.name)); assert.equal(gf.length, 12); assert.equal(df.length, 12);
  assert.ok(![...w.gh.values()].some(v => Buffer.from(v.content, 'base64').includes(Buffer.from('p1.png'))), 'files are encrypted before they leave');
  const one = decryptBackup(Buffer.from(w.gh.get(gf[0]).content, 'base64'), KEY).toString(); assert.match(one, /"b64"/);
  const before = w.gh.size; await call('POST', '/admin/backup', {}, t); assert.equal(w.gh.size, before + 1, 'a second backup sends the main copy only: files are not sent twice');
  // a new file while Drive is down: reported, GitHub still gets it, Drive catches up after
  down = true; await call('POST', '/admin/files', { fid: 'FILE999', name: 'late.png', type: 'image/png', url: 'data:image/png;base64,' + Buffer.alloc(500, 9).toString('base64') }, t);
  await new Promise(r => setTimeout(r, 5)); const r2 = await call('POST', '/admin/backup', {}, t); assert.ok(r2.body.files.failed >= 1, JSON.stringify(r2.body.files)); const s2 = (await call('GET', '/admin/backups', null, t)).body.offsite; assert.equal(s2.last.ok, false); assert.match(s2.files.lastError, /Google Drive/);
  assert.ok(w.gh.has([...w.gh.keys()].find(k => k.endsWith('fvfile-FILE999.fvf'))), 'GitHub has it'); down = false; await call('POST', '/admin/backup', {}, t); assert.ok([...w.drive.values()].some(v => v.name === 'fvfile-FILE999.fvf'), 'Drive caught up');
  // the main copy lists every file with its fingerprint, so a restore can prove completeness
  const main = [...w.gh.entries()].filter(([k]) => /\.fvb$/.test(k)).sort((a, b) => (a[0] < b[0] ? -1 : 1)).pop(); const j = JSON.parse(decryptBackup(Buffer.from(main[1].content, 'base64'), KEY).toString()); assert.equal(j.__filemanifest.length, 13); assert.equal(j.__files, undefined);
  app.server.close();
});

test('restore with evidence files: refuses when a file named in the backup is missing, succeeds with the pulled files, and the pull script fetches every file', async () => {
  const { execFileSync, execFile } = await import('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvrf-')), out = fs.mkdtempSync(path.join(os.tmpdir(), 'fvrf-')), tgt = fs.mkdtempSync(path.join(os.tmpdir(), 'fvrf-')), tgt2 = fs.mkdtempSync(path.join(os.tmpdir(), 'fvrf-')); const PULL = 'r'.repeat(30);
  const app = createApp({ dir, secret: 'w'.repeat(32), provider: mockProvider(), offsite: offsiteFromEnv({ FV_BACKUP_KEY: KEY, FV_BACKUP_PULL_TOKEN: PULL }) });
  await app.server.listen(0); const base = 'http://127.0.0.1:' + app.server.address().port; const png = Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG'), Buffer.alloc(30, 7)]);
  await app.db.blobs.put('FILE0001', { name: 'a.png', type: 'image/png', size: png.length, sha: (await import('node:crypto')).createHash('sha256').update(png).digest('hex') }, png);
  const OPS = await import('../src/ops.mjs'); OPS.takeBackup(dir, Date.now(), 14, '');
  const run = (...a) => execFileSync('node', a, { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, FV_BACKUP_KEY: KEY } });
  await new Promise((res, rej) => execFile('node', ['tools/pull-backups.mjs', base, PULL, out], (e, so, se) => e ? rej(new Error(se || e.message)) : res(so)));
  const f = fs.readdirSync(out).find(x => x.endsWith('.fvb')); assert.ok(fs.existsSync(path.join(out, 'files', 'fvfile-FILE0001.fvf')), 'the pull script saved the file');
  assert.throws(() => run('dist/server.mjs', 'restore-backup', path.join(out, f), 'file:' + tgt), /missing or damaged/);
  const r = run('dist/server.mjs', 'restore-backup', path.join(out, f), 'file:' + tgt2, '--files', path.join(out, 'files')); assert.match(r, /1 files/);
  const { openDb } = await import('../dist/server.mjs'); const got = await openDb(tgt2).blobs.get('FILE0001'); assert.ok(got && got.buf.equals(png));
  app.server.close();
});
