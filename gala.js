// MONACHI immersive event page ("layout: gala" in config.js) + the Offers panel with a best-price finder.
// Loaded before app.js; uses app.js helpers ($, esc, rupee, asset, quote, offerNow, passPrice, qty, updateTotal...) at call time.
// The event page itself shows no prices. Prices appear only in the booking form and in the Offers panel.

/* ---------- Fireworks canvas ---------- */
function galaSky(canvas, opts = {}) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ctx = canvas.getContext("2d"), parts = [], rockets = [];
  const COLS = opts.colors || ["#FFE7A3", "#F5C451", "#E8B03A", "#FFF6DC", "#D9A441"];
  let w = 0, h = 0, dpr = 1, running = false, visible = true, last = 0, nextAuto = 0;
  const R = (a, b) => a + Math.random() * (b - a);
  function size() { dpr = Math.min(2, window.devicePixelRatio || 1); w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  function burst(x, y, big, small) {
    const n = small ? 34 : big ? 120 : 70, col = COLS[Math.floor(Math.random() * COLS.length)], sp = small ? 2.4 : big ? 5.2 : 3.8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + R(-.05, .05), v = R(.45, 1) * sp;
      parts.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, decay: R(.009, .016), col: Math.random() < .2 ? "#FFFFFF" : col, s: R(1, 2.2) });
    }
  }
  function launch(tx, ty, big) {
    tx = tx ?? R(w * .15, w * .85); ty = ty ?? R(h * .12, h * .45);
    if (reduce) { burst(tx, ty, big); draw(0); return; }
    const sx = tx + R(-40, 40);
    rockets.push({ sx, sy: h + 10, x: sx, y: h + 10, tx, ty, big, t0: performance.now(), dur: R(650, 950) });
    if (!running) start();
  }
  function draw(dt) {
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (let i = rockets.length - 1; i >= 0; i--) {
      // flight is time-based, so bursts land on time even when frames are slow
      const r = rockets[i], u = Math.min(1, (performance.now() - r.t0) / r.dur), e = 1 - Math.pow(1 - u, 3);
      r.x = r.sx + (r.tx - r.sx) * e; r.y = r.sy + (r.ty - r.sy) * e;
      const g = ctx.createLinearGradient(r.x, r.y + 46, r.x, r.y); g.addColorStop(0, "rgba(255,226,160,0)"); g.addColorStop(1, "rgba(255,236,190,.95)");
      ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(r.x - (r.tx - r.sx) * .04, r.y + 46); ctx.lineTo(r.x, r.y); ctx.stroke();
      if (u >= 1) { burst(r.tx, r.ty, r.big); rockets.splice(i, 1); }
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.px = p.x; p.py = p.y; p.vx *= Math.pow(.985, dt); p.vy = p.vy * Math.pow(.985, dt) + .045 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.decay * dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, p.life); ctx.strokeStyle = p.col; ctx.lineWidth = p.s;
      ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  }
  function frame(t) {
    if (!running) return;
    const dt = Math.min(3, last ? (t - last) / 16.7 : 1); last = t;
    if (opts.auto && visible && t > nextAuto) { launch(); nextAuto = t + R(900, 1900); }
    draw(dt);
    if (!parts.length && !rockets.length && !(opts.auto && visible)) { ctx.clearRect(0, 0, w, h); running = false; last = 0; return; }
    requestAnimationFrame(frame);
  }
  function start() { if (reduce || running) return; running = true; last = 0; requestAnimationFrame(frame); }
  size(); window.addEventListener("resize", size);
  if ("IntersectionObserver" in window) new IntersectionObserver(([x]) => { visible = x.isIntersecting && !document.hidden; if (visible && opts.auto) start(); }).observe(canvas);
  else if (opts.auto) start();
  // a small pop right where someone tapped (no rocket)
  function pop(x, y) { burst(x, y, false, true); if (reduce) { draw(0); setTimeout(() => ctx.clearRect(0, 0, w, h), 600); return; } if (!running) start(); }
  return { launch, pop, finale() { for (let i = 0; i < 7; i++) setTimeout(() => launch(R(w * .1, w * .9), R(h * .1, h * .4), i % 2 === 0), i * 260); } };
}

/* ---------- Crystal (mirror) ball ---------- */
// Draws a turning mirror ball: rows of facets lit from the top left, with facets that flash as they turn.
function crystalBall(canvas) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ctx = canvas.getContext("2d"), S = canvas.width, R = S * .44, cx = S / 2, cy = S / 2, ROWS = 14;
  const rows = [];
  for (let j = 0; j < ROWS; j++) {
    const la0 = -Math.PI / 2 + (j / ROWS) * Math.PI, la1 = -Math.PI / 2 + ((j + 1) / ROWS) * Math.PI, n = Math.max(6, Math.round(ROWS * 2 * Math.cos((la0 + la1) / 2)));
    rows.push({ la0, la1, n, seed: Array.from({ length: n }, () => Math.random()) });
  }
  const L = [-.55, -.6, .58]; // light direction (x, y, toward viewer)
  let rot = 0, last = 0, visible = true, raf = 0;
  function P(la, lo) { const c = Math.cos(la); return [cx + R * c * Math.sin(lo), cy + R * Math.sin(la), c * Math.cos(lo)]; }
  function draw(t) {
    ctx.clearRect(0, 0, S, S);
    const g = ctx.createRadialGradient(cx - R * .35, cy - R * .4, R * .1, cx, cy, R * 1.05);
    g.addColorStop(0, "#3A3A44"); g.addColorStop(1, "#0B0B10");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    for (const r of rows) {
      const dl = (Math.PI * 2) / r.n;
      for (let i = 0; i < r.n; i++) {
        const lo0 = i * dl + rot, lo1 = lo0 + dl, mid = lo0 + dl / 2, lm = (r.la0 + r.la1) / 2;
        if (Math.cos(lm) * Math.cos(mid) <= 0.02) continue;
        const a = P(r.la0 + .012, lo0 + .012), b = P(r.la0 + .012, lo1 - .012), c = P(r.la1 - .012, lo1 - .012), d = P(r.la1 - .012, lo0 + .012);
        const nx = Math.cos(lm) * Math.sin(mid), ny = Math.sin(lm), nz = Math.cos(lm) * Math.cos(mid);
        let lit = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
        const flash = Math.pow(Math.max(0, Math.sin(mid * 3 + r.seed[i] * 6.28 + t * .002)), 24);
        lit = Math.min(1, .18 + lit * .75 + flash * .9 + r.seed[i] * .08);
        const v = Math.round(60 + lit * 195), warm = Math.round(v * .93);
        ctx.fillStyle = `rgb(${v},${warm},${Math.round(v * .82)})`;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill();
        if (flash > .55) { // star glint
          const [x, y] = P(lm, mid), s = 7 + flash * 10;
          ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = `rgba(255,248,225,${flash})`; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.moveTo(x, y - s); ctx.lineTo(x, y + s); ctx.stroke(); ctx.restore();
        }
      }
    }
    const sh = ctx.createRadialGradient(cx - R * .4, cy - R * .45, 0, cx - R * .4, cy - R * .45, R * .7);
    sh.addColorStop(0, "rgba(255,250,235,.35)"); sh.addColorStop(1, "rgba(255,250,235,0)");
    ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  }
  function frame(t) {
    if (!visible) { raf = 0; return; }
    const dt = last ? Math.min(100, t - last) : 16; last = t; rot += dt * .00045; draw(t);
    raf = requestAnimationFrame(frame);
  }
  if (reduce) { draw(0); return () => {}; }
  if ("IntersectionObserver" in window) new IntersectionObserver(([x]) => { visible = x.isIntersecting; if (visible && !raf) { last = 0; raf = requestAnimationFrame(frame); } }).observe(canvas);
  else raf = requestAnimationFrame(frame);
  return () => { visible = false; };
}

/* ---------- Main page: full-screen New Year hero that opens the Gala landing page ---------- */
// The whole hero is one link, so a tap anywhere takes guests to the Gala page (the only place the Gala can be booked).
function renderNyeHero(e) {
  if ($("#nye-hero")) return;
  const o = offerNow(e), title = e.title.replace(/\s*\d{4}$/, ""), year = (e.title.match(/\d{4}$/) || [""])[0];
  const words = title.split(" "), a = words.slice(0, 2).join(" "), b = words.slice(2).join(" ");
  const html = `
    <a class="nh" id="nye-hero" href="${landingUrl(e)}" aria-label="${esc(e.title)}: explore the night and book your passes">
      <img class="nh-bg" src="${asset(e.galaHero)}" alt="" fetchpriority="high">
      <canvas class="nh-sky" aria-hidden="true"></canvas>
      <span class="nh-ghost" aria-hidden="true">${year}</span>
      <span class="nh-lights" aria-hidden="true">${["#FF4FA3", "#3FD8FF", "#A66BFF", "#FFD34D", "#45F0A6"].map((c, i) => `<i style="--c:${c};--i:${i}"></i>`).join("")}</span>
      <span class="nh-spots" aria-hidden="true"></span>
      <span class="nh-ball" aria-hidden="true"><span class="nh-cord"></span><canvas width="360" height="360"></canvas></span>
      <span class="nh-in">
        <span class="nh-eyebrow">New Year's Eve · ${esc(e.short || e.date)} · ${esc(e.passVenue || e.venue)}</span>
        <span class="nh-title"><span>${esc(a)}</span><span>${esc(b)}</span>${year ? `<small>${year}</small>` : ""}</span>
        <span class="nh-tag">“${esc(e.tagline || "A night to remember.")}”</span>
        <span class="nh-chips">${(e.scenes || []).slice(0, 4).map((x) => `<span>${esc(x.word ? x.word.replace(/\.$/, "") : x.title)}</span>`).join("")}</span>
        <span class="nh-cta">${notYet(e) ? "Explore the Gala" : "Explore the Gala &amp; book"} <b aria-hidden="true">→</b></span>
        ${o ? `<span class="nh-offer"><b>${esc(o.label)}</b> ${esc(o.note)}</span>` : ""}
      </span>
      <span class="nh-down" aria-hidden="true"><span></span></span>
    </a>`;
  const intro = $("main .intro");
  if (intro) intro.insertAdjacentHTML("beforebegin", html); else $("main").insertAdjacentHTML("afterbegin", html);
  document.body.classList.add("has-nh");
  crystalBall($("#nye-hero .nh-ball canvas"));
  galaSky($("#nye-hero .nh-sky"), { auto: true });
}

/* ---------- The page ---------- */
function renderGala(e) {
  const o = offerNow(e), hero = $("#event-hero");
  document.body.classList.add("gala");
  hero.removeAttribute("style"); hero.className = "gala-page";
  const titleA = e.title.replace(/\s*\d{4}$/, "").split(" ").slice(0, 2).join(" "), titleB = e.title.replace(/\s*\d{4}$/, "").split(" ").slice(2).join(" ");
  const year = (e.title.match(/\d{4}$/) || [""])[0];
  const pad = (n) => String(n).padStart(2, "0"), total = pad(e.scenes.length);
  const scene = (s, i) => `
    <article class="g-mo" style="--d:${i * 80}ms">
      <div class="g-mo-in">
        <button class="g-mo-face g-mo-front" type="button" data-flip aria-label="${esc(s.title)}: turn the card over">
          <img src="${asset(s.img)}" alt="" loading="lazy">
          <span class="g-mo-no">${pad(i + 1)} <i>/ ${total}</i></span>
          <span class="g-mo-txt"><b>${esc(s.word || s.title)}</b><small>${esc(s.line || s.tag)}</small></span>
          <span class="g-mo-turn" aria-hidden="true">Turn over ↻</span>
        </button>
        <div class="g-mo-face g-mo-back">
          <small>${esc(s.tag)}</small><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p>
          <div class="g-mo-acts">${s.menu ? `<button class="g-btn g-ghost" type="button" data-menu>See the menu</button>` : `<button class="g-btn g-ghost" type="button" data-scene="${i}">${s.more ? "Prizes & details" : "See more"}</button>`}
          <button class="g-mo-back-btn" type="button" data-flip>↺ Turn back</button></div>
        </div>
      </div>
    </article>`;
  hero.innerHTML = `
    <section class="g-hero" aria-label="${esc(e.title)}">
      <img class="g-hero-bg" src="${asset(e.galaHero)}" alt="" fetchpriority="high">
      <canvas class="g-sky" id="g-sky" aria-hidden="true"></canvas>
      <div class="g-lights" aria-hidden="true">${["#FF4FA3", "#3FD8FF", "#A66BFF", "#FFD34D", "#45F0A6"].map((c, i) => `<i style="--c:${c};--i:${i}"></i>`).join("")}</div>
      <div class="g-spots" aria-hidden="true"></div>
      <button class="g-ball" type="button" data-ball aria-pressed="false" aria-label="Switch on the party lights"><span class="g-cord"></span><canvas width="240" height="240"></canvas><span class="g-ball-tip">Tap me</span></button>
      <div class="g-hero-in">
        <p class="g-eyebrow">New Year's Eve · ${esc(e.short || e.date)} · ${esc(e.passVenue || e.venue)}</p>
        <h1 class="g-title"><span>${esc(titleA)}</span><span>${esc(titleB)}</span>${year ? `<small>${year}</small>` : ""}</h1>
        <p class="g-tag">“${esc(e.tagline || "")}”</p>
        <p class="g-dress">Dress code · <b>${esc(e.dress)}</b></p>
        <nav class="g-chips" aria-label="What's on">${e.scenes.slice(0, 5).map((s, i) => `<button type="button" data-scene="${i}">✦ ${esc(s.title)}</button>`).join("")}</nav>
        <div class="g-cta">
          <a class="g-btn" href="#book" data-book="${e.id}">Reserve your passes</a>
          <button class="g-btn g-ghost" type="button" data-launch>✦ Launch fireworks</button>
        </div>
        ${o ? `<p class="g-offer-chip"><b>${esc(o.label)}</b> · ${esc(o.note)} · <button type="button" data-offers>See all offers</button></p>` : ""}
        ${countdownEl(e)}
        <p class="g-hint">Tap the crystal ball for party lights · tap the sky for fireworks</p>
      </div>
      <a class="g-down" href="#g-intro" aria-label="Scroll to the details"><span></span></a>
    </section>

    <section class="g-sec g-intro" id="g-intro">
      <div class="g-wrap g-intro-grid">
        <div class="g-teaser reveal">${e.teaser ? posterMedia(e, "g-media", 720, 1080) : `<img src="${asset(e.poster)}" alt="${esc(e.title)} poster">`}</div>
        <div class="g-intro-txt reveal">
          <p class="g-kicker">${esc(e.date)} · ${esc(e.time)}</p>
          <h2 class="g-h2">Let's welcome 2027 together, with the people you love.</h2>
          <p class="g-lede">${esc(e.lede)}</p>
          <ul class="g-facts">
            <li><span>When</span><b>${esc(e.date)}, ${esc(e.time)}</b></li>
            <li><span>Where</span><b>${esc(e.venue)}, ${esc(e.city)}</b><a href="${e.mapUrl}" target="_blank" rel="noopener">Open in Google Maps ↗</a></li>
            <li><span>Dress code</span><b>${esc(e.dress)}</b></li>
            <li><span>Who</span><b>Families, couples, friends and kids. Under 5s come free.</b></li>
          </ul>
          <div class="g-actions">${calendarMenu(e)}<a class="btn btn-line btn-sm" href="${waLink(`${e.title} by MONACHI: ${pageUrl(e)}`, "")}" target="_blank" rel="noopener">Share on WhatsApp</a></div>
        </div>
      </div>
    </section>

    <section class="g-sec g-moments" id="g-scenes">
      <div class="g-wrap g-mo-top">
        <span class="g-mo-ghost" aria-hidden="true">Midnight</span>
        <p class="g-kicker">01 · The experience</p>
        <h2 class="g-mo-head"><span class="reveal">${e.scenes.length === 7 ? "Seven" : e.scenes.length} moments.</span><span class="reveal" style="--d:160ms">One golden <em>night.</em></span></h2>
        <p class="g-mo-words reveal" style="--d:300ms">${e.scenes.map((s) => `<span>${esc((s.word || s.title).replace(/\.$/, ""))}</span>`).join("")}</p>
      </div>
      <div class="g-mo-rail" id="g-mo-rail" tabindex="0" aria-label="The moments of the night. Swipe or use the arrows.">${e.scenes.map(scene).join("")}</div>
      <div class="g-wrap g-mo-nav">
        <span class="g-mo-count" aria-live="polite"><b id="g-mo-now">01</b> / ${total}</span>
        <span class="g-mo-tip">Tap a card to turn it over</span>
        <span class="g-mo-arrows"><button type="button" data-mo="-1" aria-label="Previous moment">←</button><button type="button" data-mo="1" aria-label="Next moment">→</button></span>
      </div>
    </section>

    <section class="g-sec g-finale" id="g-finale">
      <img class="g-finale-bg" src="${asset(e.galaFinale)}" alt="" loading="lazy">
      <canvas class="g-sky" id="g-sky2" aria-hidden="true"></canvas>
      <div class="g-wrap g-finale-in reveal">
        <p class="g-kicker">12:00 AM · The grand finale</p>
        <h2 class="g-h2 g-big">Midnight fireworks</h2>
        <p>Count down the final seconds of 2026 together. Right after the countdown, fireworks fill the sky to welcome 2027.</p>
        <button class="g-btn" type="button" data-finale>✦ Light up the sky</button>
      </div>
    </section>

    <section class="g-sec" id="g-flow">
      <div class="g-wrap">
        <p class="g-kicker">02 · The night</p>
        <h2 class="g-h2">How the evening flows</h2>
        <ol class="g-flow" style="--n:${e.flow.length}">${e.flow.map(([when, what, sub], i) => `<li class="reveal" style="--d:${i * 90}ms;--k:${i}"><span class="g-dot"></span><small>${esc(when)}</small><b>${esc(what)}</b><span>${esc(sub)}</span></li>`).join("")}</ol>
      </div>
    </section>

    <section class="g-sec" id="g-menu">
      <div class="g-wrap">
        <button class="g-menutease reveal" type="button" data-menu aria-haspopup="dialog">
          <span class="g-mc-c tl"></span><span class="g-mc-c tr"></span><span class="g-mc-c bl"></span><span class="g-mc-c br"></span>
          <span class="g-kicker">03 · The feast</span>
          <span class="g-mc-title">The Gala Menu</span>
          <span class="g-mc-sub">${e.menu.length} courses · unlimited all evening</span>
          <span class="g-mt-courses">${e.menu.map(([k]) => `<span>${esc(k)}</span>`).join("")}</span>
          <span class="g-mt-open">Open the full menu <b aria-hidden="true">→</b></span>
        </button>
      </div>
    </section>

    <section class="g-sec" id="g-know">
      <div class="g-wrap g-know-grid">
        <div class="reveal">
          <p class="g-kicker">04 · Good to know</p>
          <h2 class="g-h2">Before you come</h2>
          <ul class="g-know">${e.goodToKnow.map((g) => `<li>${esc(g)}</li>`).join("")}</ul>
        </div>
        <div class="g-host reveal">${hostedBox()}</div>
      </div>
    </section>

    <section class="g-sec g-reserve">
      <div class="g-wrap reveal">
        <h2 class="g-h2">Passes for families, couples, singles and kids</h2>
        <p>Pick your passes in the next step. Open the Offers panel and we'll work out the lowest price for your group.</p>
        <div class="g-cta"><a class="g-btn" href="#book" data-book="${e.id}">Choose your passes</a><button class="g-btn g-ghost" type="button" data-offers>Find my best price</button></div>
      </div>
    </section>

    <div class="g-modal g-menumodal" id="g-menu-modal" hidden role="dialog" aria-modal="true" aria-labelledby="g-menu-h">
      <div class="g-menu-box">
        <button class="g-x" type="button" data-mclose aria-label="Close the menu">×</button>
        <article class="g-menucard" aria-labelledby="g-menu-h">
          <span class="g-mc-c tl"></span><span class="g-mc-c tr"></span><span class="g-mc-c bl"></span><span class="g-mc-c br"></span>
          <p class="g-kicker">03 · New Year's Eve 2026</p>
          <h2 class="g-mc-title" id="g-menu-h">The Gala Menu</h2>
          <p class="g-mc-sub">Sip, savour, celebrate</p>
          <span class="g-mc-rule" aria-hidden="true"><i></i></span>
          <div class="g-mc-list">${e.menu.map(([k, v]) => `<div class="g-mc-course"><h3>${esc(k)}</h3><p>${v.split(" · ").map(esc).join(' <i aria-hidden="true">✦</i> ')}</p></div>`).join("")}</div>
          <span class="g-mc-rule" aria-hidden="true"><i></i></span>
          <p class="g-mc-foot">Unlimited servings all evening</p>
        </article>
        <div class="g-cta" style="justify-content:center;margin-top:18px"><a class="g-btn" href="#book" data-book="${e.id}" data-mclose>Reserve your passes</a></div>
      </div>
    </div>
    <div class="g-modal" id="g-modal" hidden role="dialog" aria-modal="true" aria-labelledby="g-modal-h">
      <div class="g-modal-box">
        <button class="g-x" type="button" data-gclose aria-label="Close">×</button>
        <img id="g-modal-img" alt="">
        <div class="g-modal-txt"><small id="g-modal-tag"></small><h3 id="g-modal-h"></h3><p id="g-modal-p"></p><ul class="g-more" id="g-modal-more" hidden></ul>
          <div class="g-cta"><a class="g-btn" href="#book" data-book="${e.id}" data-gclose>Reserve your passes</a><span id="g-modal-extra"></span></div></div>
      </div>
    </div>`;
  hero.hidden = false;
  document.querySelectorAll(".main-only").forEach((el) => (el.hidden = true));
  $("#book-h").textContent = "Choose your passes";

  const sky = galaSky($("#g-sky"), { auto: true });
  const sky2 = galaSky($("#g-sky2"));
  const PARTY = ["#FF4FA3", "#3FD8FF", "#A66BFF", "#FFD34D", "#45F0A6", "#FFF1C1"];
  // click anywhere on the page: a small firework where you tapped (not on buttons, links, forms or panels)
  if (!$("#g-pop")) {
    const c = document.createElement("canvas"); c.id = "g-pop"; c.className = "g-pop"; c.setAttribute("aria-hidden", "true"); document.body.append(c);
    const pops = galaSky(c, { colors: PARTY });
    document.addEventListener("click", (ev) => {
      if (!document.body.classList.contains("gala") || ev.target.closest("a,button,input,select,textarea,label,summary,video,.g-hero,.offers,.offers-tab,.g-modal,#book,.book,.viewer,dialog")) return;
      pops.pop(ev.clientX, ev.clientY);
    });
  }
  // the crystal ball: always turning; a tap switches the five coloured party lights on and off
  const ball = $(".g-ball"), stopBall = crystalBall($("canvas", ball));
  ball.addEventListener("click", () => {
    const on = !$(".g-hero").classList.contains("party");
    $(".g-hero").classList.toggle("party", on); ball.setAttribute("aria-pressed", String(on));
    ball.setAttribute("aria-label", on ? "Switch off the party lights" : "Switch on the party lights");
    if (on) { const r = $(".g-hero").getBoundingClientRect(); for (let i = 0; i < 4; i++) setTimeout(() => sky.launch(r.width * (.15 + Math.random() * .7), r.height * (.12 + Math.random() * .3), i % 2 === 0), i * 220); }
  });
  $(".g-hero").addEventListener("click", (ev) => {
    if (ev.target.closest("a,button")) return;
    const r = ev.currentTarget.getBoundingClientRect(); sky.launch(ev.clientX - r.left, ev.clientY - r.top, true);
  });
  hero.addEventListener("click", (ev) => {
    if (ev.target.closest("[data-launch]")) sky.finale();
    if (ev.target.closest("[data-finale]")) sky2.finale();
    const fl = ev.target.closest("[data-flip]"); if (fl) fl.closest(".g-mo").classList.toggle("flipped");
    const mv = ev.target.closest("[data-mo]"); if (mv) { const r = $("#g-mo-rail"), c = $(".g-mo", r); r.scrollBy({ left: Number(mv.dataset.mo) * (c.offsetWidth + 18), behavior: "smooth" }); }
    const sc = ev.target.closest("[data-scene]"); if (sc) openScene(e, e.scenes[+sc.dataset.scene]);
    if (ev.target.closest("[data-gclose]") || ev.target.id === "g-modal") $("#g-modal").hidden = true;
    if (ev.target.closest("[data-menu]")) { ev.preventDefault(); $("#g-modal").hidden = true; $("#g-menu-modal").hidden = false; $("#g-menu-modal .g-x").focus(); }
    if (ev.target.closest("[data-mclose]") || ev.target.id === "g-menu-modal") $("#g-menu-modal").hidden = true;
  });
  // the timeline lights up dot by dot each time it scrolls into view (up or down); it resets once it has left the screen
  const flow = $(".g-flow");
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) flow.classList.add("lit");
  else new IntersectionObserver(([x]) => {
    if (x.intersectionRatio >= .45) flow.classList.add("lit");
    else if (!x.isIntersecting) flow.classList.remove("lit");
  }, { threshold: [0, .45] }).observe(flow);
  // moments rail: keep the "01 / 07" counter in step with the scroll position
  const rail = $("#g-mo-rail");
  rail.addEventListener("scroll", () => { const c = $(".g-mo", rail), i = Math.round(rail.scrollLeft / (c.offsetWidth + 18)); $("#g-mo-now").textContent = pad(Math.min(e.scenes.length, i + 1)); }, { passive: true });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") { $("#g-modal").hidden = true; $("#g-menu-modal").hidden = true; } });
}
function openScene(e, s) {
  $("#g-modal-img").src = asset(s.img); $("#g-modal-tag").textContent = s.tag; $("#g-modal-h").textContent = s.title; $("#g-modal-p").textContent = s.text;
  const more = $("#g-modal-more"); more.innerHTML = (s.more || []).map((m) => `<li>${esc(m)}</li>`).join(""); more.hidden = !s.more;
  $("#g-modal-extra").innerHTML = s.menu ? `<button class="g-btn g-ghost" type="button" data-menu>See the menu</button>` : "";
  $("#g-modal").hidden = false; $(".g-x").focus();
}

/* ---------- Offers panel + best-price finder ---------- */
// Finds the cheapest set of passes for a group, using the same maths as checkout (quote()).
// Packages must be filled exactly (adults 18+, teens 10–17, children 5–9); anyone left over gets a single pass. Under 5 is free.
function bestPasses(e, adults, teens, kids) {
  const P = (id) => e.passes.find((p) => p.id === id), has = (id) => Boolean(P(id));
  let best = null;
  const lim = (n) => Math.max(0, n);
  for (let fk = 0; fk <= (has("famkids") ? lim(Math.floor(Math.min(adults / 2, kids / 2))) : 0); fk++)
  for (let fm = 0; fm <= (has("fammixed") ? lim(Math.floor(Math.min((adults - 2 * fk) / 2, kids - 2 * fk, teens))) : 0); fm++)
  for (let ft = 0; ft <= (has("famteens") ? lim(Math.floor(Math.min((adults - 2 * fk - 2 * fm) / 2, (teens - fm) / 2))) : 0); ft++)
  for (let cp = 0; cp <= (has("couple") ? lim(Math.floor((adults - 2 * (fk + fm + ft)) / 2)) : 0); cp++) {
    const a = adults - 2 * (fk + fm + ft + cp), t = teens - fm - 2 * ft, c = kids - 2 * fk - fm;
    if (a < 0 || t < 0 || c < 0) continue;
    const q = { famkids: fk, fammixed: fm, famteens: ft, couple: cp, adult: a, teen: t, child: c };
    if ((a && !has("adult")) || (t && !has("teen")) || (c && !has("child"))) continue;
    const r = quote(e, q, null), n = fk + fm + ft + cp + a + t + c;
    if (!r.count) continue;
    if (!best || r.total < best.r.total || (r.total === best.r.total && n < best.n)) best = { q, r, n };
  }
  return best;
}
function offersPanel(e) {
  if (!e || !e.passes || $("#offers")) return;
  const now = Date.now(), live = offerNow(e), later = (e.offers || []).filter((o) => Date.parse(o.until) > now && o !== live);
  const left = (until) => { const ms = Date.parse(until) - Date.now(), d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5); return d > 0 ? `${d} day${d > 1 ? "s" : ""} ${h} hr left` : `${h} hr left`; };
  const tab = document.createElement("button");
  tab.className = "offers-tab"; tab.type = "button"; tab.dataset.offers = ""; tab.setAttribute("aria-controls", "offers");
  tab.innerHTML = `<span class="pct">%</span><span>Offers</span><i>${(live ? 1 : 0) + (e.group ? 1 : 0) + 1}</i>`;
  const box = document.createElement("aside");
  box.id = "offers"; box.className = "offers"; box.hidden = true; box.setAttribute("aria-label", "Offers and best price");
  box.innerHTML = `
    <div class="of-head"><div><small>${esc(e.title)}</small><h2>Offers for you</h2></div><button type="button" class="of-x" data-oclose aria-label="Close offers">×</button></div>
    <div class="of-body">
      <p class="of-label">Live now</p>
      ${live ? `<div class="of-card hot"><span class="of-big">${live.pct}%<small>OFF</small></span><div><b>${esc(live.label)}</b><span>On every pass, ${esc(live.note)}. Applied automatically.</span><em class="of-timer">${left(live.until)}</em></div></div>` : ""}
      ${later.map((o) => `<div class="of-card"><span class="of-big sm">${o.pct}%</span><div><b>${esc(o.label)}</b><span>${esc(o.note)}. Book now to get the bigger saving.</span></div></div>`).join("")}
      ${e.group ? `<div class="of-card"><span class="of-big sm">+${e.group.pct}%</span><div><b>Group offer</b><span>Book ${e.group.family} or more family packages and get an extra ${e.group.pct}% off the whole order. Applied automatically.</span></div></div>` : ""}
      <div class="of-card"><span class="of-big sm">FREE</span><div><b>Kids under 5 come free</b><span>No pass needed. Add them to your booking so we can plan seats and food.</span></div></div>
      <div class="of-card soft"><span class="of-big sm">CODE</span><div><b>Referral or partner code?</b><span>Enter it in the booking form for an extra 5% off, on top of the Early Bird price. If your booking qualifies for the group offer, the 8% applies instead.</span></div></div>

      <p class="of-label">Find your lowest price</p>
      <div class="of-finder">
        <p>Tell us who's coming. We'll pick the cheapest mix of passes.</p>
        ${[["a", "Adults (18+)", 2], ["t", "Teens (10–17)", 0], ["k", "Children (5–9)", 2], ["u", "Little ones (under 5)", 0]].map(([id, label, v]) => `
          <div class="of-row"><span>${label}</span><span class="step"><button type="button" data-of="${id}" data-d="-1" aria-label="One less: ${label}">−</button><output id="of-${id}">${v}</output><button type="button" data-of="${id}" data-d="1" aria-label="One more: ${label}">+</button></span></div>`).join("")}
        <div class="of-result" id="of-result" aria-live="polite"></div>
      </div>
      <p class="of-fine">Prices are checked again at payment. Final total is shown before you pay.</p>
    </div>`;
  document.body.append(tab, box);
  const people = { a: 2, t: 0, k: 2, u: 0 };
  function calc() {
    const out = $("#of-result");
    if (!people.a && !people.t && !people.k) { out.innerHTML = `<p class="of-warn">Add at least one guest.</p>`; return; }
    if (!people.a) { out.innerHTML = `<p class="of-warn">Every booking needs a lead guest aged 18+, and children stay with a parent all evening. Add at least one adult.</p>`; return; }
    const b = bestPasses(e, people.a, people.t, people.k); if (!b) { out.innerHTML = ""; return; }
    const lines = e.passes.filter((p) => b.q[p.id]).map((p) => `<li><span>${b.q[p.id]} × ${esc(p.label)}</span><small>${esc(p.admits)}</small></li>`).join("");
    const save = b.r.full - b.r.total;
    out.innerHTML = `<p class="of-best">Best price for your group</p><ul>${lines}${people.u ? `<li><span>${people.u} under 5</span><small>Free</small></li>` : ""}</ul>
      <div class="of-total"><span>${save > 0 ? `<s>${rupee(b.r.full)}</s>` : ""}<b>${rupee(b.r.total)}</b></span>${save > 0 ? `<em>You save ${rupee(save)}</em>` : ""}</div>
      ${b.r.groupOn ? `<p class="of-tip">Includes the group offer.</p>` : e.group && (b.q.famkids + b.q.fammixed + b.q.famteens) > 0 ? `<p class="of-tip">Booking with friends? ${e.group.family}+ family packages in one booking get an extra ${e.group.pct}% off.</p>` : ""}
      <button type="button" class="of-go" data-ouse>Book this combination</button>`;
    out._best = b;
  }
  box.addEventListener("click", (ev) => {
    const s = ev.target.closest("[data-of]");
    if (s) { const id = s.dataset.of; people[id] = Math.max(0, Math.min(id === "u" ? 10 : 16, people[id] + Number(s.dataset.d))); $("#of-" + id).textContent = people[id]; calc(); }
    if (ev.target.closest("[data-ouse]")) {
      const b = $("#of-result")._best; if (!b || !$("#event")) return;
      $("#event").value = e.id; updateTotal();
      e.passes.forEach((p) => (qty[p.id] = b.q[p.id] || 0)); qty.under5 = people.u; $("#pass-err").textContent = ""; updateTotal();
      closeOffers(); $("#book").hidden = false; $("#pass-box").scrollIntoView({ behavior: "smooth", block: "center" });
    }
    if (ev.target.closest("[data-oclose]")) closeOffers();
  });
  document.addEventListener("click", (ev) => { if (ev.target.closest("[data-offers]")) openOffers(); else if (!box.hidden && !box.contains(ev.target) && !tab.contains(ev.target)) closeOffers(); });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !box.hidden) closeOffers(); });
  function openOffers() { calc(); box.hidden = false; requestAnimationFrame(() => box.classList.add("open")); tab.setAttribute("aria-expanded", "true"); $(".of-x", box).focus(); }
  function closeOffers() { box.classList.remove("open"); tab.setAttribute("aria-expanded", "false"); setTimeout(() => { if (!box.classList.contains("open")) box.hidden = true; }, 260); }
  // a shortcut from the booking form
  const legend = $("#pass-box legend");
  if (legend && !$("#of-link")) legend.insertAdjacentHTML("afterend", `<button type="button" class="of-link" id="of-link" data-offers>% See offers and find your best price</button>`);
}
