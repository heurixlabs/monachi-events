// Builds the quick pay pages: pay/ and one link per pass (pay/couple/, pay/stag/ ...), each with its own WhatsApp preview.
//   node tools/build-pay-pages.js
const fs = require("fs"), path = require("path");
const SITE = "https://heurixlabs.github.io/monachi-events/", V = "29dec"; // config.js has its own version below
const PAGES = [["", "", "Passes"], ["couple", "couple", "Couple Pass"], ["stag", "adult", "Stag Pass"], ["teen", "teen", "Teen Pass"], ["family-teens", "famteens", "Family Pass"], ["family-kids", "famkids", "Family Pass"], ["kid", "child", "Kid Pass"]];
for (const [slug, pass, title] of PAGES) {
  const root = slug ? "../../" : "../", here = slug ? "../" : "", url = SITE + "pay/" + (slug ? slug + "/" : "");
  const html = `<!doctype html>
<html lang="en" data-root="${root}" data-pass="${pass}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title} · NYE Gala Night at Aura Sky Lounge</title>
<meta name="description" content="Tap to book">
<meta name="robots" content="noindex">
<meta property="og:title" content="${title} · NYE Gala Night at Aura Sky Lounge">
<meta property="og:description" content="Tap to book">
<meta property="og:image" content="${SITE}pay/img/${slug || "all"}.jpg?v=${V}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:url" content="${url}">
<meta name="theme-color" content="#0B0A0F">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@700&family=Cormorant+Garamond:ital,wght@1,600&family=Jost:wght@400;500;600&display=swap">
<link rel="stylesheet" href="${here}pay.css?v=${V}">
</head>
<body>
<header><img src="${here}img/aura.png" alt="Aura Sky Lounge"><h1>NYE Gala Night</h1><p>31 December · 7 PM onwards</p></header>
<main>
<section id="pick">
  <div id="adult" hidden><p>Teens and kids come with an adult.</p><div><button type="button" class="alt" id="add-adult">Add an adult</button><button type="button" class="alt" id="has-adult">Adult has a pass</button></div></div>
  <ul id="list"></ul>
  <p class="hint">Under 5 free · 10+ guests 10% off</p>
</section>
<form id="form" novalidate hidden>
  <button type="button" class="back" id="back">← Change passes</button>
  <p id="sum"></p>
  <div class="two"><label>Your name<input id="name" autocomplete="name"></label><label>Age<input id="age" inputmode="numeric" maxlength="2"></label></div>
  <label>WhatsApp number<input id="phone" type="tel" autocomplete="tel-national"></label>
  <label>Email for your ticket<input id="email" type="email" autocomplete="email"></label>
  <p class="msg" id="msg" role="status"></p>
  <p class="hint">By paying you agree to the <a href="${root}terms.html" target="_blank" rel="noopener">entry rules</a>. Bring your Aadhaar.</p>
</form>
<section id="done" hidden>
  <h2>You're in!</h2><p id="sent"></p><img id="pass" alt="">
  <div class="acts"><a class="alt" id="save-pass" href="#">Save</a><button type="button" class="main" id="share">Share</button></div>
</section>
<section id="shut" hidden><p>Online booking is closed.</p><a class="alt" id="ask" href="#">Ask on WhatsApp</a></section>
</main>
<footer>Brought to you by <img src="${here}img/monachi.png" alt="MONACHI"></footer>
<div id="bar" hidden><div><span><b id="total" aria-live="polite"></b><span id="save"></span></span><button type="button" class="main" id="next">Book</button><button type="submit" form="form" class="main" id="submit-btn" hidden>Pay</button></div></div>
<script src="${root}config.js?v=20261231a"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"></script>
<script src="${root}pass.js?v=${V}"></script>
<script src="${here}pay.js?v=31dec"></script>
<script src="${root}stats.js"></script>
</body>
</html>
`;
  const dir = path.join(__dirname, "..", "pay", slug); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "index.html"), html); console.log("built pay/" + slug);
}
