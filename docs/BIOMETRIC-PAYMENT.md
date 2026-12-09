# Paying with fingerprint or face (passkeys)

## Why this, and not a spoken password
A blind person who says a payment password out loud can be overheard, and a screen reader that reads typed characters does the same. A fingerprint or face check says and types nothing. It uses the phone's own sensor, which is the same one that unlocks the phone, and works with TalkBack and VoiceOver.

## How it works (the safe way, decided by the server)
1. In **Settings > Pay with fingerprint or face**, the person enters their login password once and the phone asks for the fingerprint or face. The phone makes a key pair; the **private key never leaves the phone**. The server keeps only the public key.
2. On a payment (order, top-up, table deposit, group funding, withdrawal) the server answers "approve with your fingerprint or face". The app asks the server for a one-time challenge for *that exact payment* (route and body, so the amount and the destination), the phone checks the person and signs it, and the payment is sent again with the approval.
3. The server checks: the signature against the stored public key, that the phone really verified the person (not just a tap), the website address, that the challenge was made for this person and this payment, that it is under two minutes old and unused, and that the phone's counter has gone up (a copied key is caught).
4. Five wrong approvals lock payments for 10 minutes. Adding or removing a device needs the login password (and the payment password if set). Every change is in the audit log.

Nothing about the amount is trusted from the app: the signed challenge binds to the request, and a bigger or different payment is refused (tested).

## Options
- **Back-up:** by default the payment password still works if the sensor fails. Turn on **Only fingerprint or face** and a typed or spoken password is refused for payments, which is the safest setting for a person who does not want any secret spoken.
- Up to 5 devices per account.

## Setup the owner must do
- Set `FV_APP_URL` to the real address people open the app on (already needed for emails). Passkeys are tied to that address. Add other addresses (for example the store app's) in `FV_PASSKEY_ORIGINS`, comma separated.
- Without `FV_APP_URL` in production the feature stays off (it never guesses).

## Where it works, honestly
- Chrome, Edge, Safari, installed web app (PWA): yes, on phones and computers with a fingerprint, face or screen-lock check.
- Android store app: use the Trusted Web Activity build (it runs in Chrome, so passkeys work). If the store app is a Capacitor web view, passkeys in a web view are limited and need a passkey plugin; not done here.
- Not proven here: real fingerprint and face sensors, TalkBack/VoiceOver reading the system prompt. The server side is fully tested with a software phone (`passkey.test.mjs`).

## Other ways considered
| Way | Verdict |
|---|---|
| Passkey (this) | Best: nothing typed or spoken, tied to one payment, hard to phish |
| Biometric lock on the app only | Weaker: the check happens on the phone and the server cannot tell |
| Spoken PIN | Overheard: not recommended |
| Private keypad with screen hidden, haptic feedback | A good extra for phones with no sensor; not built |
| SMS codes | Can be read over a shoulder or intercepted; not recommended for blind users |
