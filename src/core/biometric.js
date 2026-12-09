/* Approve a payment with the phone's fingerprint or face (passkeys). Nothing is typed or spoken, so nothing can be overheard.
   The phone signs a one-time challenge the server made for this exact payment; the server checks it. */
const b64u = buf => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => { const t = String(s).replace(/-/g, '+').replace(/_/g, '/'), p = t + '==='.slice((t.length + 3) % 4), r = atob(p), a = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a.buffer; };
export const bioApi = () => (typeof window !== 'undefined' && window.PublicKeyCredential && navigator.credentials ? navigator.credentials : null);
export async function bioSupported() { try { return !!bioApi() && !!(await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { return false; } }
const plain = e => { const n = e && e.name; return n === 'NotAllowedError' ? 'Not approved. Try again, or cancel.' : n === 'InvalidStateError' ? 'This device is already added.' : n === 'NotSupportedError' ? 'This phone cannot do that here.' : (e && e.message) || 'Fingerprint or face did not work.'; };
/* call(path, body) talks to the server as the signed-in person */
export async function addDevice(call, { loginPassword, payPw, name }) {
  if (!bioApi()) throw new Error('This phone or browser cannot use a fingerprint or face here.');
  const { publicKey } = await call('/me/passkey/begin', { loginPassword, payPw });
  const opt = { ...publicKey, challenge: unb64u(publicKey.challenge), user: { ...publicKey.user, id: unb64u(publicKey.user.id) }, excludeCredentials: (publicKey.excludeCredentials || []).map(c => ({ ...c, id: unb64u(c.id) })) };
  let cred; try { cred = await navigator.credentials.create({ publicKey: opt }); } catch (e) { throw new Error(plain(e)); } if (!cred) throw new Error('Not approved.');
  return call('/me/passkey/finish', { id: b64u(cred.rawId), clientDataJSON: b64u(cred.response.clientDataJSON), attestationObject: b64u(cred.response.attestationObject), name });
}
/* ask the phone to approve one exact request; returns the header value to send with it */
export async function approve(call, method, path, body) {
  if (!bioApi()) throw new Error('This phone or browser cannot use a fingerprint or face here.');
  const clean = JSON.parse(JSON.stringify(body || {})); delete clean.passkey; delete clean.payPw;
  const c = await call('/me/passkey/challenge', { method, path, body: clean });
  let a; try { a = await navigator.credentials.get({ publicKey: { challenge: unb64u(c.challenge), rpId: c.rpId, allowCredentials: (c.allow || []).map(id => ({ type: 'public-key', id: unb64u(id) })), userVerification: 'required', timeout: c.timeout || 60000 } }); } catch (e) { throw new Error(plain(e)); } if (!a) throw new Error('Not approved.');
  const r = a.response; return b64u(new TextEncoder().encode(JSON.stringify({ id: b64u(a.rawId), clientDataJSON: b64u(r.clientDataJSON), authenticatorData: b64u(r.authenticatorData), signature: b64u(r.signature) })));
}
