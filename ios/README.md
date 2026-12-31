# Glimpse for iOS (2027)

Native Swift / `WKWebView` iOS port of **Glimpse**, matching the Android app feature-for-feature with zero external dependencies, 100% offline storage, and iOS-specific WebKit and ProMotion optimizations.

> **Important (Windows note):** Apple requires **macOS + Xcode** (or a macOS CI runner) to compile and sign an iOS `.ipa`. This folder is a complete, ready-to-build Xcode project with an included GitHub Actions macOS build workflow so you can build an unsigned `.ipa` even without owning a Mac.

## Feature Parity with Android
- **Empty-jar new-user launch** + auto-opening fixed-size (`472px`) **6-slide interactive Welcome & User Guide** with live animated 3D black cat and unclipped buttons
- **3D glass jar diorama**: orbit, tap lid to open, throw-in folded note animation, volumetric 3D velvety black cat (`hai!`, petting + meow), bouncy yellow smiley ball, updated pencil
- **CoreMotion accelerometer shake** (`ShakeDetector.swift`): exact port of Android's gravity-filtered 2-peak detector (`13.2 m/s²`, `650ms` touch-shake suppression)
- **Pre-warmed Taptic Engine haptics** (`HapticsManager.swift`): `light`, `medium`, `shake`, and `150ms`-throttled `tick`
- **Unified handmade cotton-rag masonry wall**, headings-only preview, uncropped natural ratios, EXIF orientation preservation, single calm header, collapsible search, monthly Calendar view
- **Heirloom reader card** with dating-app-style native touch swipe deck
- **Custom pastel Date & Week modals** (no ugly system popups)
- **Offline storage & assets** (`LocalAssetSchemeHandler.swift` serving `glimpse://localhost/` with byte-range audio support, `IndexedDB`, `localStorage`, all 7 bundled `.woff2` fonts)
- **Photo library / Camera attachments** (`NSCameraUsageDescription` + `NSPhotoLibraryUsageDescription`)
- **Backup export & import** via native iOS Share Sheet (`UIActivityViewController` — Save to Files, AirDrop, iCloud Drive) with iPad popover support
- **Matching Glimpse icon & cream splash** (`1024×1024` opaque RGB `AppIcon`, `#FEF8E8` `LaunchScreen.storyboard`)

## iOS-Specific Smoothness & Polish
- **Zero-latency native `AVAudioPlayer` cat meow** using `AVAudioSession.Category.ambient` (`mixWithOthers`) so silent mode is respected and background music keeps playing
- **No forced Safari auto-zoom** on `<input>` / `<textarea>` focus (`ios-bridge.css` enforces `16px` minimum input size)
- **No long-press callout menus, rubber-band outer bounce, or header shift on keyboard focus**
- **Smooth keyboard animation** synced with iOS keyboard curve so the composer card rises cleanly above the keyboard
- **Safe-area aware** for Dynamic Island, notch, Home Indicator, and iPad Split View
- **120Hz ProMotion frame-rate-independent canvas** (`dpr` capped at `2`, GPU-promoted cards/sheet, `-webkit-overflow-scrolling: touch`, WebContent process termination recovery)

## Option 1: Build & Install on a Mac (Xcode)
1. Copy `GlimpseiOS/` to a Mac with **Xcode 15 or 16**.
2. Open `Glimpse.xcodeproj`.
3. Select the **Glimpse** target → **Signing & Capabilities** → pick your Apple ID **Team** (free Apple ID works for personal device installs; paid Apple Developer account needed for TestFlight / App Store).
4. Change `PRODUCT_BUNDLE_IDENTIFIER` (`com.glimpse.memoryjar`) if Xcode reports it is already taken.
5. Connect your iPhone (iOS 15.0+) or pick an iOS Simulator and press **Run (⌘R)**.

## Option 2: Build an Unsigned `.ipa` Without a Mac (GitHub Actions)
1. Push the contents of `GlimpseiOS/` to a GitHub repository.
2. Open the **Actions** tab → **Build Glimpse iOS** → **Run workflow**.
3. Wait ~3 minutes for `macos-15` to finish, then download **`Glimpse-iOS-unsigned-ipa`** (`Glimpse-iOS-unsigned.ipa`).
4. Sideload the `.ipa` onto your iPhone with **AltStore** or **Sideloadly** (using your Apple ID), or distribute via Xcode on a Mac for TestFlight.

## Keeping Web Assets in Sync with Android
After making any future web asset change in `MyGratefulJarAndroid`, run on Windows:
```powershell
.\GlimpseiOS\sync-www.ps1
```
This copies the updated `www` files while keeping `ios-bridge.css` and `ios-bridge.js` wired into `index.html`.
