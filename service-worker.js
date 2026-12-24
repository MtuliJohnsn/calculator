/* Only public site files are cached, never calculator entries. */
const CACHE="habari-professional-20261223-fx-world-v2";
const ASSETS=[
  "/",
  "/rental-property-calculator.html",
  "/rent-vs-buy-calculator.html",
  "/paycheck-calculator.html",
  "/retirement-calculator.html",
  "/roi-calculator.html",
  "/mortgage-calculator.html",
  "/credit-card-payoff.html",
  "/salary-calculator.html",
  "/profit-margin.html",
  "/final-grade-calculator.html",
  "/tip-calculator.html",
  "/contact.html",
  "/inflation-calculator.html",
  "/cd-interest-calculator.html",
  "/break-even-calculator.html",
  "/tdee-calorie-calculator.html",
  "/privacy.html",
  "/loan-calculator.html",
  "/debt-payoff-planner.html",
  "/age-calculator.html",
  "/dti-ratio-calculator.html",
  "/percentage-calculator.html",
  "/currency-converter.html",
  "/sales-commission-calculator.html",
  "/stripe-paypal-fee-calculator.html",
  "/gpa-calculator.html",
  "/savings-goal-calculator.html",
  "/emergency-fund.html",
  "/compound-interest.html",
  "/unit-price-calculator.html",
  "/electricity-cost-calculator.html",
  "/discount-calculator.html",
  "/bmi-calculator.html",
  "/about.html",
  "/auto-loan-calculator.html",
  "/fuel-cost-calculator.html",
  "/freelance-rate.html",
  "/style.css?v=20261222-professional",
  "/app.js?v=20261222-professional",
  "/calculators.js?v=20261222-professional",
  "/features.js?v=20261222-professional",
  "/app.js?v=20261223-fx-world",
  "/calculators.js?v=20261223-fx-world",
  "/currency-rates.js?v=20261223-fx-world",
  "/favicon.svg",
  "/favicon.ico",
  "/favicon.png",
  "/apple-touch-icon.png",
  "/manifest.webmanifest",
  "/pwa-192.png",
  "/pwa-512.png"
];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("habari-")&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=="GET"||url.origin!==self.location.origin)return;
  const key=url.pathname+url.search;
  const known=ASSETS.includes(key)||ASSETS.includes(url.pathname);
  if(!known)return;
  if(request.mode==="navigate"){
    event.respondWith(fetch(request).then(response=>{
      if(response.ok){const clone=response.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(url.pathname,clone)));}
      return response;
    }).catch(async()=>await caches.match(url.pathname)||await caches.match("/")||Response.error()));
  }else event.respondWith(caches.match(request).then(cached=>cached||fetch(request)));
});
