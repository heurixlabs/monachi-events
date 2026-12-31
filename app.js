// MONACHI Events — page logic.
// Online mode (BACKEND_URL + RAZORPAY_KEY_ID set): book → Razorpay → instant Party Pass, email, alerts.
// Manual mode (not set yet): book → WhatsApp message → UPI QR → pass sent by MONACHI.

const M = window.MONACHI;
const BACKEND = M.BACKEND_URL;
const ONLINE = Boolean(BACKEND && M.RAZORPAY_KEY_ID);
const $ = (s, r = document) => r.querySelector(s);
const rupee = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const waLink = (text, to = M.WHATSAPP) => "https://wa.me/" + (to || "") + "?text=" + encodeURIComponent(text);
const closed = (e) => Boolean(e.closes && Date.now() > Date.parse(e.closes));
// "opens": the event is visible with prices, but nobody can book before this time (Code.gs refuses orders too).
const notYet = (e) => Boolean(e && e.opens && Date.now() < Date.parse(e.opens));
const opensDate = (e) => new Date(e.opens).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const open = M.EVENTS.filter((e) => e.status === "open" && !closed(e));
// Events with their own landing page (layout "gala") are booked ONLY on that page: every other page links there instead.
const ownPage = (e) => Boolean(e && e.layout === "gala" && e.slug);
const landingUrl = (e, hash = "") => `${ROOT}${e.slug}/${hash}`;
const soon = M.EVENTS.filter((e) => e.status === "soon");
const evById = (id) => M.EVENTS.find((e) => e.id === id);
const cleanPhone = (v) => { let p = String(v || "").replace(/\D/g, ""); if (p.length === 12 && p.startsWith("91")) p = p.slice(2); if (p.length === 11 && p.startsWith("0")) p = p.slice(1); return p; };
const phoneOk = (p) => /^[6-9]\d{9}$/.test(p);
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

// Event pages live one folder down (e.g. /halloween/) and set data-root="../" and data-event on <html>.
const ROOT = document.documentElement.dataset.root || "";
const EVENT_ID = document.documentElement.dataset.event || "";
const asset = (p) => (p && !/^(https?:|data:)/.test(p) ? ROOT + p : p);
const pageUrl = (e) => (M.SITE_URL || "") + (e.slug ? e.slug + "/" : "");
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';

function dateBadge(e) {
  if (!e.start) return `<span class="datebadge tba" aria-hidden="true"><b>DATE</b><span>TBA</span></span>`;
  const d = new Date(e.start);
  const ist = new Date(d.getTime() + (330 + d.getTimezoneOffset()) * 60000); // show the India date
  return `<span class="datebadge" aria-hidden="true"><b>${MONTHS[ist.getMonth()]}</b><span>${ist.getDate()}</span></span>`;
}
function whenRow(e) {
  return `<div class="when-row">${dateBadge(e)}<span class="wtxt"><b>${esc(e.date || e.when || "Date to be announced")}</b><small>${esc(e.time || (e.date ? "" : "We'll announce the date soon"))}</small></span></div>`;
}
function venueRow(e) {
  if (!e.venue) return "";
  return `<div class="when-row"><span class="pin">${PIN}</span><span class="wtxt"><b>${esc(e.venue)}${e.city ? ", " + esc(e.city) : ""}</b>${e.mapUrl ? `<a class="maplink" href="${e.mapUrl}" target="_blank" rel="noopener">Open in Google Maps ↗</a>` : ""}</span></div>`;
}
function countdownEl(e) { return e.start ? `<div class="countdown" data-start="${e.start}" data-end="${e.end || e.start}" aria-live="polite"></div>` : ""; }
function tickCountdowns() {
  const now = Date.now();
  document.querySelectorAll(".countdown").forEach((el) => {
    const st = Date.parse(el.dataset.start), en = Date.parse(el.dataset.end);
    if (now >= en) { el.className = "countdown done"; el.textContent = "This event has ended"; return; }
    if (now >= st) { el.className = "countdown done"; el.textContent = "Happening now!"; return; }
    let m = Math.floor((st - now) / 60000); const d = Math.floor(m / 1440); m -= d * 1440; const h = Math.floor(m / 60); m -= h * 60;
    el.className = "countdown";
    el.innerHTML = `<span class="cd-l">Starts in</span>` + [[d, "days"], [h, "hours"], [m, "mins"]].map(([v, l]) => `<span class="cd-u"><b>${v}</b><i>${l}</i></span>`).join("");
  });
}
const gcalDate = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
function calendarMenu(e) {
  if (!e.start) return "";
  const details = `${e.lede || ""}\nBook: ${pageUrl(e)}`;
  const where = [e.venue, e.city].filter(Boolean).join(", ");
  const g = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent("MONACHI · " + e.title) +
    "&dates=" + gcalDate(e.start) + "/" + gcalDate(e.end || e.start) + "&details=" + encodeURIComponent(details) + "&location=" + encodeURIComponent(where);
  return `<span class="calmenu"><button class="btn btn-line btn-sm" type="button" data-cal="${e.id}" aria-expanded="false">📅 Add to calendar</button>
    <span class="menu" hidden><a href="${g}" target="_blank" rel="noopener">Google Calendar</a><button type="button" data-ics="${e.id}">Apple / Outlook (.ics file)</button></span></span>`;
}
function downloadIcs(e) {
  const stamp = gcalDate(new Date().toISOString());
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MONACHI//Events//EN", "BEGIN:VEVENT", `UID:${e.id}@monachi-events`, `DTSTAMP:${stamp}`,
    `DTSTART:${gcalDate(e.start)}`, `DTEND:${gcalDate(e.end || e.start)}`, `SUMMARY:MONACHI · ${e.title}`,
    `LOCATION:${[e.venue, e.city].filter(Boolean).join(", ").replace(/,/g, "\\,")}`, `DESCRIPTION:Book: ${pageUrl(e)}`, `URL:${pageUrl(e)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = `MONACHI-${e.slug || e.id}.ics`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function hostedBox() {
  const num = "+91 " + M.WHATSAPP.slice(2, 7) + " " + M.WHATSAPP.slice(7);
  return `<span class="eyebrow">Hosted by</span>
    <div class="who"><span><b>MONACHI</b><br><small>Crafting Celebrations</small></span></div>
    <div class="links"><a href="https://www.instagram.com/${M.INSTAGRAM}/" target="_blank" rel="noopener">Instagram @${esc(M.INSTAGRAM)}</a>${M.FACEBOOK ? `<a href="${M.FACEBOOK}" target="_blank" rel="noopener">Facebook</a>` : ""}<a href="https://wa.me/${M.WHATSAPP}" target="_blank" rel="noopener">WhatsApp ${num}</a><a href="mailto:${M.EMAIL}">${esc(M.EMAIL)}</a></div>`;
}

/* ---------- Pass pricing (events with "passes"; Code.gs repeats this and has the final say) ---------- */
const offerNow = (e) => (e.offers || []).find((o) => Date.now() <= Date.parse(o.until)) || null;
const groupNow = (e) => (e.groups || []).find((g) => Date.now() <= Date.parse(g.until)) || null; // group offer running today
// Wording that depends on today's offers. "Good to know": {group}, {code} and {pct} are filled in; group wording is dropped once no group offer is running
const codeOff = (e) => offerNow(e) ? "an extra 5% off, on top of the Early Bird price" : "5% off";
const knowList = (e) => { const g = groupNow(e); return e.goodToKnow.filter((t) => g || t !== "{group}").map((t) => (g ? t.replace("{group}", g.know).replace("{pct}", g.pct) : t.replace(/ If your booking qualifies.*$/, "")).replace("{code}", codeOff(e))); };
const passPrice = (e, p) => { const o = offerNow(e); return Math.round(p.price * (100 - (o ? o.pct : 0)) / 100); };
const fromPrice = (e) => Math.min(...e.passes.map((p) => passPrice(e, p)));
function quote(e, qty, coupon) {
  const off = offerNow(e), lines = []; let sub = 0, full = 0, count = 0;
  e.passes.forEach((p) => { const n = qty[p.id] || 0; if (!n) return; const unit = passPrice(e, p); lines.push({ p, n, unit }); sub += unit * n; full += p.price * n; count += n; });
  const guests = e.passes.reduce((n, p) => n + p.slots.length * (qty[p.id] || 0), 0); // paying guests; under-5s are free and not counted
  const fam = e.passes.filter((p) => p.family).reduce((n, p) => n + (qty[p.id] || 0), 0);
  const g = groupNow(e), groupOn = Boolean(g && (g.family ? fam >= g.family : guests >= g.guests));
  let disc = 0, discLabel = "";
  if (groupOn) { disc = Math.round(sub * g.pct / 100); discLabel = `Group offer (${g.family ? g.family + "+ family packages" : g.guests + "+ guests"}) −${g.pct}%`; }
  else if (coupon) { disc = Math.round(sub * coupon.pct / 100); discLabel = `Coupon ${coupon.code} −${coupon.pct}%`; }
  return { off, lines, full, sub, disc, discLabel, total: sub - disc, count, groupOn };
}
function passTable(e) {
  const o = offerNow(e);
  return `${o ? `<span class="offer">${esc(o.label)} · ${esc(o.note)}</span>` : ""}
    <ul class="ptable">${e.passes.map((p) => `<li><span><b>${esc(p.label)}</b><small>${esc(p.admits)}</small></span><span class="pp">${o ? `<s>${rupee(p.price)}</s>` : ""}<b>${rupee(passPrice(e, p))}</b></span></li>`).join("")}
      <li><span><b>Kids under 5</b><small>No pass needed</small></span><span class="pp"><b>Free</b></span></li></ul>`;
}

async function api(action, data) {
  const res = await fetch(BACKEND, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, ...data }) });
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || "Something went wrong.");
  return json;
}

/* ---------- Events ---------- */
// Poster slot: a muted, looping teaser video when the event has one (poster image as fallback), else the poster image.
function posterMedia(e, cls, w, h) {
  if (!e.teaser) return `<img class="${cls}" src="${asset(e.poster)}" alt="${esc(e.title)} poster" width="${w}" height="${h}">`;
  return `<div class="${cls} teaser">
      <video src="${asset(e.teaser)}" poster="${asset(e.teaserPoster || e.poster)}" autoplay muted loop playsinline preload="metadata" width="${w}" height="${h}" aria-label="${esc(e.title)} teaser video"></video>
      <button class="snd" type="button" data-sound aria-pressed="false" aria-label="Turn sound on">Sound on</button>
    </div>`;
}

function renderEvents() {
  $("#live-list").innerHTML = open.length ? open.map((e) => `
    <article class="ev reveal" id="${e.id}">
      <canvas class="fx" data-theme="${e.theme}" aria-hidden="true"></canvas>
      ${posterMedia(e, "poster", 720, 1080)}
      <div class="body">
        <span class="status">Booking open</span>
        <h3>${esc(e.title.split(" ").slice(0, -1).join(" "))} <em>${esc(e.title.split(" ").slice(-1)[0])}</em></h3>
        <p class="lede">${esc(e.lede)}</p>
        ${whenRow(e)}
        ${venueRow(e)}
        ${countdownEl(e)}
        <dl class="facts">${e.passes ? `
          <div><dt>Passes</dt><dd>Family packages · Couple · Adult · Teen · Child${offerNow(e) ? ` · ${esc(offerNow(e).label)} ${esc(offerNow(e).note)}` : ""}</dd></div>
          <div><dt>Dress code</dt><dd>${esc(e.dress || "Festive")}</dd></div>` : `
          <div><dt>Ages</dt><dd>${esc(e.ages)}</dd></div>
          <div><dt>Entry</dt><dd>${rupee(e.fee)} per child</dd></div>`}
        </dl>
        ${e.activities ? `<ul class="acts">${e.activities.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
        ${e.award ? `<p class="award"><b>★</b> ${esc(e.award)}</p>` : ""}
        ${e.included ? `<ul class="acts">${e.included.slice(0, 5).map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
        <div class="cta-row">${ownPage(e) ? `<a class="btn btn-orange btn-glow" href="${landingUrl(e)}">${notYet(e) ? "Explore the Gala →" : "Explore &amp; book →"}</a>${calendarMenu(e)}` : `<a class="btn btn-orange btn-glow" href="#book" data-book="${e.id}">Book now</a>${calendarMenu(e)}${e.slug ? `<a class="note" href="${ROOT}${e.slug}/">Event page →</a>` : ""}`}</div>
      </div>
    </article>`).join("") : `<p class="section-sub">New events are coming soon. Tap "Notify me" below.</p>`;

  $("#soon-list").innerHTML = soon.map((e) => `
    <article class="soon reveal" id="${e.id}">
      <div class="art${e.flyer ? " flyer" : ""}">${e.flyer ? `<button class="zoom" type="button" data-view="${asset(e.flyer)}" aria-label="View ${esc(e.title)} flyer"><img src="${asset(e.flyer)}" alt="${esc(e.title)} flyer" loading="lazy" width="900" height="1350"></button>` : e.photo ? `<img src="${asset(e.photo)}" alt="" loading="lazy">` : eventArt(e.theme)}${e.flyer ? "" : `<span class="badge">Coming soon</span>`}</div>
      <div class="txt">
        <span class="kicker">${esc(e.kicker || "")}</span>
        <h3>${esc(e.title)}</h3>
        <p>${esc(e.blurb || e.lede)}</p>
        <span class="when">${esc(e.when || "")}</span>
        <div class="actions"><button class="btn btn-ghost btn-sm" type="button" data-notify="${e.id}">Notify me</button>${e.slug ? `<a class="btn-link-sm" href="${ROOT}${e.slug}/">Details →</a>` : ""}</div>
      </div>
    </article>`).join("");
}

function renderPast() {
  $("#past-list").innerHTML = M.PAST.map((w, i) => `
    <article class="reveal">
      <div class="art" id="past-art-${i}">${w.photos.length ? `<button class="zoom" type="button" data-view="${asset(w.photos[0])}" aria-label="View ${esc(w.title)} photo"><img src="${asset(w.photos[0])}" alt="${esc(w.title)}" loading="lazy"></button>` : eventArt(w.art) + `<span class="ph-note">Photos coming soon</span>`}</div>
      <div class="txt"><h3>${esc(w.title)}</h3><p>${esc(w.detail)}</p></div>
      ${w.photos.length > 1 ? `<div class="thumbs">${w.photos.map((p, j) => `<button type="button" aria-label="Photo ${j + 1}" aria-pressed="${j === 0}" data-past="${i}" data-src="${asset(p)}"><img src="${asset(p)}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}
    </article>`).join("");
}

// Highlights: one looping film of past events beside two photo ribbons that scroll in opposite directions.
function renderHighlights() {
  const h = M.HIGHLIGHTS, box = $("#highlights");
  if (!h || !box) return;
  const tile = (p) => `<button class="hl-tile" type="button" data-view="${asset(p.src)}" aria-label="View ${esc(p.event)} photo"><img src="${asset(p.src)}" alt="${esc(p.alt || p.event)}" loading="lazy"><span>${esc(p.event)}</span></button>`;
  const half = Math.ceil(h.photos.length / 2), rows = [h.photos.slice(0, half), h.photos.slice(half)];
  $("#hl-film").innerHTML = `<video src="${asset(h.video)}" poster="${asset(h.poster)}" autoplay muted loop playsinline preload="metadata" width="720" height="900" aria-label="Highlights film of past MONACHI events"></video>`;
  // each track holds its photos twice so the loop is seamless; the copy is hidden from screen readers
  $("#hl-ribbons").innerHTML = rows.map((r, i) => `
    <div class="hl-row${i ? " rev" : ""}"><div class="hl-track">${r.map(tile).join("")}<div class="hl-dup" aria-hidden="true">${r.map(tile).join("")}</div></div></div>`).join("");
  $("#hl-ribbons").querySelectorAll(".hl-dup button").forEach((b) => (b.tabIndex = -1));
  $("#hl-tags").innerHTML = [...new Set(h.photos.map((p) => p.event))].map((t) => `<span>${esc(t)}</span>`).join("");
}

function renderEventPage(e) {
  if (e.layout === "gala" && e.status === "open" && typeof renderGala === "function") return renderGala(e);
  const t = (typeof PASS_THEMES !== "undefined" && PASS_THEMES[e.theme]) || { bg1: "#26305E", bg2: "#11152E" };
  const isOpen = e.status === "open", img = e.poster || e.flyer;
  const hero = $("#event-hero");
  hero.style.background = `radial-gradient(120% 80% at 70% 0%, ${t.bg1}, ${t.bg2})`;
  hero.innerHTML = `
    <canvas class="fx" data-theme="${e.theme}" aria-hidden="true"></canvas>
    <div class="wrap">
      <div class="left">
        ${e.teaser ? posterMedia(e, "hero-media", 720, 1080) : img ? `<button class="zoom" type="button" data-view="${asset(img)}" aria-label="View ${esc(e.title)} poster"><img src="${asset(img)}" alt="${esc(e.title)} poster" width="900" height="1350"></button>` : eventArt(e.theme)}
        <div class="hosted">${hostedBox()}</div>
      </div>
      <div class="right">
        <span class="chip">${isOpen ? "Booking open" : esc(e.badge || "Coming soon")}${e.kicker ? " · " + esc(e.kicker) : ""}</span>
        <h1>${esc(e.title)}</h1>
        ${whenRow(e)}
        ${venueRow(e)}
        ${countdownEl(e)}
        <div class="regcard">
          <div class="rh">${isOpen ? "Registration" : esc(e.badge || "Booking opens soon")}</div>
          <div class="rb">
            ${isOpen && e.passes ? `${passTable(e)}
              <p style="margin:0;opacity:.85">Pay securely and get your passes straight away.${e.dress ? ` Dress code: <b>${esc(e.dress)}</b>.` : ""}</p>`
            : isOpen ? `<div class="price"><b>${rupee(e.fee)}</b><span>per child · ages ${esc(e.ages)}</span></div>
              <p style="margin:0;opacity:.85">Pre-booking is a must. Pay securely and get each child's Party Pass straight away.</p>`
            : `<p style="margin:0">${esc(e.soonNote || "Details and booking for this event open soon. Tap \"Notify me\" and we'll message you the moment booking opens.")}</p>`}
            <div class="actions">
              ${isOpen ? `<a class="btn btn-orange btn-glow" href="#book" data-book="${e.id}">${e.passes ? "Book your passes" : "Book your place"}</a>` : `<button class="btn btn-orange" type="button" data-notify="${e.id}">Notify me</button>`}
              ${calendarMenu(e)}
              <a class="btn btn-line btn-sm" href="${waLink(`${e.title} by MONACHI: ${pageUrl(e)}`, "")}" target="_blank" rel="noopener">Share on WhatsApp</a>
            </div>
          </div>
        </div>
        <div class="about">
          <h2>About this event</h2>
          <p>${esc(e.lede || "")}</p>
          ${e.activities ? `<h2>Highlights</h2><ul class="hl">${e.activities.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
          ${e.included ? `<h2>What's included in your pass</h2><ul class="hl">${e.included.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
          ${e.menu ? `<h2>The Gala menu</h2><dl class="menu">${e.menu.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
            <p style="opacity:.85">Unlimited servings all evening.${e.menuImage ? ` <button class="linkbtn" type="button" data-view="${asset(e.menuImage)}">View the menu card</button>` : ""}</p>` : ""}
          ${e.goodToKnow ? `<h2>Good to know</h2><ul class="hl one">${knowList(e).map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
          ${e.award ? `<p><b style="color:#FFD166">★</b> ${esc(e.award)}</p>` : ""}
          <p><a class="morelink" href="${ROOT || "./"}">See all MONACHI events, workshops and private parties →</a></p>
        </div>
      </div>
    </div>`;
  hero.hidden = false;
  document.querySelectorAll(".main-only").forEach((el) => (el.hidden = true));
  if (!isOpen) {
    $("#book").hidden = true;
    document.querySelectorAll('.top nav a[href="#book"], .top nav a[href="#mypass"]').forEach((l) => (l.href = ROOT + l.getAttribute("href")));
  }
}

function renderParties() {
  $("#party-cards").innerHTML = M.ENQUIRIES.map((q) => `<div class="party ${q.id}"><h3>${esc(q.title)}</h3><p>${esc(q.text)}</p></div>`).join("");
  $("#q-type").innerHTML = M.ENQUIRIES.map((q) => `<option value="${q.id}">${esc(q.title)}</option>`).join("") + `<option value="other">Something else</option>`;
}

/* ---------- Booking form ---------- */
let kidSeq = 0;
function kidRow() {
  const i = kidSeq++, d = document.createElement("div"); d.className = "child";
  d.innerHTML = `<label for="kid-name-${i}">Child's name<input id="kid-name-${i}" data-k="name" autocomplete="off"></label>
    <label for="kid-age-${i}">Age<input id="kid-age-${i}" data-k="age" inputmode="numeric" maxlength="2"></label>
    <button type="button" class="rm" aria-label="Remove child">×</button>`;
  $(".rm", d).addEventListener("click", () => { d.remove(); syncKids(); });
  return d;
}
function addKid() { if ($("#kids").children.length < 6) $("#kids").appendChild(kidRow()); syncKids(); }
function syncKids() {
  const rows = [...$("#kids").children];
  rows.forEach((r) => ($(".rm", r).hidden = rows.length === 1));
  $("#add-kid").hidden = rows.length >= 6;
  updateTotal();
}
const currentEvent = () => evById($("#event").value) || open[0];
let qty = {}, coupon = null, passEventId = "";
function renderPassPicker(ev) {
  if (passEventId === ev.id) return;
  passEventId = ev.id; qty = { under5: 0 }; coupon = null; $("#coupon").value = ""; $("#coupon-msg").textContent = "";
  const o = offerNow(ev);
  $("#pass-offer").innerHTML = o ? `<b>${esc(o.label)}</b> ${esc(o.note)}: already taken off the prices below.` : "";
  $("#pass-offer").hidden = !o;
  const rows = ev.passes.map((p) => [p.id, p.label, p.admits + (p.separate && p.separate > p.price ? ` · save ${rupee(p.separate - p.price)} on separate passes` : ""), `${o ? `<s>${rupee(p.price)}</s>` : ""}${rupee(passPrice(ev, p))}`])
    .concat([["under5", "Little ones under 5", "Free with a paying adult · add them so we plan seats and food", "Free"]]);
  $("#pass-list").innerHTML = rows.map(([id, label, admits, price]) => `<div class="prow"><span><b>${esc(label)} <span class="pr">· ${price}</span></b><small>${esc(admits)}</small></span>
    <span class="step"><button type="button" data-q="${id}" data-d="-1" aria-label="One less ${esc(label)}">−</button><output id="q-${id}">0</output><button type="button" data-q="${id}" data-d="1" aria-label="One more ${esc(label)}">+</button></span></div>`).join("");
}
/* ---------- Guest list for pass events: lead guest (18+, Aadhaar at entry) + every guest's full name and age ---------- */
const guestVals = {}; let guestSig = "";
const ROLE = { a: [18, 99, "Adult 18+"], t: [10, 17, "Teen 10–17"], c: [5, 9, "Child 5–9"], u: [0, 4, "Under 5 · free"] };
function guestSlots(ev) {
  const slots = [], label = (id) => (ev.passes.find((p) => p.id === id) || {}).label || id;
  ev.passes.forEach((p) => { for (let i = 0; i < (qty[p.id] || 0); i++) [...(p.slots || "a")].forEach((r, j) => slots.push({ key: `${p.id}-${i}-${j}`, role: r, pass: `${label(p.id)}${qty[p.id] > 1 ? " " + (i + 1) : ""}` })); });
  for (let i = 0; i < (qty.under5 || 0); i++) slots.push({ key: `u-${i}`, role: "u", pass: "Under 5" });
  const lead = slots.findIndex((x) => x.role === "a");
  if (lead >= 0) slots[lead].lead = true;
  return slots;
}
function renderGuests(ev) {
  const slots = guestSlots(ev), sig = slots.map((x) => x.key).join("|");
  if (sig === guestSig) return; guestSig = sig;
  let n = 1;
  $("#guests").innerHTML = slots.length ? slots.map((x) => x.lead
    ? `<div class="guest lead"><small>Guest 1 · Lead guest · ${esc(x.pass)}</small><span class="ro">The lead guest's name and age are filled in above.</span></div>`
    : `<div class="guest" data-slot="${x.key}" data-role="${x.role}" data-pass="${esc(x.pass)}"><small>Guest ${++n} · ${esc(x.pass)} · ${ROLE[x.role][2]}</small>
        <label>Full name<input data-g="name" autocomplete="off" value="${esc((guestVals[x.key] || {}).name || "")}"></label>
        <label>Age<input data-g="age" inputmode="numeric" maxlength="2" value="${esc((guestVals[x.key] || {}).age || "")}"></label></div>`).join("")
    : `<p class="small">Choose your passes above, then add each guest here.</p>`;
}
$("#guests").addEventListener("input", (ev) => {
  const row = ev.target.closest("[data-slot]"); if (!row) return;
  const k = row.dataset.slot; guestVals[k] = guestVals[k] || {}; guestVals[k][ev.target.dataset.g] = ev.target.value;
});
function readGuests(ev) {
  const slots = guestSlots(ev); let bad = "";
  if (!slots.some((x) => x.lead)) return { bad: "The lead guest (18+) needs an adult place: add a family package, a Couple package or an Adult pass." };
  const guests = [];
  $("#guests").querySelectorAll("[data-slot]").forEach((row) => {
    const [min, max] = ROLE[row.dataset.role], n = $('[data-g="name"]', row), a = $('[data-g="age"]', row);
    const name = n.value.trim().replace(/\s+/g, " "), ageTxt = a.value.trim(), age = parseInt(ageTxt, 10);
    const nameOk = /[A-Za-z\u0900-\u097F]{2,}/.test(name), ageOk = /^\d{1,2}$/.test(ageTxt) && age >= min && age <= max;
    n.setAttribute("aria-invalid", String(!nameOk)); a.setAttribute("aria-invalid", String(!ageOk));
    if (!nameOk) bad = bad || "Enter the full name of every guest.";
    if (!ageOk) bad = bad || `Check the ages: ${ROLE[row.dataset.role][2].split(" · ")[0].toLowerCase()} must be ${min}–${max}.`;
    guests.push({ name, age, pass: row.dataset.pass });
  });
  return { bad, guests };
}
function updateTotal() {
  const ev = currentEvent(); if (!ev) return;
  const isPass = Boolean(ev.passes);
  $("#kids-box").hidden = isPass; $("#pass-box").hidden = !isPass; $("#coupon-box").hidden = !isPass; $("#breakdown").hidden = !isPass;
  $("#guest-box").hidden = !isPass; $("#lead-age-wrap").hidden = !isPass;
  const rules = isPass && ev.entryRules; $("#rules-box").hidden = !rules;
  if (rules && $("#rules-list").dataset.ev !== ev.id) { $("#rules-list").innerHTML = ev.entryRules.map((r) => `<li>${esc(r)}</li>`).join(""); $("#rules-list").dataset.ev = ev.id; }
  $('label[for="parent"]').firstChild.textContent = isPass ? "Lead guest's full name" : "Parent's name";
  $("#venue-box").innerHTML = `<span class="eyebrow">Venue</span><b>${esc(ev.venue)}</b><span class="small">${esc(ev.date)} · ${esc(ev.time)}</span>`;
  if (isPass) {
    renderPassPicker(ev); renderGuests(ev);
    Object.keys(qty).forEach((k) => { const o = $("#q-" + k); if (o) o.textContent = qty[k]; });
    const q = quote(ev, qty, coupon);
    $("#total-label").textContent = q.count ? `${q.count} ${q.count === 1 ? "pass" : "passes"}${qty.under5 ? ` + ${qty.under5} under 5 (free)` : ""}` : "Choose at least one pass";
    $("#total").textContent = rupee(q.total);
    const rows = q.lines.map((l) => `<div><span>${l.n} × ${esc(l.p.label)} @ ${rupee(l.unit)}</span><span>${rupee(l.n * l.unit)}</span></div>`);
    if (q.off && q.full > q.sub) rows.push(`<div class="save"><span>${esc(q.off.label)} already applied</span><span>you save ${rupee(q.full - q.sub)}</span></div>`);
    if (q.disc) rows.push(`<div class="save"><span>${esc(q.discLabel)}</span><span>−${rupee(q.disc)}</span></div>`);
    if (q.groupOn && coupon) rows.push(`<div><span>Code ${esc(coupon.code)} noted: your ${groupNow(ev).pct}% group offer is already applied (one offer per booking)</span><span></span></div>`);
    $("#breakdown").innerHTML = rows.join("");
    return;
  }
  const n = $("#kids").children.length;
  $("#total-label").textContent = `${n} ${n === 1 ? "child" : "children"} × ${rupee(ev.fee)}`;
  $("#total").textContent = rupee(n * ev.fee);
  $("#kids-legend").textContent = `Children attending (ages ${ev.ages})`;
  $("#venue-box").innerHTML = `<span class="eyebrow">Venue</span><b>${esc(ev.venue)}</b><span class="small">${esc(ev.date)} · ${esc(ev.time)}</span>`;
}
function setErr(id, msg) { $("#" + id + "-err").textContent = msg; $("#" + id).setAttribute("aria-invalid", msg ? "true" : "false"); return !msg; }
function validate() {
  const ev = currentEvent(); let ok = true;
  const parent = $("#parent").value.trim();
  ok = setErr("parent", parent.length < 2 ? "Please enter your name." : "") && ok;
  const phone = cleanPhone($("#phone").value);
  ok = setErr("phone", phoneOk(phone) ? "" : "Enter a 10-digit Indian mobile number.") && ok;
  const email = $("#email").value.trim();
  ok = setErr("email", (ONLINE ? emailOk(email) : !email || emailOk(email)) ? "" : (ONLINE ? "Enter your email. Your Party Pass is sent here." : "Check the email address.")) && ok;
  if (ev.passes) {
    const q = quote(ev, qty, coupon);
    $("#pass-err").textContent = q.count ? "" : "Choose at least one pass.";
    if (!q.count) ok = false;
    const leadAge = parseInt($("#lead-age").value, 10);
    ok = setErr("lead-age", /^\d{2}$/.test($("#lead-age").value.trim()) && leadAge >= 18 ? "" : "The lead guest must be 18 or older. Enter their age.") && ok;
    const g = q.count ? readGuests(ev) : { bad: "", guests: [] };
    $("#guest-err").textContent = g.bad; if (g.bad) ok = false;
    if (ev.entryRules) { const agreed = $("#rules-ok").checked; $("#rules-err").textContent = agreed ? "" : "Please tick to agree to the entry rules."; if (!agreed) ok = false; }
    if (!ok) { const bad = document.querySelector('#form [aria-invalid="true"]'); if (bad) bad.focus(); else $("#pass-box").scrollIntoView({ block: "center" }); return null; }
    const passes = {}; ev.passes.forEach((p) => { if (qty[p.id]) passes[p.id] = qty[p.id]; });
    return { eventId: ev.id, ev, parent, phone, email, passes, under5: qty.under5 || 0, coupon: q.groupOn ? $("#coupon").value.trim().toUpperCase() : coupon ? coupon.code : "", q, notes: $("#notes").value.trim(), leadAge, guests: g.guests };
  }
  let kidsBad = false;
  const kids = [...$("#kids").children].map((r) => {
    const n = $('[data-k="name"]', r), a = $('[data-k="age"]', r), age = parseInt(a.value, 10);
    const nameOk = n.value.trim().length > 0, ageOk = age >= ev.minAge && age <= ev.maxAge;
    n.setAttribute("aria-invalid", String(!nameOk)); a.setAttribute("aria-invalid", String(!ageOk));
    if (!nameOk || !ageOk) kidsBad = true;
    return { name: n.value.trim(), age };
  });
  $("#kids-err").textContent = kidsBad ? `Add each child's name and an age from ${ev.minAge} to ${ev.maxAge}.` : "";
  if (kidsBad) ok = false;
  if (!ok) { const bad = document.querySelector('#form [aria-invalid="true"]'); if (bad) bad.focus(); return null; }
  return { eventId: ev.id, ev, parent, phone, email, kids, notes: $("#notes").value.trim() };
}

function localCode(ev) { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)]; return `MON-${ev.code}-${s}`; }

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const b = validate(); if (!b) return;
  if (notYet(b.ev)) { const m = $("#form-msg"); m.className = "msg err"; m.textContent = `Booking opens on ${opensDate(b.ev)}.`; return; }
  if (ONLINE) return payOnline(b);
  // Razorpay is the only way to pay. If online payment isn't configured, don't fall back to the QR flow.
  const m = $("#form-msg"); m.className = "msg err";
  m.innerHTML = `Online booking is being set up. Please try again shortly or <a href="${waLink("Hi MONACHI, I'd like to book " + b.ev.title + ".")}" target="_blank" rel="noopener">message us on WhatsApp</a>.`;
});

/* ---------- Online: Razorpay ---------- */
function loadRazorpay() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = resolve; s.onerror = () => reject(new Error("Couldn't load the payment window. Check your internet connection and try again."));
    document.head.appendChild(s);
  });
}
async function payOnline(b) {
  const btn = $("#submit-btn"), msg = $("#form-msg");
  btn.disabled = true; btn.textContent = "Opening payment…"; msg.className = "msg"; msg.textContent = "";
  try {
    await loadRazorpay();
    const order = await api("createOrder", { eventId: b.eventId, quick: Boolean(b.passes), parent: b.parent, phone: b.phone, email: b.email, kids: b.kids, passes: b.passes, under5: b.under5, coupon: b.coupon, notes: b.notes, leadAge: b.leadAge, guests: b.guests });
    if (b.q && order.amount !== b.q.total * 100) msg.textContent = `Your total is ${rupee(order.amount / 100)} (checked by our booking system).`;
    const what = b.passes ? `${b.q.count} ${b.q.count === 1 ? "pass" : "passes"}` : `${b.kids.length} ${b.kids.length === 1 ? "child" : "children"}`;
    const rzp = new window.Razorpay({
      key: M.RAZORPAY_KEY_ID, order_id: order.orderId, amount: order.amount, currency: "INR",
      name: "MONACHI Events", description: `${b.ev.title} · ${what}`,
      prefill: { name: b.parent, email: b.email, contact: "+91" + b.phone },
      notes: { booking: order.code }, theme: { color: "#1D2240" },
      config: { display: { blocks: { upi: { name: "Pay by UPI", instruments: [{ method: "upi" }] } }, sequence: ["block.upi"], preferences: { show_default_blocks: true } } }, // UPI apps + QR up front, not behind "More Options"
      handler: async (r) => {
        msg.className = "msg"; msg.textContent = `Payment received. Preparing your ${passWord(b.ev)}…`;
        try {
          const res = await api("verify", { code: order.code, razorpay_order_id: r.razorpay_order_id, razorpay_payment_id: r.razorpay_payment_id, razorpay_signature: r.razorpay_signature });
          showPasses(res.booking, true);
        } catch (err) {
          msg.className = "msg err";
          msg.textContent = `Your payment went through, but we couldn't show the pass right now. Your booking code is ${order.code}. Use "Get your pass again" below in a minute, or message us on WhatsApp.`;
        }
      },
      modal: { ondismiss: () => { msg.className = "msg err"; msg.textContent = "Payment wasn't completed. Your place isn't booked yet. Tap the button to try again. If your UPI app doesn't open, open this page in Chrome or Safari, or WhatsApp us on 72170 54807."; } }
    });
    rzp.on("payment.failed", (r) => { msg.className = "msg err"; msg.textContent = (r.error && r.error.description ? r.error.description + ". " : "") + "No money was taken. Please try again."; });
    rzp.open();
  } catch (err) {
    msg.className = "msg err"; msg.textContent = err.message || "Something went wrong. Please try again.";
  } finally {
    btn.disabled = false; btn.textContent = "Continue to payment";
  }
}

/* ---------- Pass display, PDF, sharing ---------- */
let lastPasses = null;
async function showPasses(bk, fresh) {
  const ev = evById(bk.eventId) || { title: bk.eventTitle, date: bk.date, short: bk.date, time: bk.time, venue: bk.venue, theme: "monachi" };
  try { await document.fonts.load('700 60px "Fredoka"'); await document.fonts.load('600 30px "Poppins"'); } catch (_) {}
  const gala = ev.layout === "gala";
  if (gala) { try { await Promise.all(['700 70px "Cinzel"', '400 30px "Jost"', '500 30px "Jost"', '600 30px "Jost"', 'italic 600 50px "Cormorant Garamond"'].map((f) => document.fonts.load(f))); } catch (_) {} }
  const canvases = gala ? [await galaPassCanvas(bk, ev)] : bk.kids.map((k, i) => { const c = document.createElement("canvas"); drawPass(c, { event: ev, child: k.name, age: k.age, admits: k.admits, of: k.admits ? `Pass ${i + 1} of ${bk.kids.length}` : "", parent: bk.parent, code: bk.code, passId: `${bk.code}-${i + 1}`, paid: true }); return c; });
  lastPasses = { bk, ev, canvases };
  $("#passes").innerHTML = "";
  canvases.forEach((c, i) => { const img = new Image(); img.src = c.toDataURL("image/png"); img.alt = gala ? `Gala entry pass, booking ${bk.code}` : `${bk.kids[i].admits ? "Entry pass" : "Party Pass for"} ${bk.kids[i].name}`; $("#passes").appendChild(img); });
  $("#paid h3").textContent = `You're booked! Here's your ${passWord(ev)}`;
  $("#paid-note").textContent = `Booking ${bk.code} · ${rupee(bk.amount)} paid.${bk.email ? ` A copy has been emailed to ${bk.email}.` : ""} Show the pass at the entry.`;
  $("#form").hidden = true; $("#manual").hidden = true; $("#paid").hidden = false; $("#form-msg").textContent = "";
  try { localStorage.setItem("monachi-last", JSON.stringify({ code: bk.code, phone: bk.phone })); } catch (_) {}
  if (fresh) $("#paid").scrollIntoView({ block: "start" });
}
const passWord = (ev) => (ev.layout === "gala" ? "Gala entry pass" : "Party Pass");
// The Gala has its own pass: one per booking, listing every guest.
async function galaPassCanvas(bk, ev) {
  const banner = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = ROOT + "assets/pass/nye-fireworks.jpg"; });
  const n = {}; bk.kids.forEach((k) => (n[k.name] = (n[k.name] || 0) + 1));
  const c = document.createElement("canvas");
  drawGalaPass(c, { event: ev, parent: bk.parent, code: bk.code, passes: Object.keys(n).map((k) => `${n[k]} × ${k}`).join(", "), guests: parseGuests(bk.guestList), banner });
  return c;
}
function passPdf() {
  const { jsPDF } = window.jspdf, { bk, ev, canvases } = lastPasses, size = (c) => [c.width, c.height];
  const pdf = new jsPDF({ unit: "px", format: size(canvases[0]), hotfixes: ["px_scaling"] });
  canvases.forEach((c, i) => { if (i) pdf.addPage(size(c)); pdf.addImage(c.toDataURL("image/jpeg", .92), "JPEG", 0, 0, c.width, c.height); });
  return { pdf, name: ev.layout === "gala" ? `MONACHI-Gala-Pass-${bk.code}.pdf` : `MONACHI-${bk.code}-Party-Pass.pdf` };
}
$("#dl-pdf").addEventListener("click", () => { if (!lastPasses) return; const { pdf, name } = passPdf(); pdf.save(name); });
$("#share-wa").addEventListener("click", async () => {
  if (!lastPasses) return;
  const { bk, ev } = lastPasses, { pdf, name } = passPdf();
  const text = `Our MONACHI ${passWord(ev)} for ${ev.title} (${ev.date}, ${ev.time}). Booking ${bk.code}.`;
  const file = new File([pdf.output("blob")], name, { type: "application/pdf" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text, title: `MONACHI ${passWord(ev)}` }); return; } catch (err) { if (err.name === "AbortError") return; }
  }
  pdf.save(name);
  window.open(waLink(text + " The pass PDF is attached.", ""), "_blank", "noopener");
  $("#share-msg").textContent = "The PDF has been downloaded. Attach it in the WhatsApp chat that just opened.";
});
$("#book-another").addEventListener("click", () => { $("#paid").hidden = true; $("#form").hidden = false; $("#form").reset(); passEventId = ""; guestSig = ""; Object.keys(guestVals).forEach((k) => delete guestVals[k]); $("#kids").replaceChildren(); addKid(); $("#book").scrollIntoView(); });

$("#find-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const m = $("#find-msg"), code = $("#f-code").value.trim().toUpperCase(), phone = cleanPhone($("#f-phone").value);
  if (!code || !phoneOk(phone)) { m.className = "msg err"; m.textContent = "Enter your booking code and the WhatsApp number you booked with."; return; }
  if (!ONLINE) { m.className = "msg"; m.innerHTML = `Online passes aren't switched on yet. <a href="${waLink(`Hi MONACHI, please resend my Party Pass for booking ${code}.`)}" target="_blank" rel="noopener">Ask us on WhatsApp</a>.`; return; }
  m.className = "msg"; m.textContent = "Looking up your booking…";
  try {
    const res = await api("lookup", { code, phone });
    if (res.booking.status !== "Paid") { m.className = "msg err"; m.textContent = "We found the booking, but the payment isn't complete yet. Book again to pay, or message us on WhatsApp."; return; }
    m.textContent = ""; showPasses(res.booking, true);
  } catch (err) { m.className = "msg err"; m.textContent = "We couldn't find that booking. Check the code and number, or message us on WhatsApp."; }
});

/* ---------- Manual mode: WhatsApp + UPI ---------- */
function showManual(b) {
  const code = localCode(b.ev), amt = b.kids.length * b.ev.fee;
  const lines = [`New booking request: ${b.ev.title}`, `Booking code: ${code}`, `${b.ev.date}, ${b.ev.time}`, `Venue: ${b.ev.venue}`, ``,
    `Parent: ${b.parent}`, `WhatsApp: +91 ${b.phone}`, ...(b.email ? [`Email: ${b.email}`] : []),
    ...b.kids.map((k, i) => `Child ${i + 1}: ${k.name}, age ${k.age}`), `Total: ${b.kids.length} × ${rupee(b.ev.fee)} = ${rupee(amt)}`, ...(b.notes ? [`Notes: ${b.notes}`] : [])];
  const text = lines.join("\n");
  $("#summary").textContent = text;
  $("#wa").href = waLink(text);
  $("#pay-amt").textContent = rupee(amt); $("#pay-code").textContent = code;
  $("#upi-link").textContent = `Pay ${rupee(amt)} in a UPI app`;
  $("#upi-link").href = `upi://pay?pa=${M.UPI_ID}&pn=${encodeURIComponent(M.UPI_NAME)}&am=${amt}&cu=INR&tn=${encodeURIComponent(code)}`;
  $("#wa-paid").href = waLink(`Hi MONACHI, I have paid ${rupee(amt)} for booking ${code} (${b.ev.title}). Sending the payment screenshot now.`);
  $("#form").hidden = true; $("#manual").hidden = false;
  $("#manual").scrollIntoView({ block: "start" });
}
$("#edit").addEventListener("click", () => { $("#manual").hidden = true; $("#form").hidden = false; });
function copyText(btn, text, label) {
  const done = (t) => { btn.textContent = t; setTimeout(() => (btn.textContent = label), 1800); };
  try { navigator.clipboard.writeText(text).then(() => done("Copied"), () => done("Copy not allowed")); } catch (_) { done("Copy not allowed"); }
}
$("#copy").addEventListener("click", (e) => copyText(e.currentTarget, $("#summary").textContent, "Copy details"));
$("#copy-upi").addEventListener("click", (e) => copyText(e.currentTarget, M.UPI_ID, "Copy UPI ID"));

/* ---------- Notify me ---------- */
let notifyEvent = null;
function openNotify(id) {
  notifyEvent = evById(id); $("#n-h").textContent = `Notify me: ${notifyEvent.title}`;
  $("#n-sub").textContent = `We'll message you as soon as booking opens${notifyEvent.when ? ` (${notifyEvent.when})` : ""}.`;
  $("#n-msg").textContent = ""; $("#notify").hidden = false; $("#n-name").focus();
}
$("#n-close").addEventListener("click", () => ($("#notify").hidden = true));
$("#notify").addEventListener("click", (e) => { if (e.target.id === "notify") $("#notify").hidden = true; });
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-sound]"); if (!b) return;
  const v = b.parentElement.querySelector("video"), on = v.muted;
  v.muted = !on; if (on) v.play().catch(() => {});
  b.setAttribute("aria-pressed", String(on)); b.textContent = on ? "Sound off" : "Sound on"; b.setAttribute("aria-label", on ? "Turn sound off" : "Turn sound on");
});
// Looping videos play only while on screen, and not at all for people who prefer reduced motion.
{
  const vids = () => document.querySelectorAll("video[autoplay]");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still) vids().forEach((v) => { v.removeAttribute("autoplay"); v.pause(); v.controls = true; });
  else if ("IntersectionObserver" in window) {
    const vo = new IntersectionObserver((list) => list.forEach((x) => (x.isIntersecting ? x.target.play().catch(() => {}) : x.target.pause())), { threshold: .2 });
    requestAnimationFrame(() => vids().forEach((v) => vo.observe(v)));
  }
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { $("#notify").hidden = true; $("#viewer").hidden = true; } });
$("#viewer").addEventListener("click", (e) => { if (e.target.id === "viewer" || e.target.id === "viewer-close") $("#viewer").hidden = true; });
$("#n-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const m = $("#n-msg"), name = $("#n-name").value.trim(), phone = cleanPhone($("#n-phone").value), email = $("#n-email").value.trim();
  if (name.length < 2 || !phoneOk(phone) || (email && !emailOk(email))) { m.className = "msg err"; m.textContent = "Add your name and a 10-digit WhatsApp number (and check the email, if you added one)."; return; }
  if (!BACKEND) { window.open(waLink(`Hi MONACHI, please notify me when booking opens for the ${notifyEvent.title}. Name: ${name}, WhatsApp: +91 ${phone}${email ? `, Email: ${email}` : ""}`), "_blank", "noopener"); m.className = "msg ok"; m.textContent = "Send the WhatsApp message that opened and you're on the list."; return; }
  m.className = "msg"; m.textContent = "Saving…";
  try { await api("notify", { eventId: notifyEvent.id, eventTitle: notifyEvent.title, name, phone, email }); m.className = "msg ok"; m.textContent = "You're on the list. We'll message you when booking opens."; $("#n-form").reset(); }
  catch (_) { m.className = "msg err"; m.textContent = "Couldn't save that. Please try again or message us on WhatsApp."; }
});

/* ---------- Private party enquiry ---------- */
$("#enq-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const m = $("#enq-msg"), type = $("#q-type").selectedOptions[0].textContent, name = $("#q-name").value.trim(), phone = cleanPhone($("#q-phone").value), email = $("#q-email").value.trim();
  const d = { type, name, phone, email, date: $("#q-date").value, guests: $("#q-guests").value.trim(), ageGroup: $("#q-age").value, notes: $("#q-notes").value.trim() };
  if (name.length < 2 || !phoneOk(phone) || (email && !emailOk(email))) { m.className = "msg err"; m.textContent = "Add your name and a 10-digit WhatsApp number (and check the email, if you added one)."; return; }
  if (!BACKEND) {
    window.open(waLink([`Hi MONACHI, I'd like to enquire about a ${type}.`, `Name: ${name}`, `WhatsApp: +91 ${phone}`, email && `Email: ${email}`, d.date && `Preferred date: ${d.date}`, d.guests && `Guests: ${d.guests}`, `Age group: ${d.ageGroup}`, d.notes && `Notes: ${d.notes}`].filter(Boolean).join("\n")), "_blank", "noopener");
    m.className = "msg ok"; m.textContent = "Send the WhatsApp message that opened and we'll get back to you."; return;
  }
  m.className = "msg"; m.textContent = "Sending…";
  try { await api("enquiry", d); m.className = "msg ok"; m.textContent = "Thank you! We'll call or message you within a day."; $("#enq-form").reset(); }
  catch (_) { m.className = "msg err"; m.textContent = "Couldn't send that. Please try again or message us on WhatsApp."; }
});

/* ---------- Init ---------- */
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-book]"); if (b && $("#event")) { $("#event").value = b.dataset.book; updateTotal(); }
  const n = e.target.closest("[data-notify]"); if (n) openNotify(n.dataset.notify);
  const t = e.target.closest("[data-past]");
  const z = e.target.closest("[data-view]"); if (z) { $("#viewer-img").src = z.dataset.view; $("#viewer").hidden = false; $("#viewer-close").focus(); }
  if (t) { const i = t.dataset.past; $(`#past-art-${i} img`).src = t.dataset.src; $(`#past-art-${i} .zoom`).dataset.view = t.dataset.src; t.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === t))); }
});

const PAGE_EVENT = EVENT_ID ? evById(EVENT_ID) : null;
const landingOpen = open.find(ownPage);
// old links like monachi-events/#nye-2027 go straight to the event's own page
if (!PAGE_EVENT && landingOpen && location.hash.slice(1) === landingOpen.id) location.replace(landingUrl(landingOpen, "#book"));
if (!PAGE_EVENT && landingOpen && typeof renderNyeHero === "function") renderNyeHero(landingOpen);
renderEvents(); renderPast(); renderParties(); renderHighlights();
if (PAGE_EVENT) renderEventPage(PAGE_EVENT);
const bookable = PAGE_EVENT ? (PAGE_EVENT.status === "open" && !closed(PAGE_EVENT) ? [PAGE_EVENT] : []) : open.filter((e) => !ownPage(e));
if (!bookable.length) {
  // Nothing bookable on this page: hide the booking form. If an event with its own page is open, "Book" and "My pass" go there.
  if (!PAGE_EVENT && !open.length) { $("#events").hidden = true; const ev = $('.top nav a[href="#events"]'); if (ev) ev.href = "#upcoming"; }
  $("#book").hidden = true;
  document.querySelectorAll('.top nav a[href$="#book"], .top nav a[href$="#mypass"]').forEach((a) => {
    if (landingOpen) { a.href = landingUrl(landingOpen, a.getAttribute("href").replace(/^.*#/, "#")); return; }
    a.removeAttribute("href"); a.classList.add("off"); a.setAttribute("aria-disabled", "true"); a.title = "No event is open for booking right now";
  });
}
$("#event").innerHTML = bookable.map((e) => `<option value="${e.id}">${esc(e.title)} · ${esc(e.date)}</option>`).join("");
$("#add-kid").addEventListener("click", addKid);
$("#event").addEventListener("change", updateTotal);
$("#pass-list").addEventListener("click", (e) => {
  const b = e.target.closest("[data-q]"); if (!b) return;
  const id = b.dataset.q; qty[id] = Math.max(0, Math.min(20, (qty[id] || 0) + Number(b.dataset.d)));
  $("#pass-err").textContent = ""; updateTotal();
});
$("#coupon-apply").addEventListener("click", async () => {
  const ev = currentEvent(), m = $("#coupon-msg"), code = $("#coupon").value.trim().toUpperCase();
  coupon = null;
  if (!code) { m.className = "msg"; m.textContent = ""; updateTotal(); return; }
  if (!BACKEND) { m.className = "msg err"; m.textContent = "Coupons work once online booking is on."; return; }
  m.className = "msg"; m.textContent = "Checking…";
  try {
    const r = await api("coupon", { eventId: ev.id, code });
    coupon = { code: r.code, pct: r.pct }; m.className = "msg ok";
    m.textContent = quote(ev, qty, coupon).groupOn ? `${r.code} noted. Your booking already gets ${groupNow(ev).pct}% off with the group offer. Only one offer per booking.` : `${r.code} applied: ${r.pct}% off.`;
  } catch (err) { m.className = "msg err"; m.textContent = err.message || "That code isn't valid."; }
  updateTotal();
});
$("#coupon").addEventListener("input", () => { if (coupon) { coupon = null; $("#coupon-msg").textContent = ""; updateTotal(); } });
addKid();
$("#upi-id").textContent = M.UPI_ID; $("#upi-name").textContent = M.UPI_NAME;
$("#contact-num").textContent = "+91 " + M.WHATSAPP.slice(2, 7) + " " + M.WHATSAPP.slice(7);
$("#insta").textContent = "@" + M.INSTAGRAM; $("#insta").href = `https://www.instagram.com/${M.INSTAGRAM}/`;
$("#email-hint").textContent = ONLINE ? "(your Party Pass is emailed here)" : "(optional)";
$("#submit-btn").textContent = ONLINE ? "Continue to payment" : "Review booking";
$("#book-sub").textContent = ONLINE ? "Pre-booking is a must. Pay securely online and get your Party Pass instantly." : "Pre-booking is a must. Fill this in, send it to us on WhatsApp and pay by UPI.";
$("#how-steps").innerHTML = (ONLINE ? [
  ["Fill in the form", "Your name, WhatsApp number, email and each child's name and age."],
  ["Pay securely", "UPI, cards or net banking through Razorpay."],
  ["Get your Party Pass", "Download it here, share it on WhatsApp, and find a copy in your email."],
  ["Show it at the entry", "One pass per child, with their name on it."]
] : [
  ["Fill in the form", "Your name, number and each child's name and age."],
  ["Send it on WhatsApp", "Your details arrive as a ready-made message with a booking code."],
  ["Pay by UPI", "Scan the Google Pay QR code shown after you book, then send us the screenshot."],
  ["Get your Party Pass", "Once payment is confirmed, each child gets a personal Party Pass on WhatsApp."]
]).map(([b, p]) => `<li><div><b>${b}</b><p>${p}</p></div></li>`).join("");
const h = location.hash.slice(1); if (bookable.some((e) => e.id === h)) $("#event").value = h;
updateTotal();
try { const last = JSON.parse(localStorage.getItem("monachi-last") || "null"); if (last) { $("#f-code").value = last.code; $("#f-phone").value = last.phone; } } catch (_) {}

/* ---------- Hosted by, countdowns, calendar menu, motion, phone booking bar ---------- */
$("#hosted-side").innerHTML = hostedBox();
if (typeof offersPanel === "function") offersPanel(bookable.find((e) => e.passes) || null); // offers only where that event can be booked
tickCountdowns(); setInterval(tickCountdowns, 30000);
document.addEventListener("click", (ev) => {
  const c = ev.target.closest("[data-cal]");
  document.querySelectorAll(".calmenu .menu").forEach((m) => { if (!c || m !== c.nextElementSibling) { m.hidden = true; m.previousElementSibling.setAttribute("aria-expanded", "false"); } });
  if (c) { const m = c.nextElementSibling; m.hidden = !m.hidden; c.setAttribute("aria-expanded", String(!m.hidden)); }
  const i = ev.target.closest("[data-ics]"); if (i) downloadIcs(evById(i.dataset.ics));
});
if (window.MonachiFx) MonachiFx.startAll();
document.querySelectorAll(".main-only .section-title, .party, .panel, .find, .side").forEach((el) => el.classList.add("reveal"));
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((list) => list.forEach((x) => { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }), { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
} else document.querySelectorAll(".reveal").forEach((el) => el.classList.add("in"));

const barEvent = PAGE_EVENT ? (bookable[0] || null) : open[0];
if (barEvent) {
  document.body.classList.add("has-bookbar");
  $("#bb-title").textContent = barEvent.title;
  $("#bb-sub").textContent = `${barEvent.short || barEvent.date} · ${barEvent.passes ? (offerNow(barEvent) ? offerNow(barEvent).label + " " + offerNow(barEvent).note : "passes open") : rupee(barEvent.fee) + " per child"}`;
  if (ownPage(barEvent) && barEvent !== PAGE_EVENT) { $("#bb-btn").href = landingUrl(barEvent); $("#bb-btn").textContent = notYet(barEvent) ? "Explore" : "Explore & book"; }
  else $("#bb-btn").dataset.book = barEvent.id;
  const sync = () => {
    const r = $("#book").getBoundingClientRect(), bookInView = r.top < window.innerHeight * 0.85 && r.bottom > 0;
    $("#bookbar").classList.toggle("show", window.scrollY > 420 && !bookInView);
  };
  window.addEventListener("scroll", sync, { passive: true }); window.addEventListener("resize", sync); sync();
} else $("#bookbar").remove();

/* ---------- Booking not open yet (event "opens" date): prices stay visible, every booking button is inactive ---------- */
const LOCKED = PAGE_EVENT && notYet(PAGE_EVENT) ? PAGE_EVENT : null;
if (LOCKED) {
  const label = `Booking opens ${opensDate(LOCKED)}`, SEL = "[data-book], #bb-btn, [data-ouse], #submit-btn";
  const lock = (b) => {
    if (b.dataset.locked) return;
    b.dataset.locked = "1"; b.setAttribute("aria-disabled", "true"); b.classList.add("is-locked"); b.textContent = label;
    if (b.tagName === "BUTTON") b.disabled = true; else b.removeAttribute("href");
  };
  const scan = (root) => { if (root.matches && root.matches(SEL)) lock(root); root.querySelectorAll && root.querySelectorAll(SEL).forEach(lock); };
  scan(document);
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && scan(n)))).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("click", (ev) => { if (ev.target.closest("[data-locked]")) { ev.preventDefault(); ev.stopImmediatePropagation(); } }, true);
  document.body.classList.add("pre-open");
  const note = document.createElement("p"); note.className = "msg pre-open-note";
  note.textContent = `Booking opens on ${new Date(LOCKED.opens).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}. Explore the passes and prices now, and come back to book.`;
  $("#form").prepend(note);
  // Re-enable automatically if the page stays open past the opening time.
  const wait = Date.parse(LOCKED.opens) - Date.now(); if (wait < 2147483647) setTimeout(() => location.reload(), wait + 2000);
}
