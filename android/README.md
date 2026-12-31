# My Grateful Jar — Android App

Android Studio project wrapping **My Grateful Jar (2027)** with all original web assets bundled offline (`index.html`, `styles.css`, `app.js`, `jar-canvas.js`, `sound.js`, `storage.js`, `cat-meow.mp3`, inline SVGs, and variable fonts `Fraunces`, `Instrument Serif`, `Inter`, and `Newsreader`), plus native Android polish.

## Native Android Features
- **Exact 1:1 diorama & physics**: runs the original 3D cel-shaded glass jar, porcelain lid, hanging twine tag, gravity-physics pastel slips, waving black cat, bouncing smiley ball, sweeping daylight shadow, and Web Audio synthesis + `cat-meow.mp3`.
- **100% offline**: served from `app/src/main/assets/www/` over `https://appassets.androidplatform.net/` via `LocalAssetHandler.kt` (including HTTP Range support for audio playback and offline-bundled `.woff2` fonts).
- **Touch adaptations**: tap the black cat to wave, hop, blink & meow; tap the yellow smiley ball to bounce it; tap/drag the jar lid and body smoothly; mobile-sized touch targets and copy (`android-bridge.css` & `android-bridge.js`).
- **Shake-to-swirl**: `ShakeDetector.kt` uses the accelerometer (with gravity high-pass filtering and cooldown) to shake the jar physically.
- **Native haptics**: gentle tactile feedback on jar shake, note drop, lid open/close, random pick, cat pet, and ball bounce.
- **Native photo picker & JSON backup**: wires `<input type="file">` to Android's photo/document picker, and routes backup export through Storage Access Framework (`ACTION_CREATE_DOCUMENT`).
- **Back button & native dialogs**: Back closes lightbox → dropdown → settings → reader edit/reader → jar drawer before exiting; `window.confirm` / `window.alert` render as native Android dialogs.
- **Edge-to-edge & keyboard handling**: passes safe-area insets into CSS custom properties and resizes cleanly above the soft keyboard.
- **Adaptive launcher icon**: custom cel-shaded glass jar with pastel notes and cream tag, plus monochrome themed icon (Android 13+) and legacy PNG fallbacks (API 24–25).

## Open & Run in Android Studio
1. Open Android Studio and choose **Open**.
2. Select the folder `MyGratefulJarAndroid`.
3. Wait for Gradle sync to finish (configured for Gradle 8.10.2, AGP 8.7.3, Kotlin 1.9.20, `compileSdk = 35`, `minSdk = 24`).
4. Select a connected Android device or create/start an Android Emulator (API 26+ recommended) and click **Run ▶**.

## Command-Line Build
```powershell
.\gradlew.bat assembleDebug
```
The built APK is output to `app\build\outputs\apk\debug\app-debug.apk`.
