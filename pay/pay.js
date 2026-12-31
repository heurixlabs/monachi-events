// MONACHI quick pay page. Same prices, group offer and payment system as the main booking page:
// prices come from ../config.js for display, and apps-script/Code.gs has the final say.
(function () {
  const M = window.MONACHI, EV = M.EVENTS.find((e) => e.id === "nye-2027"), ROOT = document.documentElement.dataset.root;
  const $ = (s) => document.querySelector(s), rupee = (n) => "₹" + Number(n).toLocaleString("en-IN");
  const ROWS = [["couple", "Couple", "2 adults"], ["adult", "Stag", "1 adult"], ["famteens", "Family", "2 adults + 2 teens"], ["famkids", "Family", "2 adults + 2 kids"], ["teen", "Teen", "10–17 years"], ["child", "Kid", "5–9 years"]];
  const P = Object.fromEntries(EV.passes.map((p) => [p.id, p])), MAX = 20, MAX_GUESTS = 40;
  const qty = {}; let adultBooked = false, busy = false;
  const first = document.documentElement.dataset.pass; if (P[first]) qty[first] = 1;

  const seats = (q) => Object.keys(q).reduce((n, id) => n + P[id].slots.length * q[id], 0);
  const roles = (q) => { const r = { a: 0, t: 0, c: 0 }; Object.keys(q).forEach((id) => [...P[id].slots].forEach((s) => (r[s] += q[id]))); return r; };
  const price = (q) => Object.keys(q).reduce((n, id) => n + P[id].price * q[id], 0);
  // Couple + teens/kids become the matching Family package when that is cheaper (e.g. Couple + 2 Teens). Stag passes always stay Stag.
  function best(q) {
    const { t, c } = roles(q), stag = q.adult || 0, a = roles(q).a - stag; let win = q, low = price(q);
    for (let k = 0; 2 * k <= a && 2 * k <= c; k++) for (let m = 0; 2 * (k + m) <= a && 2 * k + m <= c && m <= t; m++) for (let f = 0; 2 * (k + m + f) <= a && m + 2 * f <= t; f++) {
      const left = a - 2 * (k + m + f), x = { famkids: k, fammixed: m, famteens: f, couple: left / 2, adult: stag, teen: t - m - 2 * f, child: c - 2 * k - m };
      if (Object.values(x).some((n) => n > MAX)) continue;
      const v = price(x); if (v < low) { low = v; win = x; }
    }
    return Object.fromEntries(Object.entries(win).filter((e) => e[1]));
  }
  function quote() {
    const passes = best(qty), sub = price(passes), gs = EV.groups || [], g = gs.find((x) => Date.now() <= Date.parse(x.until)) || gs[gs.length - 1];
    const group = Boolean(g && g.guests && seats(passes) >= g.guests), off = group ? Math.round(sub * g.pct / 100) : 0;
    return { passes, total: sub - off, pack: price(qty) - sub, group, pct: g && g.pct };
  }

  const list = $("#list");
  list.innerHTML = ROWS.map(([id, n, who]) => `<li data-id="${id}"><span class="n"><b>${n}</b><small>${who}</small></span><span class="p">${rupee(P[id].price)}</span>
    <span class="s"><button type="button" data-d="-1" aria-label="Remove one: ${n}, ${who}">−</button><output>0</output><button type="button" data-d="1" aria-label="Add one: ${n}, ${who}">+</button></span></li>`).join("");
  list.addEventListener("click", (e) => {
    const b = e.target.closest("[data-d]"); if (!b) return;
    const id = b.closest("li").dataset.id, n = (qty[id] || 0) + Number(b.dataset.d);
    if (n > 0) qty[id] = n; else delete qty[id];
    draw();
  });
  const needsAdult = () => Object.keys(qty).length > 0 && !roles(qty).a && !adultBooked;
  function draw() {
    const q = quote(), n = seats(qty);
    list.querySelectorAll("li").forEach((li) => {
      const id = li.dataset.id, c = qty[id] || 0, [minus, plus] = li.querySelectorAll("button");
      li.classList.toggle("on", c > 0); li.querySelector("output").textContent = c;
      minus.disabled = !c; plus.disabled = c >= MAX || n + P[id].slots.length > MAX_GUESTS;
    });
    $("#adult").hidden = !needsAdult();
    $("#total").textContent = rupee(q.total);
    $("#save").textContent = [q.pack ? `Family price −${rupee(q.pack)}` : "", q.group ? `${q.pct}% off applied` : ""].filter(Boolean).join(" · ");
    $("#next").disabled = !n || needsAdult();
    $("#submit-btn").textContent = `Pay ${rupee(q.total)}`;
    $("#sum").textContent = ROWS.filter((r) => qty[r[0]]).map((r) => `${qty[r[0]]} × ${r[1]}`).join(", ");
  }
  $("#add-adult").onclick = () => { qty.adult = 1; draw(); };
  $("#has-adult").onclick = () => { adultBooked = true; draw(); };

  const show = (id) => { ["pick", "form", "done", "shut"].forEach((x) => ($("#" + x).hidden = x !== id)); $("#next").hidden = id !== "pick"; $("#submit-btn").hidden = id !== "form"; $("#bar").hidden = id === "done" || id === "shut"; window.scrollTo(0, 0); };
  $("#next").onclick = () => { show("form"); $("#name").focus(); };
  $("#back").onclick = () => { if (!busy) { say(""); show("pick"); } };
  const say = (t, ok) => { const m = $("#msg"); m.className = "msg" + (ok ? " ok" : ""); m.textContent = t; };

  async function api(action, data) {
    const r = await fetch(M.BACKEND_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, ...data }) }), j = await r.json();
    if (!j.ok) throw new Error(j.error || "Something went wrong. Please try again.");
    return j;
  }
  const loadRazorpay = () => new Promise((ok, no) => {
    if (window.Razorpay) return ok();
    const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.onload = ok; s.onerror = () => no(new Error("Couldn't open the payment. Check your internet and try again.")); document.head.appendChild(s);
  });
  const cleanPhone = (v) => { let p = v.replace(/\D/g, ""); if (p.length === 12 && p.startsWith("91")) p = p.slice(2); if (p.length === 11 && p[0] === "0") p = p.slice(1); return p; };
  function read() {
    const v = { parent: $("#name").value.trim().replace(/\s+/g, " "), leadAge: parseInt($("#age").value, 10), phone: cleanPhone($("#phone").value), email: $("#email").value.trim() };
    const bad = [["#name", v.parent.length < 2, "Enter your name."], ["#age", !(v.leadAge >= 18 && v.leadAge <= 99), "The person booking must be 18 or older."], ["#phone", !/^[6-9]\d{9}$/.test(v.phone), "Enter a 10-digit mobile number."], ["#email", !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email), "Enter your email. Your ticket is sent there."]];
    bad.forEach(([id, no]) => $(id).setAttribute("aria-invalid", String(no)));
    const f = bad.find((b) => b[1]); if (f) { say(f[2]); $(f[0]).focus(); return null; }
    return v;
  }
  // If the phone reloads this page while the UPI app is open, the ticket still appears on return.
  const KEY = "monachi-pay-pending", keep = (o) => { try { o ? localStorage.setItem(KEY, JSON.stringify(o)) : localStorage.removeItem(KEY); } catch (_) {} };
  const setBusy = (on, label) => { busy = on; $("#submit-btn").disabled = on; if (on) $("#submit-btn").textContent = label; else draw(); };

  $("#form").addEventListener("submit", async (e) => {
    e.preventDefault(); if (busy) return;
    const v = read(); if (!v) return;
    const q = quote(); say(""); setBusy(true, "Opening…");
    try {
      await loadRazorpay();
      const o = await api("createOrder", { eventId: EV.id, quick: true, ...v, passes: q.passes, notes: "Quick pay page" + (adultBooked && !roles(qty).a ? "; adult already booked" : "") });
      if (o.amount !== q.total * 100) throw new Error("The price has just changed. Please refresh the page and try again.");
      keep({ code: o.code, phone: v.phone, at: Date.now() });
      const rzp = new window.Razorpay({
        key: M.RAZORPAY_KEY_ID, order_id: o.orderId, amount: o.amount, currency: "INR", name: "MONACHI Events", description: "NYE Gala Night · " + $("#sum").textContent,
        prefill: { name: v.parent, email: v.email, contact: "+91" + v.phone }, notes: { booking: o.code }, theme: { color: "#1D2240" }, config: { display: { blocks: { upi: { name: "Pay by UPI", instruments: [{ method: "upi" }] } }, sequence: ["block.upi"], preferences: { show_default_blocks: true } } },
        handler: async (r) => {
          setBusy(true, "Please wait…"); say("Payment received. Making your ticket…", true);
          try { await ticket((await api("verify", { code: o.code, razorpay_order_id: r.razorpay_order_id, razorpay_payment_id: r.razorpay_payment_id, razorpay_signature: r.razorpay_signature })).booking); }
          catch (_) { await wait(o.code, v.phone); }
        },
        modal: { ondismiss: () => { setBusy(false); say("Payment not completed. Tap Pay to try again. If your UPI app doesn't open, open this page in Chrome or Safari, or WhatsApp us on 72170 54807."); } }
      });
      rzp.on("payment.failed", () => say("Payment didn't go through. Please try again."));
      rzp.open();
    } catch (err) { setBusy(false); say(err.message || "Something went wrong. Please try again."); }
  });
  // Payment taken but the ticket didn't load: look it up a few times, and never invite a second payment.
  async function wait(code, phone) {
    for (let i = 0; i < 5; i++) {
      await new Promise((ok) => setTimeout(ok, 3000));
      try { const b = (await api("lookup", { code, phone })).booking; if (b.status === "Paid") return ticket(b); } catch (_) {}
    }
    $("#submit-btn").hidden = true; $("#back").hidden = true; $("#bar").hidden = true;
    say(""); $("#msg").innerHTML = `You've paid. Please don't pay again.<br>Booking ${code}. <a href="${wa(`Hi, I've paid for booking ${code}. Please send my Gala ticket.`)}">Get your ticket on WhatsApp</a>`;
  }
  const wa = (t) => `https://wa.me/${M.WHATSAPP}?text=${encodeURIComponent(t)}`;

  let blob = null, png = "";
  async function ticket(b) {
    keep(null);
    try { await Promise.all(['700 70px "Cinzel"', '400 30px "Jost"', '500 30px "Jost"', '600 30px "Jost"', 'italic 600 50px "Cormorant Garamond"'].map((f) => document.fonts.load(f))); } catch (_) {}
    const banner = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = ROOT + "assets/pass/nye-fireworks.jpg"; });
    const n = {}; b.kids.forEach((k) => (n[k.name] = (n[k.name] || 0) + 1));
    const c = document.createElement("canvas");
    drawGalaPass(c, { event: EV, parent: b.parent, code: b.code, passes: Object.keys(n).map((k) => `${n[k]} × ${k}`).join(", "), guests: parseGuests(b.guestList), banner });
    $("#pass").src = png = c.toDataURL("image/png"); blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
    $("#pass").alt = "Gala ticket, booking " + b.code; $("#sent").textContent = "Also sent to " + b.email;
    $("#save-pass").download = `Gala-ticket-${b.code}.png`; $("#save-pass").href = png;
    const f = new File([blob], `Gala-ticket-${b.code}.png`, { type: "image/png" }), can = navigator.canShare && navigator.canShare({ files: [f] });
    $("#share").hidden = !can; $("#share").onclick = () => navigator.share({ files: [f] }).catch(() => {});
    show("done");
  }

  // The booking system decides whether these links are still open.
  draw(); show("pick");
  if (EV.closes && Date.now() > Date.parse(EV.closes)) api("quick", { eventId: EV.id }).then((r) => {
    if (r.open || busy || !$("#done").hidden) return;
    $("#ask").href = wa("Hi, I'd like passes for the NYE Gala Night."); show("shut");
  }).catch(() => {});
  let p = null; try { p = JSON.parse(localStorage.getItem(KEY)); } catch (_) {}
  if (p && Date.now() - p.at < 36e5) api("lookup", p).then((r) => { if (r.booking.status === "Paid" && !busy) ticket(r.booking); }).catch(() => {});
})();
