# Habari Calculators
Combine all types of calculators to make them easy for people to use.

A static, dependency-free website with 34 free calculators. All calculator inputs
and calculations stay in the browser; no API keys, sign-up, or build step.

## Run locally

From this directory, run `python3 -m http.server 8000` and open
`http://localhost:8000/` in a browser.

## Test

- `node --test tests/calculators.test.cjs tests/worker.test.mjs`
- `python3 tests/site_test.py`

For optional browser smoke tests, install Playwright (`python3 -m pip install playwright==1.62.0`), install Chromium (`python3 -m playwright install chromium`), then run `python3 tests/browser_smoke.py`. The test-only GitHub Actions workflow runs the calculation, static and browser tests. It does not deploy.
The pure engine lives in `calculators.js`, form bindings, keyword search and local clipboard copying in `app.js`, optional local preferences, sharing and saved results in `features.js`, and
the pages are static HTML. All calculators have explanations and related tools.

## Hosting and SEO

The intended domain, as specified by the existing robots.txt, is
`https://calculator.habari.uk/`. Sitemap and canonical tags use this domain and the
existing HTML paths; validate any host-specific URL redirects before publishing.
Both discount calculator URL extensions work, with the .html version canonical. The calculator site uses its own navigation and does not link to the main HABARI domain or sibling projects.
Contact uses the existing public email address without claiming an unimplemented form
submission. Google AdSense is the only configured advertising provider; its publisher verification and ads.txt entry are retained. No advertising scripts are enabled. The offline app refreshes its public cache on update and retires legacy push advertising registrations. The installable app caches public site files, while favorite/recent links and explicitly saved calculation results stay on the device. Currency denomination does not change input amounts; the currency converter retrieves daily public reference rates from ExchangeRate-API without a key, caches them in browser storage until expiry, and never sends entered amounts or currency selections. The converter automatically lists all valid currencies supplied by the API and displays their names and codes.

Financial outputs are illustrative, not individualized advice. BMI is an adult
screening calculation, not a diagnosis. Each calculator states its assumptions.
