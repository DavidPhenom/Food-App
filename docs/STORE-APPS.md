# Putting FoodVerse in the Google Play Store and the Apple App Store

The same app is wrapped with Capacitor (`capacitor.config.json`, app id `ng.foodverse.app`; change it before the first upload if your final name needs another id).

## What you must have (these cannot be done for you)
- Google Play developer account (one-time US$25). Apple Developer Program (US$99 a year) and a Mac or the free `ios.yml` Mac runner.
- A Firebase project (free): Android app with the same package id, download `google-services.json`; for iPhone add the APNs key in Firebase.
- Your real server address in `public/config.js` (`api`), and on the server `FV_CORS=https://your-site,https://localhost,capacitor://localhost` (several addresses are allowed; the one that asks is echoed back).

## Android (automatic)
1. GitHub repository → Settings → Secrets: `GOOGLE_SERVICES_JSON_B64` (`base64 -w0 google-services.json`).
2. Actions → **android** → Run workflow. Download `foodverse-debug-apk` and install it on a phone to test everything, including push.
3. For the store: make a keystore once (`keytool -genkeypair -v -keystore release.jks -alias foodverse -keyalg RSA -keysize 2048 -validity 10000`), keep it safe forever, add secrets `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`. Run again; download `foodverse-release-aab` and upload it in Play Console (internal testing first).

## iPhone
Actions → **ios** produces the Xcode project and proves it compiles. Open it in Xcode on a Mac, set your team, add the Push Notifications capability, archive and upload to App Store Connect (TestFlight first).

## Push on phones
`FCM_SERVICE_ACCOUNT` on the server = the Firebase service-account JSON on one line (Firebase → Project settings → Service accounts → Generate key). Inside the store app the phone registers itself; Admin → Outside services shows how many devices are registered. Installed web app users keep using web push (needs HTTPS).

## Store review things that often stop apps
A public privacy policy page, a way to delete an account in the app, accurate data-safety answers (photos for verification go to a verification provider), and no demo accounts or "demo" wording in the build (`production: true` in `config.js`).
