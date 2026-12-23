# HABARI Calculators for Android

A separate Android app project which packages the website's 34 calculators at build time. The public website and Cloudflare configuration are not modified. The app is ad-free and has no Internet permission: calculator logic, search, currency entry (manual rate), favorites, history and theme preferences work without a connection. External links open in another app only when tapped. Native navigation, result sharing, clipboard and PNG export are provided by the Android activity.

## Build on Windows or Linux
Install Android Studio (free), JDK 17, Android SDK Platform 36, and Python 3. Install Gradle 8.13 or use Android Studio with that version, opening the `android` directory as the project. From `android`:
```
gradle :app:assembleDebug :app:bundleRelease
```
APK: `app/build/outputs/apk/debug/app-debug.apk` (debug-signed, install for testing).
AAB: `app/build/outputs/bundle/release/app-release.aab` (unsigned; not ready for upload until signed with your own upload key).

The GitHub Actions Android build workflow on the dedicated branch runs the same build and uploads the two files as a workflow artifact. No release or store publishing action exists.

## Before publishing
- Test APK on real Android device with airplane mode, favorites, theme, navigation, rotation, sharing and image export.
- Confirm app ID `uk.habari.calculator`, version 1.0.0, target Android 16 / API 36, minimum Android 7.0 / API 24.
- Use Android Studio's Generate Signed Bundle flow; keep private keystore and passwords out of GitHub and chat.
- Complete Play Console declarations, review health/financial calculator content, verify privacy disclosure, store listing, screenshots and any testing requirement. Never use the debug key for production.
- App content uses a snapshot from each build; future website changes are included by rebuilding, not fetched silently.
