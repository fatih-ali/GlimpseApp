# Glimpse (2027 Memory Jar)

Collect one good memory every week of 2027 inside an interactive 3D glass jar — with offline storage, photo attachments, calendar view, PDF yearbook export, and a waving black cat.

---

## Download the App

### Android (Direct APK)
1. Open **[Latest Release](https://github.com/fatih-ali/GlimpseApp/releases/latest)**.
2. Download **`Glimpse-2027.apk`**.
3. Open it on your Android phone (allow *Install unknown apps* if prompted).
4. Updates install cleanly **right on top of your existing app** — all notes and photos stay saved in native SQLite.

### iOS (iPhone / iPad)
Apple requires macOS + Xcode or a sideloader to install `.ipa` files:
- **Without a Mac**: Open the **[Actions tab](https://github.com/fatih-ali/GlimpseApp/actions)** → **Build Glimpse iOS** → download **`Glimpse-iOS-unsigned-ipa`** (`Glimpse-iOS-unsigned.ipa`) and install with **AltStore** or **Sideloadly** using your Apple ID.
- **With a Mac**: Open `ios/Glimpse.xcodeproj` in Xcode, pick your Apple ID under *Signing & Capabilities*, and press **Run (⌘R)**.

---

## How Automatic Updates Work

### 1. Native Android In-App Update Alerts (already built in!)
- Glimpse checks [`version.json`](version.json) on GitHub silently when opened (no user data ever leaves your device).
- Whenever you publish a newer release with a higher `versionCode`, existing users automatically see a quiet **Update available** banner and can tap **Update** to download the new APK in one tap.
- Users can also tap **Settings → Check for updates** anytime.

To push a new Android update:
1. Bump `versionCode` and `versionName` in `android/app/build.gradle.kts` **and** in `version.json`.
2. Build the signed release APK (from the same signing keystore so Android upgrades in place without losing data).
3. Create a new GitHub Release (e.g. `v1.0.1`), attach `Glimpse-2027.apk`, and push `version.json` to `main`.

### 2. Live Web App on Render (Instant Updates, Zero Reinstalls)
This repo includes a `render.yaml` Blueprint pointing at `web/`.
1. On **[Render Dashboard](https://dashboard.render.com/)**, click **New + → Blueprint** (or **Static Site**).
2. Connect **`fatih-ali/GlimpseApp`** (`main` branch, publish directory `web`).
3. Every push to `main` redeploys automatically — anyone opening your Render link (or adding it to their iPhone/Android home screen) gets every UI update immediately.

---

## Repository Layout

```text
GlimpseApp/
├── android/                  # Pure Android framework (Kotlin + SQLite + WebP + PrintManager)
├── ios/                      # Native Swift / WKWebView Xcode project
├── web/                      # Ready-to-deploy static web build (used by Render)
├── .github/workflows/
│   └── build-ios.yml         # Automatic macOS build -> unsigned IPA & Simulator zip
├── render.yaml               # Render Static Site Blueprint
├── version.json              # Live update manifest checked by installed Android apps
└── README.md
```

## Privacy & Storage
- **100% private & on-device**: Memories and photos are stored locally (Android: SQLite + compact WebP files with Android Auto Backup; iOS/Web: IndexedDB).
- **Zero telemetry**: The only network request the Android app ever makes is reading `version.json` to check if a newer release exists.
- **Portable keepsakes**: Export a printable **PDF yearbook** or a `.json` backup anytime from **Jar settings**.
