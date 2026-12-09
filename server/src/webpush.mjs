/* Web Push for phones and desktops, with no third-party service and no dependencies.
   It implements the two standards a browser push service expects:
     VAPID (RFC 8292): proves the message comes from this server, with a key pair it keeps.
     Message encryption (RFC 8291, aes128gcm): only the subscribed device can read the text.
   The push services (Google, Apple, Mozilla) only carry the sealed message. They cannot read it. They are free. */
import crypto from 'node:crypto';
const b64u = b => Buffer.from(b).toString('base64url'), unb = s => Buffer.from(s, 'base64url');

export function makeVapid() {
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  return { publicKey: b64u(ecdh.getPublicKey()), privateKey: b64u(ecdh.getPrivateKey()) };
}
const signingKey = v => { const pub = unb(v.publicKey); return crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: v.privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' }); };

export function vapidAuth(endpoint, vapid, subject, nowMs = Date.now()) {
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' })), claims = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(nowMs / 1000) + 12 * 3600, sub: subject }));
  const sig = crypto.sign('sha256', Buffer.from(head + '.' + claims), { key: signingKey(vapid), dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${vapid.publicKey}`;
}
export function verifyVapid(header, publicKey) { // used by tests, and handy for checking a deployment
  const m = /t=([^,]+), k=(.+)$/.exec(header); if (!m || m[2] !== publicKey) return false;
  const [h, c, s] = m[1].split('.'), pub = unb(publicKey), key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' });
  return crypto.verify('sha256', Buffer.from(h + '.' + c), { key, dsaEncoding: 'ieee-p1363' }, unb(s));
}

const hkdf = (salt, ikm, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, len));
export function encrypt(text, sub, { salt = crypto.randomBytes(16), eph } = {}) {
  const ua = unb(sub.keys.p256dh), auth = unb(sub.keys.auth), e = eph || (() => { const x = crypto.createECDH('prime256v1'); x.generateKeys(); return x; })();
  const asPub = e.getPublicKey(), secret = e.computeSecret(ua);
  const prk = hkdf(auth, secret, Buffer.concat([Buffer.from('WebPush: info\0'), ua, asPub]), 32);
  const cek = hkdf(salt, prk, Buffer.from('Content-Encoding: aes128gcm\0'), 16), nonce = hkdf(salt, prk, Buffer.from('Content-Encoding: nonce\0'), 12);
  const data = Buffer.concat([Buffer.from(text, 'utf8'), Buffer.from([2])]);
  if (data.length > 3993) throw new Error('Push message is too long.');
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce), ct = Buffer.concat([c.update(data), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, ct]);
}
/* the device's side: used by tests to prove a message really can be read by the subscriber and only by them */
export function decrypt(body, uaEcdh, auth) {
  const salt = body.subarray(0, 16), idlen = body[20], asPub = body.subarray(21, 21 + idlen), ct = body.subarray(21 + idlen), uaPub = uaEcdh.getPublicKey();
  const prk = hkdf(unb(auth), uaEcdh.computeSecret(asPub), Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]), 32);
  const cek = hkdf(salt, prk, Buffer.from('Content-Encoding: aes128gcm\0'), 16), nonce = hkdf(salt, prk, Buffer.from('Content-Encoding: nonce\0'), 12);
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce); d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]); let i = plain.length - 1; while (i > 0 && plain[i] === 0) i--;
  return plain.subarray(0, i).toString('utf8');
}

/* sends one message; resolves { ok, gone } where gone means the device unsubscribed and the record should be dropped */
export async function sendPush(sub, payload, { vapid, subject, fetchImpl = fetch, ttl = 86400, urgency = 'high' }) {
  const body = encrypt(JSON.stringify(payload), sub);
  const r = await fetchImpl(sub.endpoint, { method: 'POST', headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(ttl), Urgency: urgency, Authorization: vapidAuth(sub.endpoint, vapid, subject) }, body });
  return { ok: r.status >= 200 && r.status < 300, gone: r.status === 404 || r.status === 410, status: r.status };
}
