/**
 * MONACHI Events — free backend on Google Apps Script.
 *
 * What it does:
 *  - Saves bookings, private-party enquiries and "notify me" sign-ups to this Google Sheet.
 *  - Creates a Razorpay order for each booking (price is set HERE, never trusted from the website).
 *  - Verifies the payment, marks the booking Paid, emails the parent a PDF Party Pass per child,
 *    and alerts MONACHI by email and WhatsApp (CallMeBot, free).
 *  - Lets parents fetch their pass again with booking code + phone.
 *
 * Setup: see SETUP.md. Secrets live in Project Settings → Script properties:
 *   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, OWNER_EMAIL, OWNER_WHATSAPP (e.g. 917217054807), CALLMEBOT_APIKEY (optional)
 */

const SITE_URL = "https://heurixlabs.github.io/monachi-events/";

// Real prices and details. Keep in sync with config.js on the website.
const EVENTS = {
  "halloween-2026": {
    code: "HW", title: "Halloween Party", fee: 250, open: false, // event over (31 Oct 2026)
    date: "Saturday, 31 October 2026", short: "Sat 31 Oct 2026", time: "5:00 – 7:00 PM",
    venue: "Sunbeam Pre School premises", minAge: 4, maxAge: 14
  },
  "nye-2027": {
    code: "NY", title: "The Golden Midnight Gala 2027", open: true,
    theme: "gala", page: "new-year/", dress: "Shimmer Gold & Black", map: "https://maps.google.com/?q=Aura+Sky+Lounge+Haridwar",
    date: "Thursday, 31 December 2026", short: "Thu 31 Dec 2026", time: "7:00 PM – 12:00 AM",
    venue: "Aura Sky Lounge, Ranipur More (Opp. Prem Nagar Ashram), Haridwar",
    opens: "2026-12-14T00:00:00+05:30",  // no orders before 14 Dec, 12:00 AM
    closes: "2026-12-31T21:00:00+05:30", // bookings close 31 Dec, 9:00 PM
    // Regular prices from the pricing sheet (12 Dec 2026). Keep in step with config.js. seats: paying guests each pass admits (counts towards the group offer).
    passes: {
      famkids:  { label: "Family of 4 - Kids", admits: "2 adults + 2 children (5-9)", price: 3300, seats: 4, family: true },
      fammixed: { label: "Family of 4 - Mixed", admits: "2 adults + 1 child (5-9) + 1 teen (10-17)", price: 3500, seats: 4, family: true },
      famteens: { label: "Family of 4 - Teens", admits: "2 adults + 2 teens (10-17)", price: 3900, seats: 4, family: true },
      couple:   { label: "Couple package", admits: "2 adults (18+)", price: 2200, seats: 2 },
      adult:    { label: "Adult pass", admits: "1 guest (18+)", price: 1200, seats: 1 },
      teen:     { label: "Teen pass", admits: "1 guest (10-17)", price: 1100, seats: 1 },
      child:    { label: "Child pass", admits: "1 child (5-9)", price: 700, seats: 1 }
    },
    // Offer price = actual price minus pct, until the date. After the last date: actual price.
    offers: [{ until: "2026-12-25T23:59:59+05:30", pct: 20 }],
    // Group offers, by date (the first one not yet ended applies). Keep in step with config.js.
    groups: [
      { until: "2026-12-25T23:59:59+05:30", family: 4, pct: 8 },  // 4+ family packages: 8% off the whole order, on top of Early Bird
      { until: "2026-12-31T21:00:00+05:30", guests: 10, pct: 10 } // 10+ paying guests, any passes (under-5s not counted): 10% off, regular prices
    ],
    // Coupons stay here only, never on the website. 5% extra, on top of the Early Bird price. One coupon per booking.
    // Never adds to the group offer: a qualifying booking gets the group offer only (10% total). The code is still recorded
    // as "GROUP + CODE" so the partner gets the credit; it does not use up one of the code's 5 bookings.
    coupons: {
      GALA5REF: { pct: 5, until: "2026-12-31T21:00:00+05:30" }, // referral code: guests referred by partners and families
      // Partner referral codes (28 Dec 2026): flat 10% off, first 5 paid bookings per code.
      NIMTGALA10:    { pct: 10, limit: 5, partner: "NIMT Haridwar", until: "2026-12-31T21:00:00+05:30" },
      ELEVATEGALA10: { pct: 10, limit: 5, partner: "Elevate Yoga", until: "2026-12-31T21:00:00+05:30" },
      DMAKEUPGALA10: { pct: 10, limit: 5, partner: "D Makeup Studio", until: "2026-12-31T21:00:00+05:30" },
      KAVITAGALA10:  { pct: 10, limit: 5, partner: "Kavita Kumar Yoga After 50", until: "2026-12-31T21:00:00+05:30" }
    }
  }
};

const SHEETS = {
  Bookings: ["Booking code", "Created", "Event", "Parent name", "WhatsApp", "Email", "Children", "No. of children", "Amount (₹)", "Status", "Razorpay order", "Razorpay payment", "Paid at", "Pass emailed", "Notes", "Event id", "Children JSON", "Coupon", "Under 5 (free)", "Guest list"],
  Enquiries: ["Created", "Type", "Name", "WhatsApp", "Email", "Preferred date", "Guests", "Age group", "Notes"],
  Notify: ["Created", "Event", "Name", "WhatsApp", "Email", "Event id"]
};
const COL = Object.fromEntries(SHEETS.Bookings.map((h, i) => [h, i + 1]));
const MAX_KIDS = 6;

/* ---------- Web app entry points ---------- */
function doGet() { return json({ ok: true, service: "MONACHI Events", groups: EVENTS["nye-2027"].groups }); }

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (body.event && body.payload) return json(handleWebhook(body));
    switch (body.action) {
      case "createOrder": return json(createOrder(body));
      case "quick": return json(quickStatus(body));
      case "coupon": return json(checkCoupon(body));
      case "verify": return json(verifyPayment(body));
      case "lookup": return json(lookup(body));
      case "notify": return json(saveNotify(body));
      case "enquiry": return json(saveEnquiry(body));
      default: return json({ ok: false, error: "Unknown request." });
    }
  } catch (err) {
    console.error(err);
    return json({ ok: false, error: String(err.message || err) });
  }
}

/* ---------- Booking + payment ---------- */
// Quick pay links (pay/): same prices and group offer, with their own optional closing time in the Script property QUICK_CLOSES.
function quickEvent(ev) {
  const closes = prop("QUICK_CLOSES"); if (!ev || !closes || isNaN(Date.parse(closes))) return ev;
  return Object.assign({}, ev, { closes, groups: (ev.groups || []).map((g) => (g.until === ev.closes ? Object.assign({}, g, { until: closes }) : g)) });
}
function quickStatus(b) {
  const ev = quickEvent(EVENTS[b.eventId]);
  return { ok: true, open: Boolean(ev && ev.open && !(ev.closes && Date.now() > Date.parse(ev.closes))) };
}
function createOrder(b) {
  const ev = b.quick === true ? quickEvent(EVENTS[b.eventId]) : EVENTS[b.eventId];
  if (!ev || !ev.open || (ev.closes && Date.now() > Date.parse(ev.closes))) throw new Error("This event isn't taking bookings right now.");
  if (ev.opens && Date.now() < Date.parse(ev.opens)) throw new Error("Booking for this event opens on " + Utilities.formatDate(new Date(ev.opens), "Asia/Kolkata", "d MMMM yyyy") + ".");
  const parent = clean(b.parent, 80), phone = cleanPhone(b.phone), email = clean(b.email, 120).toLowerCase();
  if (parent.length < 2) throw new Error("Please enter your name.");
  if (!/^[6-9]\d{9}$/.test(phone)) throw new Error("Please enter a 10-digit Indian mobile number.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error("Please enter a valid email.");
  if (ev.passes) return createPassOrder(b, ev, parent, phone, email);
  const kids = (Array.isArray(b.kids) ? b.kids : []).slice(0, MAX_KIDS).map((k) => ({ name: clean(k.name, 60), age: parseInt(k.age, 10) }))
    .filter((k) => k.name && k.age >= ev.minAge && k.age <= ev.maxAge);
  if (!kids.length) throw new Error(`Add at least one child aged ${ev.minAge}–${ev.maxAge}.`);

  const amount = kids.length * ev.fee;
  const code = newCode(ev.code);
  const order = razorpay("post", "/v1/orders", { amount: amount * 100, currency: "INR", receipt: code, notes: { booking: code, event: ev.title } });

  sheet("Bookings").appendRow([code, new Date(), ev.title, safe(parent), "'" + phone, safe(email),
    kids.map((k) => `${k.name} (${k.age})`).join(", "), kids.length, amount, "Payment pending", order.id, "", "", "", safe(clean(b.notes, 300)), b.eventId, JSON.stringify(kids)]);

  return { ok: true, code, orderId: order.id, amount: amount * 100 };
}

/* ---------- Pass events (e.g. the New Year Gala): pass types, date offers, group offer, coupons ---------- */
function offerPct(ev) { const o = (ev.offers || []).find((x) => Date.now() <= Date.parse(x.until)); return o ? o.pct : 0; }
function groupNow(ev) { return (ev.groups || []).find((g) => Date.now() <= Date.parse(g.until)) || null; }
function couponFor(ev, code) {
  code = String(code || "").toUpperCase().trim(); if (!code) return null;
  const c = ev.coupons && ev.coupons[code];
  if (!c) throw new Error("That coupon code isn't valid.");
  if (c.until && Date.now() > Date.parse(c.until)) throw new Error("That coupon has expired.");
  if (c.noOffer && offerPct(ev)) throw new Error("That coupon can't be used while an offer is running.");
  if (c.limit && couponUses(code) >= c.limit) throw new Error("That coupon has been fully used.");
  return { code, pct: c.pct };
}
function couponUses(code) {
  const sh = sheet("Bookings"), n = sh.getLastRow(); if (n < 2) return 0;
  const v = sh.getRange(2, 1, n - 1, SHEETS.Bookings.length).getValues();
  return v.filter((r) => String(r[COL["Coupon"] - 1]) === code && r[COL["Status"] - 1] === "Paid").length;
}
function checkCoupon(b) {
  const ev = EVENTS[b.eventId];
  if (!ev || !ev.passes) throw new Error("Coupons aren't available for this event.");
  const c = couponFor(ev, b.code);
  if (!c) throw new Error("Enter a coupon code.");
  return { ok: true, code: c.code, pct: c.pct };
}
function quotePasses(ev, passes, couponCode) {
  const pct = offerPct(ev), items = []; let sub = 0, count = 0, guests = 0, family = 0;
  Object.keys(ev.passes).forEach((id) => {
    const n = Math.max(0, Math.min(20, parseInt((passes || {})[id], 10) || 0)); if (!n) return;
    const p = ev.passes[id], unit = Math.round(p.price * (100 - pct) / 100);
    for (let i = 0; i < n; i++) items.push({ name: p.label, admits: p.admits, type: id });
    sub += unit * n; count += n; guests += (p.seats || 1) * n; if (p.family) family += n;
  });
  if (!count) throw new Error("Choose at least one pass.");
  const g = groupNow(ev), groupOn = Boolean(g && (g.family ? family >= g.family : guests >= g.guests));
  const coupon = groupOn ? null : couponFor(ev, couponCode);
  const disc = groupOn ? Math.round(sub * g.pct / 100) : coupon ? Math.round(sub * coupon.pct / 100) : 0;
  const typed = String(couponCode || "").toUpperCase().trim(), credit = groupOn && ev.coupons && Object.prototype.hasOwnProperty.call(ev.coupons, typed) ? " + " + typed : "";
  return { items, amount: sub - disc, coupon: coupon ? coupon.code : (groupOn ? "GROUP" + credit : "") };
}
function createPassOrder(b, ev, parent, phone, email) {
  const q = quotePasses(ev, b.passes, b.coupon), under5 = Math.max(0, Math.min(10, parseInt(b.under5, 10) || 0));
  const counts = {}; q.items.forEach((it) => (counts[it.name] = (counts[it.name] || 0) + 1));
  const text = Object.keys(counts).map((k) => `${counts[k]} × ${k}`).join(", ") + (under5 ? `; under 5 (free): ${under5}` : "");
  // Lead guest (18+, shows Aadhaar at entry) and every guest's full name and age
  const leadAge = parseInt(b.leadAge, 10);
  if (!(leadAge >= 18 && leadAge <= 99)) throw new Error("The lead guest must be 18 or older.");
  const guests = (Array.isArray(b.guests) ? b.guests : []).slice(0, 60).map((g) => ({ name: clean(g.name, 60), age: parseInt(g.age, 10), pass: clean(g.pass, 40) }))
    .filter((g) => g.name && g.age >= 0 && g.age <= 99);
  const guestText = [`Lead: ${clean(parent, 60)} (${leadAge})`].concat(guests.map((g) => `${g.name} (${g.age}${g.pass ? ", " + g.pass : ""})`)).join("; ");
  const code = newCode(ev.code);
  const order = razorpay("post", "/v1/orders", { amount: q.amount * 100, currency: "INR", receipt: code, notes: { booking: code, event: ev.title } });
  sheet("Bookings").appendRow([code, new Date(), ev.title, safe(parent), "'" + phone, safe(email), text, q.items.length, q.amount, "Payment pending", order.id, "", "", "",
    safe(clean(b.notes, 300)), b.eventId, JSON.stringify(q.items), q.coupon, under5, safe(guestText)]);
  return { ok: true, code, orderId: order.id, amount: q.amount * 100 };
}

function verifyPayment(b) {
  const row = findRow(COL["Booking code"], String(b.code || ""));
  if (!row) throw new Error("Booking not found.");
  const rec = readRow(row);
  if (rec.status === "Paid") return { ok: true, booking: publicBooking(rec) };
  if (String(b.razorpay_order_id) !== rec.orderId) throw new Error("Payment doesn't match this booking.");
  const expected = hmacHex(rec.orderId + "|" + b.razorpay_payment_id, prop("RAZORPAY_KEY_SECRET"));
  if (expected !== String(b.razorpay_signature)) throw new Error("Payment couldn't be verified.");
  finalize(row, String(b.razorpay_payment_id));
  return { ok: true, booking: publicBooking(readRow(row)) };
}

// Razorpay webhook (payment.captured / order.paid) — catches payments where the parent closed the page early.
// Apps Script can't read the signature header, so we re-check the payment with Razorpay's API instead.
function handleWebhook(body) {
  const p = body.payload && body.payload.payment && body.payload.payment.entity;
  if (!p || !p.order_id) return { ok: true };
  const row = findRow(COL["Razorpay order"], p.order_id);
  if (!row) return { ok: true };
  if (readRow(row).status !== "Paid") finalize(row, p.id);
  return { ok: true };
}

function finalize(row, paymentId) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const rec = readRow(row);
    if (rec.status === "Paid") return;
    const pay = razorpay("get", "/v1/payments/" + encodeURIComponent(paymentId));
    if (pay.order_id !== rec.orderId) throw new Error("Payment belongs to a different order.");
    if (Number(pay.amount) !== Number(rec.amount) * 100) throw new Error("Payment amount doesn't match.");
    if (pay.status === "authorized") razorpay("post", "/v1/payments/" + encodeURIComponent(paymentId) + "/capture", { amount: pay.amount, currency: "INR" });
    else if (pay.status !== "captured") throw new Error("Payment isn't complete yet.");

    const sh = sheet("Bookings");
    sh.getRange(row, COL["Status"]).setValue("Paid");
    sh.getRange(row, COL["Razorpay payment"]).setValue(paymentId);
    sh.getRange(row, COL["Paid at"]).setValue(new Date());
    SpreadsheetApp.flush();
    const paid = readRow(row);
    try { emailParent(paid); sh.getRange(row, COL["Pass emailed"]).setValue("Yes"); } catch (err) { console.error("Parent email failed", err); sh.getRange(row, COL["Pass emailed"]).setValue("Failed: " + err.message); }
    alertOwner(`New booking PAID ✅\n${paid.code} · ${paid.event}\n${paid.parent} · +91 ${paid.phone}\n${paid.email}\n${paid.guestList ? "Passes" : "Children"}: ${paid.kidsText}\n${paid.guestList ? "Guests: " + paid.guestList + "\n" : ""}Amount: ₹${paid.amount}\n\n` +
      `Send the parent a WhatsApp confirmation (one tap, then press send):\n${parentWhatsAppLink(paid)}`,
      `New booking paid: ${paid.code} · ${paid.parent} · ₹${paid.amount}`);
  } finally { lock.releaseLock(); }
}

function lookup(b) {
  const row = findRow(COL["Booking code"], String(b.code || "").toUpperCase().trim());
  if (!row) throw new Error("Not found.");
  const rec = readRow(row);
  if (rec.phone !== cleanPhone(b.phone)) throw new Error("Not found.");
  return { ok: true, booking: publicBooking(rec) };
}

/* ---------- Enquiries + notify list ---------- */
function saveEnquiry(b) {
  const name = clean(b.name, 80), phone = cleanPhone(b.phone);
  if (name.length < 2 || !/^[6-9]\d{9}$/.test(phone)) throw new Error("Name and a 10-digit number are needed.");
  const r = [new Date(), safe(clean(b.type, 60)), safe(name), "'" + phone, safe(clean(b.email, 120)), safe(clean(b.date, 20)), safe(clean(b.guests, 10)), safe(clean(b.ageGroup, 20)), safe(clean(b.notes, 600))];
  sheet("Enquiries").appendRow(r);
  alertOwner(`New ENQUIRY 📩 ${r[1]}\n${name} · +91 ${phone}\n${r[4]}\nDate: ${r[5] || "-"} · Guests: ${r[6] || "-"} · ${r[7]}\n${clean(b.notes, 300)}`, `New enquiry: ${r[1]} · ${name}`);
  return { ok: true };
}

function saveNotify(b) {
  const name = clean(b.name, 80), phone = cleanPhone(b.phone);
  if (name.length < 2 || !/^[6-9]\d{9}$/.test(phone)) throw new Error("Name and a 10-digit number are needed.");
  sheet("Notify").appendRow([new Date(), safe(clean(b.eventTitle, 80)), safe(name), "'" + phone, safe(clean(b.email, 120)), clean(b.eventId, 40)]);
  return { ok: true };
}

/* ---------- Emails + alerts ---------- */
function emailParent(rec) {
  const ev = EVENTS[rec.eventId] || {};
  if (ev.theme === "gala") return emailGala(rec, ev);
  const pages = rec.kids.map((k, i) => passHtml(rec, ev, k, i)).join('<div style="page-break-after:always"></div>');
  const pdf = Utilities.newBlob(`<html><body style="margin:0">${pages}</body></html>`, "text/html", "pass.html").getAs("application/pdf").setName(`MONACHI-${rec.code}-Party-Pass.pdf`);
  const names = rec.kids.map((k) => k.name).join(", "), isPass = rec.kids.some((k) => k.admits);
  const html = `<div style="font-family:Arial,sans-serif;color:#1D2240;max-width:560px">
    <h2 style="margin:0 0 8px">You're booked for ${esc(rec.event)}! 🎉</h2>
    <p>Hi ${esc(rec.parent)}, thank you for booking with MONACHI. ${isPass ? `Your entry passes (<b>${esc(rec.kidsText)}</b>) are attached as a PDF.` : `Your Party Pass for <b>${esc(names)}</b> is attached as a PDF.`} Please show it at the entry (on your phone is fine).</p>
    <table style="border-collapse:collapse;font-size:14px">
      <tr><td style="padding:4px 12px 4px 0;color:#66657A">Booking</td><td><b>${rec.code}</b></td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#66657A">Date</td><td>${esc(ev.date || "")}, ${esc(ev.time || "")}</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#66657A">Venue</td><td>${esc(ev.venue || "")}</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#66657A">Paid</td><td>₹${rec.amount}</td></tr>
    </table>
    <p>Questions? WhatsApp us on +91 72170 54807, email monachi.bookings@gmail.com · Instagram @monachi.curates</p>
    <p style="color:#B8924A">Team MONACHI · Crafting Celebrations</p></div>`;
  MailApp.sendEmail({ to: rec.email, subject: `Your MONACHI Party Pass · ${rec.event} · ${rec.code}`, htmlBody: html, attachments: [pdf], name: "MONACHI Events", replyTo: prop("OWNER_EMAIL") || "monachi.bookings@gmail.com" });
}

function passHtml(rec, ev, kid, i) {
  return `<div style="font-family:Arial,sans-serif;background:#1B1335;color:#F7EEDD;padding:36px;width:640px">
    <div style="text-align:center;font-size:34px;font-weight:bold;letter-spacing:3px"><span style="color:#E0306A">M</span><span style="color:#F39200">O</span><span style="color:#00A0AA">N</span><span style="color:#8A5BD0">AC</span>HI</div>
    <div style="text-align:center;color:#F9C440;font-size:11px;letter-spacing:5px;margin-top:4px">CRAFTING CELEBRATIONS</div>
    <div style="text-align:center;color:#F9C440;font-size:14px;letter-spacing:6px;margin-top:18px">PARTY PASS</div>
    <div style="text-align:center;color:#F7931E;font-size:40px;font-weight:bold;margin:6px 0 20px">${esc(rec.event)}</div>
    <div style="background:#FCF2DC;color:#1B1335;border-radius:18px;padding:26px">
      <div style="font-size:12px;letter-spacing:3px;color:#6E6390">${kid.admits ? "ADMITS " + esc(kid.admits).toUpperCase() : "ADMIT ONE CHILD"} <span style="float:right;color:#157F5B;border:2px solid #157F5B;border-radius:8px;padding:2px 10px;letter-spacing:1px">✓ PAID</span></div>
      <div style="font-size:44px;font-weight:bold;margin-top:14px">${esc(kid.name)}</div>
      <div style="font-size:18px;color:#6E6390">${kid.admits ? `Pass ${i + 1} of ${rec.kids.length}` : "Age " + kid.age}</div>
      <table style="width:100%;margin-top:18px;font-size:16px;border-collapse:collapse">
        <tr><td style="padding:8px 0;color:#6E6390;font-size:11px;letter-spacing:2px">PARENT</td><td style="color:#6E6390;font-size:11px;letter-spacing:2px">DATE</td></tr>
        <tr><td style="font-weight:bold">${esc(rec.parent)}</td><td style="font-weight:bold">${esc(ev.short || ev.date || "")}</td></tr>
        <tr><td style="padding:14px 0 8px;color:#6E6390;font-size:11px;letter-spacing:2px">TIME</td><td style="padding-top:14px;color:#6E6390;font-size:11px;letter-spacing:2px">VENUE</td></tr>
        <tr><td style="font-weight:bold">${esc(ev.time || "")}</td><td style="font-weight:bold">${esc(ev.venue || "")}</td></tr>
      </table>
      <div style="border-top:2px dashed #C9BFA8;margin:22px 0 14px"></div>
      <div style="font-size:11px;letter-spacing:2px;color:#6E6390">PASS ID</div>
      <div style="font-size:28px;font-weight:bold">${rec.code}-${i + 1}</div>
      <div style="font-size:14px;color:#6E6390">Show this pass at the entry</div>
    </div>
    <div style="text-align:center;font-size:13px;margin-top:18px">WhatsApp +91 72170 54807 · Instagram @monachi.curates</div>
  </div>`;
}

// Free "click to chat" link that opens WhatsApp with a ready confirmation for the parent.
// Automatic WhatsApp sending to parents needs Meta's paid WhatsApp Business API.
function parentWhatsAppLink(rec) {
  const ev = EVENTS[rec.eventId] || {};
  const names = rec.kids.map((k) => k.name).join(", ");
  const msg = `Hi ${rec.parent}! 🎉 Your booking for the MONACHI ${rec.event} is confirmed.\n\n` +
    `Booking: ${rec.code}\n${rec.kids.some((k) => k.admits) ? "Passes: " + rec.kidsText : `Child${rec.kids.length > 1 ? "ren" : ""}: ${names}`}\nPaid: ₹${rec.amount}\n` +
    `${ev.date || ""}, ${ev.time || ""}\nVenue: ${ev.venue || ""}\n\n` +
    `Your ${ev.theme === "gala" ? "Gala entry pass" : "Party Pass"} has been emailed to ${rec.email}. You can also download it any time at ${SITE_URL}${ev.page || ""}#mypass (booking code + this number).\n\n` +
    `Please show the pass at the entry. See you there! – Team MONACHI`;
  return "https://wa.me/91" + rec.phone + "?text=" + encodeURIComponent(msg);
}

function alertOwner(text, subject) {
  const to = prop("OWNER_EMAIL");
  if (to) try { MailApp.sendEmail(to, subject, text); } catch (err) { console.error("Owner email failed", err); }
  const phone = prop("OWNER_WHATSAPP"), key = prop("CALLMEBOT_APIKEY");
  if (phone && key) try {
    UrlFetchApp.fetch("https://api.callmebot.com/whatsapp.php?phone=" + encodeURIComponent(phone) + "&text=" + encodeURIComponent(text) + "&apikey=" + encodeURIComponent(key), { muteHttpExceptions: true });
  } catch (err) { console.error("WhatsApp alert failed", err); }
}

/* ---------- Helpers ---------- */
function razorpay(method, path, payload) {
  const id = prop("RAZORPAY_KEY_ID"), secret = prop("RAZORPAY_KEY_SECRET");
  if (!id || !secret) throw new Error("Online payment isn't set up yet.");
  const res = UrlFetchApp.fetch("https://api.razorpay.com" + path, {
    method, contentType: "application/json", muteHttpExceptions: true,
    headers: { Authorization: "Basic " + Utilities.base64Encode(id + ":" + secret) },
    payload: payload ? JSON.stringify(payload) : undefined
  });
  const data = JSON.parse(res.getContentText() || "{}");
  if (res.getResponseCode() >= 300) throw new Error((data.error && data.error.description) || "Payment service error.");
  return data;
}
function hmacHex(value, key) { return Utilities.computeHmacSha256Signature(value, key).map((b) => ("0" + (b & 0xff).toString(16)).slice(-2)).join(""); }
function sheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(SHEETS[name]); sh.setFrozenRows(1); sh.getRange(1, 1, 1, SHEETS[name].length).setFontWeight("bold"); }
  else if (sh.getLastColumn() < SHEETS[name].length) sh.getRange(1, 1, 1, SHEETS[name].length).setValues([SHEETS[name]]).setFontWeight("bold"); // new columns added later
  return sh;
}
function findRow(col, value) {
  const sh = sheet("Bookings"), n = sh.getLastRow(); if (n < 2 || !value) return 0;
  const vals = sh.getRange(2, col, n - 1, 1).getValues();
  for (let i = vals.length - 1; i >= 0; i--) if (String(vals[i][0]) === value) return i + 2;
  return 0;
}
function readRow(row) {
  const v = sheet("Bookings").getRange(row, 1, 1, SHEETS.Bookings.length).getValues()[0], g = (h) => v[COL[h] - 1];
  let kids = []; try { kids = JSON.parse(g("Children JSON") || "[]"); } catch (_) {}
  return { code: String(g("Booking code")), event: g("Event"), parent: g("Parent name"), phone: String(g("WhatsApp")).replace(/\D/g, ""), email: g("Email"),
    kidsText: g("Children"), amount: Number(g("Amount (₹)")), status: g("Status"), orderId: String(g("Razorpay order")), eventId: g("Event id"), kids, guestList: g("Guest list") || "" };
}
function publicBooking(rec) {
  const ev = EVENTS[rec.eventId] || {};
  return { code: rec.code, eventId: rec.eventId, eventTitle: rec.event, date: ev.date, time: ev.time, venue: ev.venue, parent: rec.parent, phone: rec.phone, email: rec.email, kids: rec.kids, amount: rec.amount, status: rec.status, guestList: rec.guestList };
}
function newCode(prefix) { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)]; return `MON-${prefix}-${s}`; }
function prop(k) { return PropertiesService.getScriptProperties().getProperty(k) || ""; }
function clean(v, max) { return String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max); }
function cleanPhone(v) { let p = String(v || "").replace(/\D/g, ""); if (p.length === 12 && p.startsWith("91")) p = p.slice(2); if (p.length === 11 && p.startsWith("0")) p = p.slice(1); return p; }
function safe(v) { return /^[=+\-@]/.test(v) ? "'" + v : v; } // stops spreadsheet formula injection
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* Run once from the editor (select "setup" → Run) to create the sheets and grant permissions. */
function setup() { Object.keys(SHEETS).forEach(sheet); MailApp.getRemainingDailyQuota(); UrlFetchApp.fetch("https://api.razorpay.com", { muteHttpExceptions: true }); }

/* Optional: send a test alert to yourself. */
function testAlert() { alertOwner("MONACHI test alert ✅ Bookings will arrive like this.", "MONACHI test alert"); }

/* ---------- MONACHI Report: website visits (GoatCounter) + bookings in one tab ---------- */
// One-time setup: put your GoatCounter API key in Project Settings → Script properties as GOATCOUNTER_TOKEN,
// then run setupReport() once from the editor. After that the "Report" tab refreshes itself every hour.
const GC_SITE = "monachi", GC_SINCE = "2026-12-16T00:00:00Z";

function setupReport() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === "syncReport").forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("syncReport").timeBased().everyHours(1).create();
  syncReport();
}

function gc(path, params) {
  const token = prop("GOATCOUNTER_TOKEN"); if (!token) throw new Error("Add GOATCOUNTER_TOKEN in Script properties first.");
  const q = Object.keys(params || {}).map((k) => k + "=" + encodeURIComponent(params[k])).join("&");
  const r = UrlFetchApp.fetch("https://" + GC_SITE + ".goatcounter.com/api/v0" + path + (q ? "?" + q : ""),
    { headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, muteHttpExceptions: true });
  if (r.getResponseCode() === 404) { console.warn("GoatCounter " + path + ": no data yet"); return {}; } // brand-new or empty range
  if (r.getResponseCode() !== 200) throw new Error("GoatCounter " + path + ": " + r.getResponseCode() + " " + r.getContentText().slice(0, 200));
  Utilities.sleep(300); // API allows 4 requests a second
  return JSON.parse(r.getContentText());
}

function syncReport() {
  const hour = 3600e3, end = new Date(Math.ceil(Date.now() / hour) * hour).toISOString().replace(/\.\d+Z$/, "Z");
  const range = (from) => ({ start: from, end: end });
  const daysAgo = (n) => new Date(Math.floor((Date.now() - n * 864e5) / hour) * hour).toISOString().replace(/\.\d+Z$/, "Z");
  const all = range(GC_SINCE), wk = range(daysAgo(7) < GC_SINCE ? GC_SINCE : daysAgo(7));

  const total = gc("/stats/total", all), hitsAll = gc("/stats/hits", Object.assign({ limit: 100 }, all)).hits || [];
  const hitsWk = gc("/stats/hits", Object.assign({ limit: 100 }, wk)).hits || [];
  const refs = gc("/stats/toprefs", Object.assign({ limit: 15 }, all)).stats || [];
  let locs = []; try { locs = gc("/stats/locations", Object.assign({ limit: 10 }, all)).stats || []; } catch (_) {}
  const wkCount = {}; hitsWk.forEach((h) => (wkCount[h.path] = h.count));
  const today = Utilities.formatDate(new Date(), "UTC", "yyyy-MM-dd");
  const days = (total.stats || []).map((s) => [s.day, s.daily]);
  const visitsToday = (days.find((d) => d[0] === today) || [0, 0])[1];
  const visits7 = days.slice(-7).reduce((a, d) => a + d[1], 0);
  const pages = hitsAll.filter((h) => !h.event), events = hitsAll.filter((h) => h.event);
  const clicks = events.filter((h) => !/^shop-scan-/.test(h.path)), shops = events.filter((h) => /^shop-scan-/.test(h.path));

  // Bookings, enquiries, notify from this spreadsheet
  const rows = (name) => { const v = sheet(name).getDataRange().getValues(); v.shift(); return v.filter((r) => r.join("") !== ""); };
  const bk = rows("Bookings"), enq = rows("Enquiries"), ntf = rows("Notify"), c = (h) => COL[h] - 1;
  const paid = bk.filter((r) => r[c("Status")] === "Paid");
  const byEvent = {};
  paid.forEach((r) => { const e = r[c("Event")] || "Other"; const o = byEvent[e] = byEvent[e] || [0, 0, 0]; o[0]++; o[1] += Number(r[c("No. of children")]) || 0; o[2] += Number(r[c("Amount (₹)")]) || 0; });
  const byCoupon = {}; paid.forEach((r) => { const k = String(r[c("Coupon")] || "").trim().replace(/^GROUP \+ /, ""); if (k) byCoupon[k] = (byCoupon[k] || 0) + 1; });

  const out = [], fmt = [];
  const sec = (t) => { out.push(["", "", "", ""]); out.push([t, "", "", ""]); fmt.push(["sec", out.length]); };
  const hdr = (a) => { out.push(a.concat(["", "", "", ""]).slice(0, 4)); fmt.push(["hdr", out.length]); };
  const row = (a) => out.push(a.concat(["", "", "", ""]).slice(0, 4));
  row(["MONACHI Report", "Updated " + Utilities.formatDate(new Date(), "Asia/Kolkata", "d MMM yyyy, h:mm a") + " IST", "", ""]); fmt.push(["title", 1]);
  row(["Refreshes every hour. Website numbers start 16 Dec 2026.", "", "", ""]);

  sec("SUMMARY");
  hdr(["Measure", "Value", "", ""]);
  row(["Website visits today", visitsToday]); row(["Website visits, last 7 days", visits7]);
  row(["Website visits since 16 Dec", days.reduce((a, d) => a + d[1], 0)]);
  row(["Paid bookings", paid.length]); row(["Passes / children booked", paid.reduce((a, r) => a + (Number(r[c("No. of children")]) || 0), 0)]);
  row(["Amount collected (₹)", paid.reduce((a, r) => a + (Number(r[c("Amount (₹)")]) || 0), 0)]);
  row(["Started but not paid", bk.length - paid.length]);
  row(["Private-party enquiries", enq.length]); row(["'Notify me' sign-ups", ntf.length]);

  sec("PAID BOOKINGS BY EVENT");
  hdr(["Event", "Bookings", "Passes / children", "Amount (₹)"]);
  Object.keys(byEvent).forEach((e) => row([e].concat(byEvent[e]))); if (!paid.length) row(["No paid bookings yet"]);

  sec("BUTTON CLICKS");
  hdr(["Button", "Since 16 Dec", "Last 7 days", ""]);
  const label = { "click-book": "Book (started booking)", "click-pay-now": "Pay now", "click-explore-gala": "Explore the Gala", "click-whatsapp": "WhatsApp", "click-offers": "Offers",
    "click-instagram": "Instagram", "click-facebook": "Facebook", "click-email": "Email", "click-call": "Call", "click-book-locked": "Book (before 14 Dec)" };
  clicks.sort((a, b) => b.count - a.count).forEach((h) => row([label[h.path] || h.path, h.count, wkCount[h.path] || 0])); if (!clicks.length) row(["No clicks yet"]);

  sec("PARTNER SHOPS (poster QR scans)");
  hdr(["Shop code", "Scans since 16 Dec", "Last 7 days", "Paid bookings with this code"]);
  shops.sort((a, b) => b.count - a.count).forEach((h) => { const code = h.path.replace("shop-scan-", ""); row([code, h.count, wkCount[h.path] || 0, byCoupon[code] || byCoupon[code + "GALA10"] || 0]); });
  if (!shops.length) row(["No shop scans yet"]);

  sec("PAGES VISITED");
  hdr(["Page", "Visits since 16 Dec", "Last 7 days", "Title"]);
  pages.sort((a, b) => b.count - a.count).forEach((h) => row([h.path, h.count, wkCount[h.path] || 0, h.title || ""]));

  sec("WHERE VISITORS CAME FROM");
  hdr(["Source", "Visits", "", ""]);
  refs.forEach((s) => row([s.name || "(direct / unknown)", s.count])); if (!refs.length) row(["No data yet"]);

  if (locs.length) { sec("VISITOR LOCATIONS"); hdr(["Location", "Visits", "", ""]); locs.forEach((s) => row([s.name || "Unknown", s.count])); }

  sec("DAILY WEBSITE VISITS");
  hdr(["Date", "Visits", "", ""]);
  days.slice().reverse().forEach((d) => row([d[0], d[1]]));

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName("Report"); if (!sh) { sh = ss.insertSheet("Report", 0); }
  sh.clear(); sh.getRange(1, 1, out.length, 4).setValues(out).setFontFamily("Montserrat").setVerticalAlignment("middle");
  fmt.forEach(([k, r]) => {
    const g = sh.getRange(r, 1, 1, 4);
    if (k === "title") g.setFontSize(16).setFontWeight("bold").setFontColor("#B8924A");
    if (k === "sec") g.setFontWeight("bold").setFontColor("#FFFFFF").setBackground("#1B1335");
    if (k === "hdr") g.setFontWeight("bold").setBackground("#F6E7C1");
  });
  sh.setColumnWidth(1, 300); sh.setColumnWidths(2, 3, 170); sh.setFrozenRows(2);
  return { ok: true, rows: out.length };
}


/* ---------- Golden Midnight Gala: black & gold entry pass + email ---------- */
function galaGuests(rec) {
  return String(rec.guestList || "").split(";").map((g) => g.trim()).filter(Boolean).map((g) => {
    const lead = /^Lead:/i.test(g), m = g.replace(/^Lead:\s*/i, "").match(/^(.*?)\s*\((\d+)/);
    return { name: m ? m[1] : g, age: m ? m[2] : "", lead };
  });
}
function galaImage(url) {
  try { const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true }); if (r.getResponseCode() === 200) return "data:" + r.getHeaders()["Content-Type"] + ";base64," + Utilities.base64Encode(r.getContent()); } catch (err) { console.error(err); }
  return "";
}
// The Gala pass is drawn as one landscape Google Slides "ticket" and exported to PDF.
// (Google's HTML-to-PDF drops background colours, so a black pass can't be made from HTML.)
function galaPassPdf(rec, ev) {
  const G = "#E3C27F", G2 = "#B8924A", IV = "#F7EEDD", SOFT = "#A89F8E", BG = "#0B0A0F", CARD = "#17141D";
  const pres = SlidesApp.create("MONACHI pass " + rec.code), file = DriveApp.getFileById(pres.getId());
  try {
    const sl = pres.getSlides()[0]; sl.getPageElements().forEach((e) => e.remove());
    sl.getBackground().setSolidFill(BG);
    const W = pres.getPageWidth(), H = pres.getPageHeight(); // 720 × 405 pt
    const tb = (text, x, y, w, h, o) => {
      o = o || {}; const box = sl.insertTextBox(String(text), x, y, w, h), tr = box.getText(), st = tr.getTextStyle();
      st.setFontFamily(o.font || "Montserrat").setFontSize(o.size || 10).setForegroundColor(o.color || IV).setBold(Boolean(o.bold)).setItalic(Boolean(o.italic));
      tr.getParagraphStyle().setParagraphAlignment(o.align === "center" ? SlidesApp.ParagraphAlignment.CENTER : o.align === "right" ? SlidesApp.ParagraphAlignment.END : SlidesApp.ParagraphAlignment.START)
        .setSpaceAbove(0).setSpaceBelow(o.gap || 0).setLineSpacing(o.line || 100);
      box.setContentAlignment(SlidesApp.ContentAlignment.TOP); return box;
    };
    const rect = (x, y, w, h, fill, line, weight) => {
      const r = sl.insertShape(SlidesApp.ShapeType.RECTANGLE, x, y, w, h);
      if (fill) r.getFill().setSolidFill(fill); else r.getFill().setTransparent();
      if (line) { r.getBorder().getLineFill().setSolidFill(line); r.getBorder().setWeight(weight || 1); } else r.getBorder().setTransparent();
      return r;
    };
    const img = (url) => { try { const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true }); return r.getResponseCode() === 200 ? r.getBlob() : null; } catch (_) { return null; } };
    const LW = 468; // left column width

    // Left: fireworks, title, guests, details
    const banner = img(SITE_URL + "assets/pass/nye-fireworks.jpg");
    if (banner) sl.insertImage(banner, 0, 0, LW, LW * 307 / 1200);
    tb("MONACHI  PRESENTS", 0, 92, LW, 16, { size: 8, color: G, align: "center", bold: true });
    tb("THE GOLDEN MIDNIGHT GALA", 0, 106, LW, 30, { font: "Cinzel", size: 23, color: G, align: "center", bold: true });
    tb("2027   ·   NEW YEAR'S EVE   ·   ENTRY PASS", 0, 136, LW, 16, { size: 8.5, color: IV, align: "center" });
    const ln = sl.insertLine(SlidesApp.LineCategory.STRAIGHT, 84, 156, LW - 84, 156); ln.getLineFill().setSolidFill(G2); ln.setWeight(0.75);

    const guests = galaGuests(rec), n = guests.length || 1, cols = n > 7 ? 2 : 1, rows = Math.ceil(n / cols);
    const fs = rows > 9 ? 7.5 : rows > 7 ? 8.5 : 10;
    tb("GUESTS", 28, 164, 200, 12, { size: 7, color: G2, bold: true });
    const colW = (LW - 56) / cols;
    for (let c = 0; c < cols; c++) {
      const part = (guests.length ? guests : [{ name: rec.parent, age: "" }]).slice(c * rows, (c + 1) * rows);
      const t = part.map((x) => `${x.name}${x.age ? "  ·  " + x.age : ""}${x.lead ? "  (lead)" : ""}`).join("\n");
      tb(t, 28 + c * colW, 177, colW - 6, 120, { size: fs, color: IV, line: 115 });
    }
    const L = (t, x, y, w) => tb(t, x, y, w, 12, { size: 7, color: G2, bold: true });
    const V = (t, x, y, w, color) => tb(t, x, y, w, 16, { size: 10, color: color || IV, bold: true });
    L("DATE", 28, 300, 120); V(ev.short || ev.date || "", 28, 311, 130);
    L("TIME", 160, 300, 120); V(ev.time || "", 160, 311, 140);
    L("DRESS CODE", 306, 300, 150); V(ev.dress || "", 306, 311, 150, G);
    L("VENUE", 28, 332, 120); tb(ev.venue || "", 28, 343, LW - 40, 26, { size: 9, color: IV, bold: true });
    tb("See you on the 31st! ✨", 28, 372, 220, 20, { font: "Playfair Display", size: 13, color: G, italic: true });
    tb("WhatsApp +91 72170 54807  ·  @monachi.curates", 220, 377, LW - 232, 14, { size: 7, color: SOFT, align: "right" });

    // Right: ticket stub card
    const X = LW + 12, CW = W - X - 12;
    rect(X, 12, CW, H - 24, CARD, G2, 1);
    tb("ENTRY PASS", X, 24, CW, 14, { font: "Cinzel", size: 10, color: G, align: "center", bold: true });
    const qr = img("https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=" + encodeURIComponent("MONACHI GALA " + rec.code));
    if (qr) { rect(X + (CW - 124) / 2, 44, 124, 124, "#FFFFFF", G, 2); sl.insertImage(qr, X + (CW - 116) / 2, 48, 116, 116); }
    tb("BOOKING CODE", X, 178, CW, 12, { size: 7, color: G2, align: "center", bold: true });
    tb(rec.code, X, 190, CW, 26, { font: "Cinzel", size: 20, color: G, align: "center", bold: true });
    tb("PASSES", X, 222, CW, 12, { size: 7, color: G2, align: "center", bold: true });
    tb(rec.kidsText, X + 10, 234, CW - 20, 40, { size: 10, color: IV, align: "center", bold: true });
    rect(X + (CW - 70) / 2, 280, 70, 20, null, G, 1);
    tb("✓  PAID", X + (CW - 70) / 2, 284, 70, 14, { size: 8, color: G, align: "center", bold: true });
    tb("Show this pass at the entry.\nLead guest: bring a photo ID (Aadhaar).\nAges are checked at the entry.", X + 10, 312, CW - 20, 50, { size: 7.5, color: SOFT, align: "center", line: 125 });
    pres.saveAndClose();
    return file.getAs("application/pdf").setName(`MONACHI-Gala-Pass-${rec.code}.pdf`);
  } finally { file.setTrashed(true); }
}
function emailGala(rec, ev, opts) {
  opts = opts || {};
  const G = "#B8924A", link = SITE_URL + (ev.page || "") + "#mypass";
  const days = galaDaysLeft(), when = days <= 0 ? "TONIGHT'S THE NIGHT" : days === 1 ? "TOMORROW NIGHT" : days + " DAYS TO GO";
  const pdf = galaPassPdf(rec, ev);
  const row = (k, v) => `<tr><td style="padding:7px 14px 7px 0;color:#8A8296;font-size:13px;white-space:nowrap;vertical-align:top">${k}</td><td style="padding:7px 0;color:#1B1726;font-size:14px">${v}</td></tr>`;
  const html = `<div style="background:#F4EFE6;padding:18px 0;font-family:Arial,sans-serif"><div style="max-width:580px;margin:0 auto;background:#fff">
  <div style="background:#0B0A0F;text-align:center;padding:0 0 22px">
    <img src="${SITE_URL}assets/pass/nye-fireworks.jpg" alt="" style="display:block;width:100%;max-width:580px">
    <div style="color:#E3C27F;font-size:11px;letter-spacing:5px;margin-top:-18px">MONACHI PRESENTS</div>
    <div style="color:#E3C27F;font-family:Georgia,serif;font-size:28px;letter-spacing:1px;margin-top:6px">The Golden Midnight Gala 2027</div>
    <div style="color:#F7EEDD;font-size:13px;letter-spacing:3px;margin-top:8px">${opts.reminder ? when : "YOU'RE ON THE GUEST LIST"} ✨</div>
  </div>
  <div style="padding:24px 28px">
    <p style="margin:0 0 14px;font-size:15px;color:#1B1726">Hi ${esc(rec.parent)},</p>
    <p style="margin:0 0 16px;font-size:15px;color:#1B1726;line-height:1.55">${opts.reminder ? "The countdown is on! Here's everything you need for the Gala, with your entry pass attached again so it's easy to find on the night. Show it at the entry (on your phone is fine)." : "Thank you for booking with MONACHI! Your entry pass is attached as a PDF. Show it at the entry (on your phone is fine). We can't wait to ring in 2027 with you."}</p>
    <table style="border-collapse:collapse;width:100%;border-top:1px solid #EEE6D6;border-bottom:1px solid #EEE6D6">
      ${row("Booking code", `<b style="letter-spacing:2px">${rec.code}</b>`)}
      ${row("Passes", esc(rec.kidsText))}
      ${row("Date", `${esc(ev.date || "")}, ${esc(ev.time || "")}`)}
      ${row("Venue", `${esc(ev.venue || "")}${ev.map ? ` · <a href="${ev.map}" style="color:${G}">Open map</a>` : ""}`)}
      ${row("Dress code", `<span style="color:${G};font-weight:bold">${esc(ev.dress || "")}</span>`)}
      ${row("Paid", "₹" + rec.amount)}
    </table>
    <p style="margin:18px 0 6px;font-size:13px;color:#1B1726;font-weight:bold;letter-spacing:1px">BEFORE YOU COME</p>
    <ul style="margin:0;padding-left:18px;font-size:14px;color:#3A3446;line-height:1.7">
      <li>The lead guest brings a photo ID (Aadhaar).</li>
      <li>Ages are checked at the entry; a guest of a different age pays the counter price for the right pass.</li>
      <li>Lost the email? Download your pass any time: <a href="${link}" style="color:${G}">My pass</a> (booking code + phone number).</li>
    </ul>
    <p style="margin:20px 0 0;font-size:13px;color:#6B6478">Questions? WhatsApp +91 72170 54807 · monachi.bookings@gmail.com · Instagram @monachi.curates</p>
    <p style="margin:14px 0 0;color:${G};font-family:Georgia,serif;font-style:italic;font-size:16px">See you on the 31st! – Team MONACHI</p>
  </div></div></div>`;
  MailApp.sendEmail({ to: rec.email, subject: opts.reminder ? `${days <= 0 ? "Tonight" : days === 1 ? "Tomorrow" : days + " days to go"} ✨ Your Gala entry pass · The Golden Midnight Gala 2027 · ${rec.code}` : `Your Gala entry pass ✨ The Golden Midnight Gala 2027 · ${rec.code}`, htmlBody: html, attachments: [pdf], name: "MONACHI Events", replyTo: prop("OWNER_EMAIL") || "monachi.bookings@gmail.com" });
  if (!opts.reminder && Date.now() >= Date.parse(GALA_REMINDER.start)) PropertiesService.getScriptProperties().setProperty("REM_" + rec.code, "with pass");
}

// Editor helper: emails a sample Gala confirmation (with the PDF pass) to OWNER_EMAIL only, to check the design.
function previewGalaPass() {
  const to = prop("OWNER_EMAIL") || "monachi.bookings@gmail.com";
  emailGala({ code: "NYTEST" + Utilities.formatDate(new Date(), "Asia/Kolkata", "HHmm"), eventId: "nye-2027", parent: "Sample Guest", email: to, kidsText: "1 × Family of 4 - Kids", amount: 2640,
    guestList: "Lead: Sample Guest (36); Riya Guest (34, Family of 4 - Kids); Aarav Guest (8, Family of 4 - Kids); Anaya Guest (6, Family of 4 - Kids)" }, EVENTS["nye-2027"]);
  return "Sample sent to " + to;
}

// Re-send the current pass email for one paid booking (run from the editor).
function resendPass(code) {
  const row = findRow(COL["Booking code"], String(code || "").toUpperCase().trim());
  if (!row) throw new Error("Booking not found: " + code);
  const rec = readRow(row);
  if (rec.status !== "Paid") throw new Error("Booking is not paid: " + code);
  emailParent(rec);
  sheet("Bookings").getRange(row, COL["Pass emailed"]).setValue("Re-sent " + Utilities.formatDate(new Date(), "Asia/Kolkata", "d MMM, h:mm a"));
  console.log("Pass re-sent to " + rec.email + " for " + rec.code);
}
function resendSD3RPF() { resendPass("MON-NY-SD3RPF"); }

// ---- Gala reminder emails (from 28 Dec, 9 AM IST) ----
// Every PAID Gala booking gets one reminder with the pass attached. Bookings paid after the start
// already get the pass email, which counts as their reminder. Sent ones are kept in script
// properties (REM_<code>) and noted in the sheet's "Pass emailed" column, so nobody gets it twice.
const GALA_REMINDER = { event: "nye-2027", start: "2026-12-28T09:00:00+05:30", stop: "2026-12-31T19:00:00+05:30" };
function galaDaysLeft() {
  const today = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd");
  return Math.round((Date.parse("2026-12-31T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
}
function setupGalaReminders() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === "sendGalaReminders").forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("sendGalaReminders").timeBased().everyHours(1).create();
  return "Hourly reminder check is on. First emails go out " + GALA_REMINDER.start;
}
function sendGalaReminders() {
  const now = Date.now();
  if (now < Date.parse(GALA_REMINDER.start) || now > Date.parse(GALA_REMINDER.stop)) return "Outside the reminder window.";
  const lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) return "Busy.";
  try {
    const props = PropertiesService.getScriptProperties(), sh = sheet("Bookings"), n = sh.getLastRow(), started = now;
    let sent = 0, failed = 0;
    for (let row = 2; row <= n; row++) {
      if (Date.now() - started > 4.5 * 60 * 1000) break; // stay under Apps Script's 6-minute limit; the next run continues
      const rec = readRow(row);
      if (rec.eventId !== GALA_REMINDER.event || rec.status !== "Paid" || !rec.email || props.getProperty("REM_" + rec.code)) continue;
      try {
        emailGala(rec, EVENTS[rec.eventId], { reminder: true });
        const stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "d MMM, h:mm a");
        props.setProperty("REM_" + rec.code, stamp);
        const cell = sh.getRange(row, COL["Pass emailed"]); cell.setValue(String(cell.getValue() || "") + " · Reminder " + stamp);
        sent++;
      } catch (err) { failed++; console.error("Reminder failed for " + rec.code, err); }
    }
    if (failed) alertOwner(`Gala reminders: ${sent} sent, ${failed} failed. Check Apps Script → Executions.`, "MONACHI: some Gala reminders failed");
    return `Reminders sent: ${sent}, failed: ${failed}`;
  } finally { lock.releaseLock(); }
}
// Editor helper: emails a sample reminder (as it will look on 28 Dec) to OWNER_EMAIL only.
function previewGalaReminder() {
  const to = prop("OWNER_EMAIL") || "monachi.bookings@gmail.com";
  emailGala({ code: "NYREMIND", eventId: "nye-2027", parent: "Sample Guest", email: to, kidsText: "1 × Family of 4 - Kids", amount: 2640,
    guestList: "Lead: Sample Guest (36); Riya Guest (34, Family of 4 - Kids); Aarav Guest (8, Family of 4 - Kids); Anaya Guest (6, Family of 4 - Kids)" }, EVENTS["nye-2027"], { reminder: true });
  return "Sample reminder sent to " + to;
}

// ---- Check-in list for the entry desk: one email to the owner with every confirmed Gala guest ----
// Run setupGalaGuestList once: it sends a single email on 31 Dec at 6:45 PM IST. Paid and Part paid bookings only.
const GALA_LIST_AT = "2026-12-31T18:45:00+05:30";
function setupGalaGuestList() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === "sendGalaGuestList").forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("sendGalaGuestList").timeBased().at(new Date(GALA_LIST_AT)).create();
  const l = galaGuestList();
  console.log(`Scheduled for ${GALA_LIST_AT}, to ${prop("OWNER_EMAIL") || "monachi.bookings@gmail.com"}. Right now: ${l.bookings} bookings, ${l.people} guests, PDF ${Math.round(galaListPdf(l).getBytes().length / 1024)} KB. ${l.check}`);
}
function galaGuestList() {
  const ev = EVENTS["nye-2027"], sh = sheet("Bookings"), n = sh.getLastRow(), recs = [];
  const v = n > 1 ? sh.getRange(2, 1, n - 1, SHEETS.Bookings.length).getValues() : [];
  v.forEach((r, i) => {
    if (r[COL["Event id"] - 1] !== "nye-2027" || !["Paid", "Part paid"].includes(r[COL["Status"] - 1])) return;
    const rec = readRow(i + 2), under5 = Number(r[COL["Under 5 (free)"] - 1]) || 0;
    const seats = rec.kids.reduce((s, it) => { const p = ev.passes[it.type]; return s + ((p && p.seats) || 1); }, 0) + under5;
    const names = String(rec.guestList).split(";").map((g) => g.trim()).filter(Boolean);
    while (names.length < seats) names.push(""); // name not given while booking: the desk writes it in
    recs.push({ rec, names, part: rec.status === "Part paid", note: String(r[COL["Notes"] - 1] || "") });
  });
  recs.sort((a, b) => String(a.rec.parent).localeCompare(String(b.rec.parent)));
  const people = recs.reduce((s, x) => s + x.names.length, 0), now = Utilities.formatDate(new Date(), "Asia/Kolkata", "d MMM, h:mm a");
  const td = "border:1px solid #BBB;padding:7px 9px;vertical-align:top;font-size:13px;color:#111";
  const rows = recs.map((x, i) => `<tr><td style="${td};text-align:center">${i + 1}</td>
    <td style="${td}"><b style="font-size:15px">${esc(x.rec.parent)}</b><br>${esc(x.rec.phone)}<br><b>${esc(x.rec.code)}</b><br>${esc(x.rec.kidsText)}<br>${x.part ? `<b style="color:#B00020">PART PAID. ${esc(x.note)}</b>` : `<b style="color:#1B7A35">PAID</b>${x.note ? `<br>Note: ${esc(x.note)}` : ""}`}</td>
    <td style="${td};line-height:1.9">${x.names.map((g) => `<span style="font-size:17px">&#9744;</span> ${g ? esc(g.replace(/^Lead: /, "")) : "________________________"}`).join("<br>")}</td>
    <td style="${td};text-align:center"><b>${x.names.length}</b></td></tr>`).join("");
  const th = "border:1px solid #111;color:#111;padding:8px 9px;font-size:12px;text-align:left";
  const html = `<div style="font-family:Arial,sans-serif;max-width:760px;margin:0 auto;color:#111">
    <h2 style="margin:0 0 4px">NYE Gala Night: entry list</h2>
    <p style="margin:0 0 14px;font-size:14px">31 December, 7 PM onwards, Aura Sky Lounge · List made ${now}<br><b>${recs.length} bookings · ${people} guests</b>. Tick each guest as they arrive.</p>
    <table style="border-collapse:collapse;width:100%"><tr><th style="${th}">#</th><th style="${th}">Booking</th><th style="${th}">Guests</th><th style="${th}">Total</th></tr>${rows}</table>
    <p style="font-size:12px;color:#444;margin-top:14px">Online booking stays open until 9 PM. Anyone who books after this list was made comes as a separate "New booking" email.</p></div>`;
  return { html, bookings: recs.length, people, check: recs.map((x) => x.rec.code + ":" + x.names.length).join(", ") };
}
function galaListPdf(l) { return Utilities.newBlob(`<html><head><meta charset="utf-8"></head><body>${l.html}</body></html>`, "text/html", "list.html").getAs("application/pdf").setName("NYE-Gala-entry-list.pdf"); }
function sendGalaGuestList() {
  const props = PropertiesService.getScriptProperties(); if (props.getProperty("GALA_LIST_SENT")) return "Already sent.";
  const l = galaGuestList();
  let pdf = []; try { pdf = [galaListPdf(l)]; } catch (err) { console.error("List PDF failed, sending without it", err); }
  MailApp.sendEmail({ to: prop("OWNER_EMAIL") || "monachi.bookings@gmail.com", subject: `NYE Gala entry list: ${l.bookings} bookings, ${l.people} guests`, htmlBody: l.html, attachments: pdf, name: "MONACHI Events" });
  props.setProperty("GALA_LIST_SENT", new Date().toISOString());
}
