# HABARI Calculators for Android

A separate Android app project which packages the website's 34 calculators at build time. The public website and Cloudflare configuration are not modified. The app is ad-free and has no Internet permission: calculator logic, search, currency entry (166 bundled currency codes; manual rate and optional fee), favorites, history and theme preferences work without a connection. External links open in another app only when tapped. Native navigation, result sharing, clipboard and PNG export are provided by the Android activity.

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

## Emulator testing (no Android phone required)
The build workflow also runs Android instrumentation on API 30 and API 36 standard Ubuntu runners. ADB enables airplane mode and disables Wi-Fi and cellular data before the tests. The test launches the installed app and exercises all 34 screens in its real WebView, checks salary output, native clipboard/navigation, outgoing share and document-export Android intents (intercepted without sharing or saving outside the test), and verifies persistent favorites, saved results and theme. Reports, device logs and available screenshots are uploaded as separate workflow artifacts. The emulator matrix is not proof of compatibility with every Android device or WebView version.

## Google Play submission preparation
See [play-store/README.md](play-store/README.md) for the store listing, app-specific privacy policy, disclosures and local signing instructions. CI creates a submission ZIP after all build, browser and Android emulator tests pass. No production signing key, paid service or upload to Google Play is configured.

The Android PR workflow runs the original offline smoke test plus a separate 27-test real-WebView regression suite (22 independent engine fixtures, 5 screen/native navigation tests). The browser smoke suite also checks manual USD-to-UGX conversion while blocking external requests. The Android branch retains user-entered rates rather than live network rates; the codes reflect the website provider coverage fixture, not a live-rate feed. Exact decimal arithmetic relies on BigInt support in the installed Android System WebView (tested on the API 30/36 matrix; older API 24 devices need a compatible, updated WebView).
