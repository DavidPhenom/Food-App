# What must be translated in FoodVerse

Counts are rough minimums from a pattern scan of the code (lines of visible text); the real number is higher.

## A. Screen text (about 3,900 pieces)
Customer app ~880 · Restaurant ~200 · Courier ~115 · Chef ~130 · Partner application ~36 · Shared screens ~170 · Admin console ~2,300 (translate last; staff may stay in English).
Buttons, titles, subtitles, tabs, menus, empty states, placeholders, labels, aria-labels (screen-reader text), help and info panels ("Why flags can miss things"), the per-screen notes.

## B. Messages produced by the app logic (about 690)
Store errors (~620), notifications and push titles (~70), toasts, confirm dialogs. Server error messages (~300) come back to the phone and must be keyed, not sent as English sentences.

## C. Content that is data, not code
Dish names, descriptions, ingredient and allergen names, categories, cuisine tags, restaurant and chef bios and taglines, caterer packages, offer names, FAQ and help articles, onboarding stories, rulebook and contract clauses.
Decide per item: translated by FoodVerse (platform text) vs entered by the restaurant (their own language; offer a "translate" helper).

## D. Legal and safety text (needs a qualified translator, not machine only)
Terms and privacy, allergy disclaimers and warnings, chef and caterer contracts, consent texts, refund and dispute rules, platform rules. A wrong translation of an allergy warning is a safety risk.

## E. Formats that change with language and country
Dates and times, 24h or 12h, week start, numbers, currency (NGN symbol, other currencies), phone formats, addresses, units (g, kg, ml), plurals ("1 item / 2 items"), ordinal and relative time ("5 min ago"), names and initials, right-to-left layout if Arabic is added.

## F. Things sent outside the app
Push notifications, receipts and invoices, emails and SMS (when added), PDF and CSV exports and their column headings, order timeline wording, payment-provider screens.

## G. Words that must keep one meaning
A glossary: order, hire, booking, contract, rider/courier, payout, collection code, allergen, severe allergy. The same word must be used the same way everywhere.

## H. Not text but still needs checking
Images that contain words, icons with cultural meaning, colours used as meaning, text that grows longer in other languages (buttons and tabs must not break), sorting of names, search that matches the local language and spelling variants (e.g. Yoruba, Hausa, Igbo, Pidgin food names).

## How to do it properly
1. Move every visible string into key files (one per language) instead of inline text.
2. Use a message format that handles plurals and inserted values.
3. Translate B and E with keys, C per item, D with a human translator.
4. Add a pseudo-language test (long, accented text) to catch broken layouts before real translations arrive.
5. Start with one language, customer app first, then restaurant and courier, then admin.
