# HABARI Calculators — Google Play preparation

## Package contents
- `app-release-unsigned.aab`: verified unsigned release bundle; sign locally before uploading.
- `app-debug.apk`: installable test APK, not intended for Google Play.
- `app-icon.png`: 512×512 RGBA icon; `feature-graphic.png`: 1024×500 RGB promotional graphic; `screenshots/`: actual installed Android emulator screen captures, not generated mockups.
- `listing.json`, `DISCLOSURES.md`, `privacy-policy.html`, and `sign-release.ps1`.
- `validation.txt`: generated checks; does not imply Play approval.

## Local production signing (Windows)
Install a free JDK (e.g. the JDK supplied with Android Studio), add its bin folder to PATH, and unpack this package. From PowerShell in the package folder run:
```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\sign-release.ps1 -UnsignedBundle .\app-release-unsigned.aab
```
If you already have an upload key for this app, reuse it; pass its local path with `-Keystore` if necessary. The script prompts before creating a new private key and does not store passwords. Answer the certificate questions accurately and keep a secure private backup of the keystore and password. You can alternatively use Android Studio's Generate Signed Bundle flow; keep the upload key under your control. The generated signed AAB is not uploaded automatically. Use Play App Signing and upload only the signed AAB, never the keystore. A CI-only disposable signing key may be used to test the signature process; no CI test-signed bundle or private key is delivered.

## Submission checklist
1. Review the listing copy, screenshots, app icon and feature graphic.
2. Host and verify the app-specific privacy policy on an approved stable public HTTPS webpage. The current website has not been changed and no new host has been activated.
3. Create/open your Google Play developer account, confirm identity and any applicable device verification. Do not pay unless ready.
4. Enter app name, Tools category, contact details and descriptions. Review all declarations against the signed build, including health, financial features, data safety, ads and target audience. Complete content-rating questionnaire.
5. Upload the locally signed AAB to the appropriate test track. Meet any personal-account closed testing requirements before applying for production access. Run the Play pre-launch report if available.
6. Only submit for production review after you explicitly approve.
