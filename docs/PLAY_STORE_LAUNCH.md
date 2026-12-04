# Moss & Kettle — Google Play Store Launch Playbook

Welcome to launching your first cozy indie idle game on Google Play! Every production ID and setup step has been isolated into a handful of clear spots so you never have to hunt through game code.

---

## 1. Before You Touch Production IDs: What's Already Ready
- **Package ID (Permanent on Google Play):** `com.mossandkettle.game`
- **Target API Level:** `compileSdk 36` / `targetSdk 36` (Android 16 compliant)
- **Google Play Billing Library:** `9.1.0` (`MossBillingPlugin.java`)
- **Google Play Games Services v2:** `21.0.0` (`MossGamesPlugin.java` with Cloud Snapshots + Achievements)
- **AdMob Rewarded Ads + UMP GDPR Consent:** `@capacitor-community/admob` configured with **Google Official Test IDs** so you can test right now without risking AdMob policy bans!
- **Monotonic Clock Anti-Cheat:** `MossClockPlugin.java` (`SystemClock.elapsedRealtime()`) prevents device clock tampering on offline reserves.

> **IMPORTANT:** Never click real live ads on your own test phone once you switch to production AdMob IDs—always keep test devices registered or `useTestAds = true` during development.

---

## 2. Create Your Upload Keystore (Run Once, Keep Safe Forever)
Google Play manages final distribution signing via **Play App Signing**, and you sign `.aab` uploads with your **Upload Keystore**.

Run from the project root:
```powershell
.\scripts\android-release.ps1 -InitKeystore
```
This creates `android/moss-upload-keystore.jks` and `android/keystore.properties` (excluded from Git via `.gitignore`). **Back up `moss-upload-keystore.jks` and its passwords somewhere safe** (password manager / encrypted USB).

---

## 3. Step-by-Step in Google Play Console

### Step A: Create App & Upload First Closed Test Build
1. Open [Google Play Console](https://play.google.com/console) → **Create app**.
   - **App name:** `Moss & Kettle`
   - **App or game:** `Game`
   - **Free or paid:** `Free`
2. Go to **Testing → Closed testing → Manage track → Create new release**.
3. When prompted for **Play App Signing**, click **Continue** (let Google manage your app signing key).
4. Build your signed `.aab` locally:
   ```powershell
   .\scripts\android-release.ps1 -BuildAab
   ```
   Upload `android/app/build/outputs/bundle/release/app-release.aab`.

> **Personal Developer Account Rule:** New personal Play Console accounts (created after Nov 2023) must run a **Closed Test with at least 12 opted-in testers continuously for 14 days** before applying for Production access. Share your Closed Testing opt-in link with friends/communities (Reddit `r/AndroidClosedTesting` is great for mutual testing!).

---

## 4. Hook Up AdMob (Optional Rewarded Video Ads)
1. Sign up at [admob.google.com](https://admob.google.com) using the same Google account.
2. Add your app (`Android` → `Moss & Kettle`), and copy your **AdMob App ID** (`ca-app-pub-xxxxxxxxxxxxxxxx~yyyyyyyyyy`).
3. Create **one Rewarded Ad Unit** (e.g., `Lantern Surge & Harvest`) and copy its **Ad Unit ID** (`ca-app-pub-xxxxxxxxxxxxxxxx/zzzzzzzzzz`).
4. Set up **Privacy & messaging → GDPR (European regulations)** and publish a consent message (our app automatically calls `AdMob.requestConsentInfo()` + `showConsentForm()` on boot).
5. Plug your real IDs into:
   - `android/app/src/main/res/values/strings.xml` → `<string name="admob_app_id">...</string>`
   - `src/config/storeConfig.ts` → set `useTestAds: false` and fill `prodAppId` & `prodRewardedAdUnitId`.
6. Once live on Google Play, link your Play Store listing inside AdMob (**App settings → Link to Google Play**).

---

## 5. Hook Up Google Play Billing (Ethical Supporter Packs)
1. In Play Console → **Setup → Payments profile**, verify your Merchant / Tax / Payout bank details.
2. After uploading your first `.aab` to Closed Testing (which includes `BILLING` permission), go to **Monetize → Products → One-time products** and create these **3 exact Product IDs**:
   - `ad_free_supporter` — *Moss & Kettle Supporter Pass* (Suggested: `$3.99`)
   - `cozy_starter_pack` — *Briarwick Starter Satchel* (Suggested: `$1.99`)
   - `seasonal_hat_trunk` — *Moonlit Tailor's Trunk* (Suggested: `$2.99`)
3. Add your personal Gmail under **Setup → License testing** so you can test IAP purchases for free during Closed Testing!

---

## 6. Hook Up Play Games Services v2 (Free Cloud Sync & Trophies)
1. In Play Console → **Grow → Play Games Services → Setup and management → Configuration**.
2. Choose **No, my game doesn't use Google APIs yet** → create the Play Games project.
3. Under **Credentials**, add your Android app (`com.mossandkettle.game`) using the **SHA-1 fingerprint** from **Play App Signing** (plus your local debug/upload SHA-1 for testing!).
4. Enable **Saved Games** in Configuration!
5. Copy the numeric **Project ID** (12 digits) into `android/app/src/main/res/values/strings.xml`:
   ```xml
   <string translatable="false" name="game_services_project_id">YOUR_12_DIGIT_ID</string>
   ```
6. Create 8 Achievements in Play Console and paste their `CgkI...` IDs into `src/config/storeConfig.ts` (`gpgsAchievements`).

---

## 7. Store Listing, Privacy Policy & Data Safety Checklist
- **Store Art Ready in `assets-store/`:**
  - `play-store-icon-512.png` (512×512 App Icon)
  - `feature-graphic-1024x500.png` (1024×500 Feature Graphic, ready to upload)
  - Capture 4–6 vertical phone screenshots from your emulator or phone (or preview captures)!
- **Privacy Policy URL:** Upload `docs/privacy-policy.html` to free GitHub Pages (or any static site) and paste its public HTTPS URL into Play Console → **App content → Privacy policy**.
- **Data Safety Declarations (Accurate to our code):**
  - *Does your app collect or share any required user data types?* **Yes** (due to Google AdMob & Play Games Services SDKs).
  - Declare:
    - **Device or other IDs** (Advertising ID used by Google AdMob for optional rewarded ads; encrypted in transit).
    - **App activity / App interactions & Diagnostics** (Google AdMob & Play Billing / Play Games Services).
    - **Purchase history** (Google Play Billing IAP restoration).
    - Local game progress stays on-device unless the player signs into Play Games Cloud Save.
  - **Ads Declaration:** Select **Yes, my app contains ads**.
  - **Target Audience:** Select **13+ / General Audiences** (recommended unless building a strict Google Families-certified kids app, which restricts standard AdMob!).
