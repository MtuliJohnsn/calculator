# Play Console draft declarations — owner confirmation required

- App: HABARI Calculators; package `uk.habari.calculator`; Tools category; free app, no ads or in-app purchases.
- App access: all features available without an account, no special instructions.
- Data safety: proposed **no data collected or shared by the app**, based on the absence of an Internet permission, networking/analytics/advertising libraries, and use of local-only calculations/preferences. User-initiated exports, share intents and outside-app support email are explained in the privacy policy. No account creation, so no account deletion URL. Reconfirm against your exact final signed build and any future changes.
- Personal and sensitive inputs (health/financial) are processed on-device. Local app data can be removed by clearing app data; explicit exports/copies can persist elsewhere. No remote data transmission by the app itself.
- Health apps declaration: disclose BMI screening and educational energy expenditure estimate; select the matching nutrition/weight-management or wellness category in the live form. Not medical diagnosis, treatment, health records, medical-device functionality or Health Connect integration. Do not certify "no health features."
- Financial features declaration: disclose informational loan, mortgage, investment, debt, and budgeting estimators. Review the "Other" support-services option; explain calculations only, no lending, loan facilitation, payments, investment management, credit reporting or personalized advice. Do not describe the app as a lender or trading platform.
- Target audience: proposed 18+ given adult health and financial content. Owner must confirm intended audience and complete IARC content-rating questionnaire; do not invent a rating.
- Privacy policy: `privacy-policy.html` is the exact Android-specific text, also embedded in the app. **A public, stable, non-editable HTTPS webpage URL for this policy must be confirmed before submission.** The existing website is deliberately unchanged. Do not submit the web-only privacy policy as a substitute. No hosting is activated by this preparation.
- Play Console account: registration, developer identity/device verification (if applicable), closed testing, content declarations and approval must be completed by the owner. New personal accounts created after Nov 13, 2023 normally need 12 opted-in testers for 14 continuous days before applying for production access. Emulator testing is not a substitute.
- Production upload signature: generate and retain your own upload key locally; do not use a CI smoke-test key, debug key, password or private credential in the public repository.

Current guidance:
https://support.google.com/googleplay/android-developer/answer/10787469
https://support.google.com/googleplay/android-developer/answer/10144311
https://support.google.com/googleplay/android-developer/answer/14738291
https://support.google.com/googleplay/android-developer/answer/13849271
https://support.google.com/googleplay/android-developer/answer/14151465
https://support.google.com/googleplay/android-developer/answer/9866151
https://developer.android.com/studio/publish/app-signing
