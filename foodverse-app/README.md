# FoodVerse (React + Vite + Tailwind)

Working prototype of all four roles: Customer, Restaurant, Courier and Chef. Customers can order food, hire a private chef, or hire a caterer (10 to 400+ guests) under a contract that enforces their allergen, diet and privacy rules. Royal Taste Catering is run from the Restaurant app (Orders > Catering enquiries); other caterers respond automatically.

    npm install
    npm run dev          # http://localhost:5173
    npm run build        # production build in dist/

Demo accounts (password `foodverse`): samuel@, royal@, chuks@, amaka@foodverse.app.
Use the "Auto-play other roles" switch in the studio sidebar to watch a whole order or booking by yourself.

Structure
- src/store      shared state, persisted to localStorage (swap for an API later)
- src/engine     contract.js (clauses, escrow, hash-chained ledger, allergen checks), match.js (dish matching, search)
- src/apps       one file per role, plus auth, account and hire screens
- src/core       UI kit, icons, illustrations, router
- tests          Playwright checks (set FV_URL to the built index.html)

Honest limits: the chef and catering contracts is an in-app agreement with simulated escrow and a tamper-evident log, not a blockchain and not legal advice.
Real payments, escrow, ID checks and push notifications need backend services.

Demo notes: auto-play is on by default, so whichever role you are not playing answers for itself. On phones the app fills the screen and the studio controls sit behind the Demo button at the top.
