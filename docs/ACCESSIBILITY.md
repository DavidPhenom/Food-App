# Accessibility for blind and low-vision users

FoodVerse works with TalkBack (Android), VoiceOver (iPhone) and desktop screen readers, and with keyboard only. The blind-user pack you sent was reviewed, its good ideas were ported into the real app, and its parts that did not fit were left out.

## How a blind user starts
1. On any screen, the first Tab stops are **Skip to main content**, then **Turn on screen-reader mode**. Screen-reader users hear both without sight.
2. Turning it on: bigger tap targets (48 px), a thicker focus ring, and every new screen is named aloud with the cursor moved to its title. Also reachable later in **Settings > Appearance > Access**, which also holds switches for *Read my order back*, *Speak updates*, and *Vibrate on updates*.

## What was ported from the pack, and where
| Pack idea | In FoodVerse |
|---|---|
| Live announcer (polite/urgent) | `core/access.jsx` `announce()`, `Announcer` on every screen; errors use `role=alert` toasts |
| Voice search | mic button in Search (`useVoice`, en-NG). It waits 1.2 s so it does not hear its own announcement |
| Voice commands ("my usual", "cart", "back") | `core/voicecmd.js` (pure, unit tested) |
| Read my order back before paying | button at Checkout. It only reads; the pay button and server confirmation are unchanged |
| Spelled-out ids and codes | `Spell` shows normal text, and a screen reader hears "F V dash 8 2 6 5 1" |
| Undo remove from cart | cart Undo button and announcement (`restoreLine`) |
| Order status read aloud, vibration | Tracking: "Hear current status", plus automatic announcements when the status changes |
| Dialog focus handling | all sheets trap Tab, move focus in, and return it on close |

## Round 2 (from the checklist review)
| Feature | Where |
|---|---|
| "Speak a command" button on every screen (screen-reader mode): find, my usual, cart, go back, how much is my order, where is my order, my last order, repeat that, stop, help | `AccessLinks` + `apps/voiceaction.js` (read-only: it only reads or moves; it never pays or changes an order) |
| Spoken labels for dishes and restaurants (name, price or rating, open/closed, allergen conflict) | `dishSay`, `restSay` in `foodkit.jsx` |
| "Hear this dish" on the dish screen | `Detail` in `customer.jsx` |
| Speaking speed (slow / normal / fast) and "Hear the last message again" | Appearance → Access (`rate`, `repeatLast`) |
| Quick delivery notes and a mic for the note | address form in `account.jsx` |

## Not used, and why
- `App.jsx` (React Native): FoodVerse is a React web PWA; its ideas were re-built, not copied.
- `server.js`, `schema.sql`, `005_menu_details.sql`, docker/nginx README: a separate Express/Postgres stack that would duplicate and conflict with the FoodVerse server. No money or data logic moved.

## Paying without speaking a secret
Voice never takes a password or card detail. For payment, use fingerprint or face (see `BIOMETRIC-PAYMENT.md`): the phone approves each payment, nothing is typed or said out loud.

## Safety
Nothing here touches payment, permissions or the server. Voice only fills the search box or opens the cart; "my usual" only puts the last order in the cart for the person to review.

## Tested here
- `tests/t_access_unit.mjs`: voice phrases and spelling.
- `tests/t_access_ui.py` (browser, now also round 2: command button, help, repeat, last order, where is my order, spoken labels): keyboard entry, mode switch, landmarks and titles, result announcements, voice search with a fake recogniser, cart Undo, order read-back, status spelling, dialog focus trap and Escape.

## Not proven here (please test with real people)
Real TalkBack/VoiceOver behaviour, real microphones and the browser's speech service (Chrome and Safari support it; Firefox does not, so the mic button is hidden there), and vibration (Android only). Suggested session: ask 3 blind users to order a meal with the screen off, then fix what they trip on.

## Recorded alert voice (added)
Alert lines are bundled mp3 clips (`src/assets/voiceclips.js`, made by `tools/voice/`). Settings → Voice and accessibility controls on/off, details, volume and voice. Urgent alerts repeat until tapped. The opening splash respects "reduce motion".
