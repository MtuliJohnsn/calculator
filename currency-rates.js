/* Daily USD-base reference rates. No amounts or selected currencies leave the browser. */
(function (root) {
  "use strict";
  const CODES = Object.freeze(["USD","EUR","GBP","CAD","AUD","INR","KES","TZS","NGN","ZAR","JPY","CHF","CNY","AED","MXN","BRL"]);
  const endpoint = "https://open.er-api.com/v6/latest/USD";
  const cacheKey = "habari.fx.v2";
  const validCode = code => typeof code === "string" && /^[A-Z]{3}$/.test(code);
  const positive = n => typeof n === "number" && Number.isFinite(n) && n > 0;
  function validate(data, now = Date.now()) {
    if (!data || data.result !== "success" || data.base_code !== "USD" || !data.rates ||
        typeof data.rates !== "object" || Array.isArray(data.rates) ||
        data.rates.USD !== 1 || !CODES.every(code => positive(data.rates[code]))) throw new Error("Invalid exchange rates.");
    const last = data.time_last_update_unix, next = data.time_next_update_unix;
    if (!Number.isSafeInteger(last) || !Number.isSafeInteger(next) || last <= 0 ||
        last * 1000 > now + 300000 || next <= last || next - last > 172800 ||
        next * 1000 <= now || next * 1000 > now + 172800000) throw new Error("Exchange rates are expired or undated.");
    return {result:"success",base_code:"USD",rates:Object.fromEntries(Object.entries(data.rates).filter(([code,value])=>validCode(code)&&positive(value))),
      time_last_update_unix:last,time_next_update_unix:next};
  }
  function availableCodes(snapshot) {
    return Object.keys(snapshot?.rates || {}).filter(code=>validCode(code)&&positive(snapshot.rates[code])).sort();
  }
  function crossRate(snapshot, from, to) {
    if (!validCode(from) || !validCode(to)) throw new Error("Select valid currencies.");
    if (from === to && (CODES.includes(from) || positive(snapshot?.rates?.[from]))) return 1;
    if (!snapshot || !positive(snapshot.rates?.[from]) || !positive(snapshot.rates?.[to])) throw new Error("Exchange rate unavailable.");
    const rate = snapshot.rates[to] / snapshot.rates[from];
    if (!positive(rate)) throw new Error("Exchange rate unavailable.");
    return rate;
  }
  const localNames = {FOK:"Faroese Króna",GGP:"Guernsey Pound",IMP:"Isle of Man Pound",JEP:"Jersey Pound",KID:"Kiribati Dollar",TVD:"Tuvaluan Dollar",CNH:"Offshore Chinese Yuan"};
  let displayNames;
  try { displayNames = new Intl.DisplayNames(["en"],{type:"currency",fallback:"none"}); } catch {}
  function currencyName(code) {
    return localNames[code] || displayNames?.of(code) || code;
  }
  async function fetchRates(fetcher = fetch) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetcher(endpoint, {signal:controller.signal, cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});
      if (!response.ok) throw new Error("Exchange rate service unavailable.");
      return validate(await response.json());
    } finally { clearTimeout(timeout); }
  }
  const api = {CODES,validate,availableCodes,currencyName,crossRate,fetchRates};
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  const form = document.querySelector('form[data-calculator="currency"]');
  if (!form) return;
  const from = form.elements.from, to = form.elements.to;
  const submit = form.querySelector('button[type="submit"]'), status = document.getElementById("fx-status");
  const asOf = document.getElementById("fx-as-of");
  let snapshot = null, pending = null, timer, optionSignature;
  try { snapshot = validate(JSON.parse(localStorage.getItem(cacheKey))); } catch {}
  const current = () => {
    try { return snapshot ? validate(snapshot) : null; } catch { return null; }
  };
  const timestamp = n => new Date(n * 1000).toISOString().replace("T"," ").replace(".000Z"," UTC");
  function clearRate(message) {
    delete form.dataset.exchangeRate;
    form.dispatchEvent(new Event("input",{bubbles:true}));
    submit.disabled = true;
    asOf.textContent = "";
    status.textContent = message;
  }
  function updateOptions(data) {
    const codes = data ? availableCodes(data) : CODES;
    const signature = codes.join(",");
    if (signature === optionSignature) return;
    optionSignature = signature;
    const choices = codes.map(code=>({code,name:currencyName(code)}))
      .sort((a,b)=>a.name.localeCompare(b.name,"en") || a.code.localeCompare(b.code));
    for (const [select,defaultCode] of [[from,"USD"],[to,"EUR"]]) {
      const selected = select.value || defaultCode;
      const options = choices.map(({code,name})=>new Option(name+" ("+code+")",code,code===defaultCode,code===selected));
      if (!codes.includes(selected)) {
        const unavailable = new Option(currencyName(selected)+" ("+selected+") — unavailable",selected,false,true);
        unavailable.disabled = true;
        options.push(unavailable);
      }
      select.replaceChildren(...options);
      select.value = selected;
    }
  }
  function showRate() {
    const data = current();
    if (data) updateOptions(data);
    if (from.value !== to.value && !data) return false;
    try { form.dataset.exchangeRate = String(crossRate(data || snapshot,from.value,to.value)); }
    catch { clearRate("Selected currency is unavailable. Choose another currency or select Retry rates."); return true; }
    const stamp = from.value === to.value ? "Same currency — no rate needed" : timestamp(data.time_last_update_unix);
    asOf.textContent = stamp;
    status.textContent = from.value === to.value ? stamp : "Reference rates updated: " + stamp + " · " + availableCodes(data).length + " currencies";
    submit.disabled = false;
    form.requestSubmit();
    clearTimeout(timer);
    if (from.value !== to.value) {
      timer = setTimeout(refresh, Math.max(1, data.time_next_update_unix*1000-Date.now()));
    }
    return true;
  }
  async function refresh() {
    if (showRate()) return;
    clearRate("Loading current reference rates…");
    if (!pending) {
      pending = fetchRates().then(data => {
        snapshot = data;
        try { localStorage.setItem(cacheKey,JSON.stringify(data)); } catch {}
      }).finally(() => { pending = null; });
    }
    try {
      await pending;
      if (!showRate()) clearRate("Current exchange rates are unavailable. Select Retry rates.");
    } catch {
      if (!showRate()) clearRate("Current exchange rates are unavailable. Select Retry rates.");
    }
  }
  // Guard submissions after expiry, including keyboard submissions.
  form.addEventListener("submit", event => {
    if (!form.dataset.exchangeRate || (from.value !== to.value && !current())) {
      event.preventDefault();
      event.stopImmediatePropagation();
      refresh();
    }
  }, true);
  from.addEventListener("change",refresh);
  to.addEventListener("change",refresh);
  form.addEventListener("reset",() => { delete form.dataset.exchangeRate; setTimeout(refresh,0); });
  document.getElementById("fx-retry").addEventListener("click",refresh);
  document.getElementById("fx-swap").addEventListener("click",() => {
    [from.value,to.value] = [to.value,from.value];
    refresh();
  });
  window.addEventListener("focus",() => { if (from.value !== to.value && !current()) refresh(); });
  updateOptions(current());
  refresh();
})(typeof globalThis !== "undefined" ? globalThis : this);
