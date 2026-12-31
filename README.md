# Glimpse (2027 Memory Jar)

Collect one good memory every week of 2027 inside an interactive 3D glass jar — with offline storage, photo attachments, calendar view, PDF yearbook export, and a waving black cat.

---

## Download & Install

### Android (Direct APK)
1. Open **[Latest Release](https://github.com/fatih-ali/GlimpseApp/releases/latest)**.
2. Download **`Glimpse-2027.apk`**.
3. Open it on your Android phone (allow *Install unknown apps* if prompted).
4. Future updates install cleanly **right on top of your existing app** — all notes and photos stay saved in native SQLite.

### iOS (iPhone / iPad)
**Option A — Easiest for anyone (no computer, instant updates):**
1. Open your deployed Render URL in **Safari**.
2. Tap the **Share** button → **Add to Home Screen** → **Add**.
3. Glimpse opens full-screen from your Home Screen with its own icon and updates automatically whenever you push changes to GitHub.

**Option B — Full native iOS app (`.ipa` with Taptic haptics & shake):**
Apple requires macOS + Xcode or a sideloader to install `.ipa` files:
- **Without a Mac**: Download **`Glimpse-iOS-unsigned.ipa`** directly from **[Latest Release](https://github.com/fatih-ali/GlimpseApp/releases/latest)** (no GitHub login needed) and install with **AltStore** or **Sideloadly** using your Apple ID. *(Free Apple ID installs refresh every 7 days; paid Apple Developer accounts support TestFlight/App Store with no expiry.)*
- **With a Mac**: Open `ios/Glimpse.xcodeproj` in Xcode, pick your Apple ID under *Signing & Capabilities*, and press **Run (⌘R)**.

---

## How Updates Work

### Native Android APK Updates (GitHub Releases + In-App Alert)
- Glimpse checks [`version.json`](version.json) silently when opened (no user data ever leaves your device).
- When you bump `versionCode` + `versionName` in `android/app/build.gradle.kts` **and** `version.json`, build the APK from the **same signing key**, and publish a new GitHub Release with `Glimpse-2027.apk`, existing users automatically see an **Update available** banner inside the app.
- Every newly published GitHub Release also triggers **Build Glimpse iOS** to automatically attach a fresh `Glimpse-iOS-unsigned.ipa` to that same release page.

### Live Web App on Render (Instant Updates, Zero Reinstalls)
This repo includes a `render.yaml` Blueprint pointing at `web/`.
1. On **[Render Dashboard](https://dashboard.render.com/)**, create a **Static Site** connected to **`fatih-ali/GlimpseApp`**.
2. Set **Branch:** `main`, **Build Command:** *(blank)*, **Publish Directory:** `web`.
3. Every push to `main` redeploys automatically — anyone using your Render URL (or Safari/Chrome *Add to Home Screen*) gets every change immediately.

---

## Repository Layout

```text
GlimpseApp/
├── android/                  # Pure Android framework (Kotlin + SQLite + WebP + PrintManager)
├── ios/                      # Native Swift / WKWebView Xcode project
├── web/                      # Static web app for Render (+ iPhone Home Screen icon/manifest)
├── .github/workflows/
│   └── build-ios.yml         # macOS Xcode build -> attaches unsigned IPA to GitHub Releases
├── render.yaml               # Render Static Site Blueprint
├── version.json              # Live update manifest checked by installed Android apps
└── README.md
```

## Privacy & Storage
- **100% private & on-device**: Memories and photos stay local (Android: SQLite + compact WebP files with Auto Backup; iOS/Web: IndexedDB).
- **Zero telemetry**: The only network request the Android app makes is reading `version.json` to check if a newer release exists.
- **Portable keepsakes**: Export a printable **PDF yearbook** or a `.json` backup anytime from **Jar settings**.
