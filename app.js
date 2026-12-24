(function () {
  "use strict";
  const topButton = document.createElement("button");
  topButton.type = "button";
  topButton.className = "back-to-top";
  topButton.setAttribute("aria-label", "Back to top");
  topButton.title = "Back to top";
  topButton.textContent = "↑";
  topButton.hidden = true;
  document.body.append(topButton);
  const updateTop = () => { topButton.hidden = window.scrollY < 320; };
  window.addEventListener("scroll", updateTop, {passive:true});
  topButton.addEventListener("click", () => {
    window.scrollTo({top:0, behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
  });
  updateTop();
  const currencyCodes = ["USD","EUR","GBP","CAD","AUD","INR","KES","TZS","NGN","ZAR","CHF","CNY","AED","MXN","BRL"];
  const currentCurrency = () => { try {const c=localStorage.getItem("habari.currency"); return currencyCodes.includes(c)?c:"USD";} catch {return "USD";} };
  const moneyFormat = (value, unit=false) => new Intl.NumberFormat("en-US", {style:"currency",currency:currentCurrency(),...(unit?{maximumFractionDigits:6,minimumFractionDigits:2}:{})}).format(value);
  const num = new Intl.NumberFormat("en-US", {maximumFractionDigits:2});
  const format = (value, type) => {
    if (value === null) return type === "months" ? "Not reached with zero monthly contribution" : "Not defined";
    if (typeof value !== "number") return String(value);
    if (!Number.isFinite(value)) throw new Error("The result is too large. Try smaller values.");
    if (type === "money") return moneyFormat(value);
    if (type === "percent") return num.format(value) + "%";
    if (type === "months") return num.format(value) + (value === 1 ? " month" : " months");
    if (type === "bmi") return value.toFixed(1);
    if (type === "unit") return moneyFormat(value,true);
    return num.format(value);
  };
  document.querySelectorAll("form[data-calculator]").forEach(form => {
    const result = document.getElementById("result");
    const error = document.getElementById("error");
    const placeholder = result.parentElement.querySelector(".result-placeholder");
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "copy-result";
    copy.textContent = "Copy results";
    copy.hidden = true;
    const copyStatus = document.createElement("p");
    copyStatus.className = "copy-status";
    copyStatus.setAttribute("role", "status");
    copyStatus.hidden = true;
    result.after(copy, copyStatus);
    let revision = 0;
    copy.addEventListener("click", async () => {
      if (result.hidden) return;
      const version = revision;
      const lines = [...result.querySelectorAll("dl > div:not([hidden])")].map(row =>
        row.querySelector("dt").textContent + ": " + row.querySelector("dd").textContent);
      const tipNote = result.querySelector("[data-tip-note]");
      if (tipNote) lines.push(tipNote.textContent);
      const content = [document.querySelector("h1").textContent, ...lines].join("\n");
      let message;
      try {
        await navigator.clipboard.writeText(content);
        message = "Results copied.";
      } catch {
        message = "Could not copy automatically. Select and copy the results instead.";
      }
      if (version === revision) {
        copyStatus.textContent = message;
        copyStatus.hidden = false;
      }
    });
    const today = form.querySelector("[data-today]");
    if (today) {
      const d = new Date(), pad = n => String(n).padStart(2,"0");
      today.value = today.defaultValue = d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
    }
    const clear = () => {
      revision++;
      result.hidden = true;
      placeholder.hidden = false;
      copy.hidden = true;
      copyStatus.hidden = true;
      copyStatus.textContent = "";
      error.hidden = true;
      error.textContent = "";
    };
    const calculate = () => {
      clear();
      if (!form.checkValidity()) return;
      if (form.dataset.calculator === "currency" && !form.dataset.exchangeRate) return;
      try {
        const values = {};
        form.querySelectorAll("input[name], select[name]").forEach(input => {
          values[input.name] = input.type === "number" ? (!input.required && input.value === "" ? null : input.valueAsNumber) : input.value;
        });
        if (form.dataset.calculator === "currency") values.rate = Number(form.dataset.exchangeRate);
        const computed = HabariCalculators[form.dataset.calculator](values);
        const rows = [...result.querySelectorAll("[data-key]")];
        const formatted = rows.map(row => format(computed[row.dataset.key],row.dataset.format));
        rows.forEach((row,i) => { row.textContent = formatted[i]; });
        result.querySelectorAll("[data-tax-result]").forEach(row => { row.hidden = !(values.taxRate > 0); });
        result.querySelectorAll("[data-driver-result]").forEach(row => {
          row.hidden = !computed.driverMode || (row.hasAttribute("data-driver-mile") && computed.netPerMile === null)
            || (row.hasAttribute("data-driver-hour") && computed.netPerHour === null);
        });
        const tipNote = result.querySelector("[data-tip-note]");
        if (tipNote) tipNote.textContent = computed.extra
          ? computed.extra + (computed.extra === 1 ? " person pays " : " people pay ") + moneyFormat(computed.highShare) + " each; everyone else pays " + moneyFormat(computed.share) + "."
          : "Everyone pays " + moneyFormat(computed.share) + ".";
        result.hidden = false;
        copy.hidden = false;
        placeholder.hidden = true;
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
      }
    };
    document.addEventListener("habari:display-change", () => { if(!result.hidden) calculate(); });
    form.addEventListener("submit", event => { event.preventDefault(); calculate(); });
    form.addEventListener("input", clear);
    form.addEventListener("invalid",clear,true);
    form.addEventListener("reset", () => { clear(); setTimeout(calculate,0); });
    calculate();
  });
  const search = document.getElementById("tool-search");
  if (search) {
    const cards = [...document.querySelectorAll(".tool-card")], groups = [...document.querySelectorAll(".tool-group")];
    const status = document.getElementById("search-status");
    const filter = () => {
      const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      let visible = 0;
      cards.forEach(card => {
        card.hidden = !words.every(word => (card.querySelector("h3").textContent + " " + card.querySelector("p").textContent + " " + (card.dataset.keywords || "")).toLowerCase().includes(word));
        if (card.parentElement.classList.contains("tool-tile")) card.parentElement.hidden=card.hidden;
        if (!card.hidden) visible++;
      });
      groups.forEach(group => { group.hidden = !group.querySelector(".tool-card:not([hidden])"); });
      status.textContent = visible === 0 ? "No matching calculators. Try a different search." : visible+" calculator"+(visible===1?"":"s")+" available.";
    };
    const clearSearch = () => { search.value = ""; filter(); };
    search.addEventListener("input",filter);
    search.addEventListener("keydown", event => {
      if (event.key === "Escape") { clearSearch(); search.focus(); }
    });
    const clearButton = document.getElementById("clear-search");
    const resetSearch = () => { clearSearch(); search.focus(); };
    // Complete a primary pointer activation before the later click event. A
    // third-party document click handler can otherwise swallow that event.
    // Keep the native click handler for keyboard and assistive technology.
    let clearPointer = null;
    window.addEventListener("pointerdown", event => {
      clearPointer = event.isPrimary && event.button === 0 && clearButton.contains(event.target) ? event.pointerId : null;
    }, true);
    window.addEventListener("pointerup", event => {
      if (clearPointer === event.pointerId && clearButton.contains(event.target)) resetSearch();
      clearPointer = null;
    }, true);
    window.addEventListener("pointercancel", () => { clearPointer = null; }, true);
    clearButton.addEventListener("click", resetSearch);
    document.querySelectorAll(".categories a, .main-nav a[href*=\"#\"]").forEach(link => link.addEventListener("click", clearSearch));
    filter();
  }
})();


;(() => {
 const search = document.getElementById("tool-search");
 if (!search) return;
 document.addEventListener("keydown", event => {
  if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.target.closest("input,textarea,select,[contenteditable]")) {
   event.preventDefault(); search.focus();
  }
 });
})();
