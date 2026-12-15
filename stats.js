// MONACHI visit counter (GoatCounter: free, no cookies, no personal data).
// Set GOATCOUNTER in config.js to your GoatCounter code (e.g. "monachi") to switch it on.
(function () {
  const code = (window.MONACHI || {}).GOATCOUNTER;
  if (!code || /^(localhost|127\.)/.test(location.hostname)) return;
  const ev = (name, title) => { const gc = window.goatcounter; if (gc && gc.count) gc.count({ path: name, title: title || name, event: true }); else (ev.q = ev.q || []).push([name, title]); };
  const s = document.createElement("script");
  s.async = true; s.src = "https://gc.zgo.at/count.js"; s.dataset.goatcounter = "https://" + code + ".goatcounter.com/count";
  s.onload = () => { const q = ev.q || []; ev.q = []; setTimeout(() => q.forEach((a) => ev(a[0], a[1])), 500); };
  document.head.appendChild(s);

  // Partner shop QR codes: ?ref=SHOPCODE
  const ref = new URLSearchParams(location.search).get("ref");
  if (ref && /^[A-Za-z0-9-]{2,30}$/.test(ref)) ev("shop-scan-" + ref.toUpperCase(), "Shop poster scan: " + ref.toUpperCase());

  // Button clicks
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a, button"); if (!a) return;
    const t = (a.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40), h = a.getAttribute("href") || "";
    let name = "";
    if (a.matches("[data-locked]")) name = "click-book-locked";
    else if (a.id === "submit-btn") name = "click-pay-now";
    else if (a.matches("[data-book], #bb-btn")) name = "click-book";
    else if (/explore/i.test(t)) name = "click-explore-gala";
    else if (h.includes("wa.me")) name = "click-whatsapp";
    else if (h.includes("instagram.com")) name = "click-instagram";
    else if (h.includes("facebook.com")) name = "click-facebook";
    else if (h.startsWith("tel:")) name = "click-call";
    else if (h.startsWith("mailto:")) name = "click-email";
    else if (a.matches("[data-oopen], .offers-tab") || /see all offers/i.test(t)) name = "click-offers";
    if (name) ev(name, t || name);
  }, true);
})();
