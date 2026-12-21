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
  const usd = new Intl.NumberFormat("en-US", {style:"currency",currency:"USD"});
  const num = new Intl.NumberFormat("en-US", {maximumFractionDigits:2});
  const format = (value, type) => {
    if (value === null) return type === "months" ? "Not reached at $0/month" : "Not defined";
    if (typeof value !== "number") return String(value);
    if (!Number.isFinite(value)) throw new Error("The result is too large. Try smaller values.");
    if (type === "money") return usd.format(value);
    if (type === "percent") return num.format(value) + "%";
    if (type === "months") return num.format(value) + (value === 1 ? " month" : " months");
    if (type === "bmi") return value.toFixed(1);
    if (type === "unit") return "$" + value.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:6});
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
      const lines = [...result.querySelectorAll("dl > div")].map(row =>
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
      try {
        const values = {};
        form.querySelectorAll("input[name]").forEach(input => {
          values[input.name] = input.type === "number" ? input.valueAsNumber : input.value;
        });
        const computed = HabariCalculators[form.dataset.calculator](values);
        const rows = [...result.querySelectorAll("[data-key]")];
        const formatted = rows.map(row => format(computed[row.dataset.key],row.dataset.format));
        rows.forEach((row,i) => { row.textContent = formatted[i]; });
        const tipNote = result.querySelector("[data-tip-note]");
        if (tipNote) tipNote.textContent = computed.extra
          ? computed.extra + (computed.extra === 1 ? " person pays " : " people pay ") + usd.format(computed.highShare) + " each; everyone else pays " + usd.format(computed.share) + "."
          : "Everyone pays " + usd.format(computed.share) + ".";
        result.hidden = false;
        copy.hidden = false;
        placeholder.hidden = true;
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
      }
    };
    form.addEventListener("submit", event => { event.preventDefault(); calculate(); });
    form.addEventListener("input", clear);
    form.addEventListener("invalid",clear,true);
    form.addEventListener("reset", () => setTimeout(calculate,0));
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
    document.getElementById("clear-search").addEventListener("click", () => { clearSearch(); search.focus(); });
    document.querySelectorAll(".categories a, .main-nav a[href*=\"#\"]").forEach(link => link.addEventListener("click", clearSearch));
    filter();
  }
})();

;(() => {
 const form = document.getElementById("contact-form");
 if (!form) return;
 const status = document.getElementById("contact-status");
 const button = form.querySelector('button[type="submit"]');
 form.addEventListener("submit", async event => {
  event.preventDefault();
  if (button.disabled) return;
  button.disabled = true; button.textContent = "Sending..."; status.textContent = "";
  try {
   const response = await fetch("/api/contact", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(form))),signal:AbortSignal.timeout(20000)});
   const result = await response.json();
   status.textContent = result.message || "Unable to send your message.";
   if(response.ok && result.success === true) form.reset();
  } catch { status.textContent = "Unable to send your message. Please try again or email support@habari.uk."; }
  finally {button.disabled = false;button.textContent = "Send message";}
 });
})();

;(() => {
 const search = document.getElementById("tool-search");
 if (!search) return;
 const cards = [...document.querySelectorAll(".tool-card")];
 const panel = document.getElementById("popular-tools");
 if (panel) {
  const list = panel.querySelector(".popular-links");
  for (const path of ["mortgage-calculator.html","loan-calculator.html","percentage-calculator.html","age-calculator.html"]) {
   const card = cards.find(c => c.getAttribute("href") === path);
   if (!card) continue;
   const link = document.createElement("a");
   link.href = path; link.textContent = card.querySelector("h3").textContent;
   list.append(link);
  }
  panel.hidden = !list.children.length;
 }
 document.addEventListener("keydown", event => {
  if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.target.closest("input,textarea,select,[contenteditable]")) {
   event.preventDefault(); search.focus();
  }
 });
})();
