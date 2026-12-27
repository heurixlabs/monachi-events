// MONACHI Events — site settings. Edit this file to change events, prices and contact details.

window.MONACHI = {
  // Paste the Google Apps Script "Web app" URL here after setup (see SETUP.md).
  // While it is empty the site runs in WhatsApp + UPI mode (no online payment, no automatic pass).
  BACKEND_URL: "https://script.google.com/macros/s/AKfycbxwDjusQhGyCM2Zq5JoTft-4ItwB8pt9bYNjiAsPGpdbkRmUHJTYJS8pATlEfOzRob_tg/exec",

  RAZORPAY_KEY_ID: "rzp_live_TsYOCsFjK2Vvmx",

  WHATSAPP: "917217054807",          // country code + number, digits only
  EMAIL: "monachi.bookings@gmail.com",
  UPI_ID: "monikagupta17681@okaxis", // used in WhatsApp + UPI mode
  UPI_NAME: "Monika Gupta",
  INSTAGRAM: "monachi.curates",
  FACEBOOK: "https://www.facebook.com/profile.php?id=61597661781451",

  // Visit counter: your GoatCounter code (the "xxx" in xxx.goatcounter.com). Empty = off.
  GOATCOUNTER: "monachi",

  // Live website address (used for share links and calendar invites).
  SITE_URL: "https://heurixlabs.github.io/monachi-events/",

  // status: "open" = booking live, "soon" = coming soon card with "Notify me".
  // slug: the event's own page, e.g. slug "halloween" → SITE_URL + "halloween/" (run tools/build_event_pages.py after adding one)
  // start / end: ISO date-time with +05:30 (drives the countdown and "Add to calendar"); leave out until the date is fixed.
  // mapUrl: Google Maps link for the venue.
  // theme: halloween | diwali | christmas | newyear | baking | monachi (colours of the card and the pass)
  // Prices here are for display only. The real price is set in apps-script/Code.gs.
  EVENTS: [
    {
      id: "baking-2026", slug: "little-baker", code: "BK", status: "soon", theme: "baking",
      title: "Little Baker Bakery Workshop", kicker: "Kids workshop",
      lede: "Little chefs mix, bake and decorate treats, and make chocolates to take home.",
      when: "November & December 2026",
      flyer: "assets/flyers/little-baker.jpg"
    },
    {
      id: "christmas-2026", slug: "christmas", code: "XM", status: "soon", theme: "christmas",
      title: "Christmas Party", kicker: "Kids party",
      lede: "Ornament making, Christmas crafts, games and a visit from Santa.",
      when: "December 2026 · date coming soon",
      flyer: "assets/flyers/christmas.jpg"
    },
    {
      id: "nye-2027", slug: "new-year", code: "NY", status: "open", theme: "newyear",
      title: "The Golden Midnight Gala 2027", kicker: "New Year's Eve · family party",
      lede: "You're warmly invited to end 2026 with us and welcome 2027 together: a festive feast, a non-stop DJ, Tambola with cash prizes, surprise games, and fireworks right after the midnight countdown.",
      date: "Thursday, 31 December 2026", short: "Thu 31 Dec 2026", time: "7:00 PM – 12:00 AM",
      start: "2026-12-31T19:00:00+05:30", end: "2027-01-01T00:00:00+05:30",
      venue: "Aura Sky Lounge, Ranipur More (Opp. Prem Nagar Ashram)", city: "Haridwar", passVenue: "Aura Sky Lounge, Haridwar",
      mapUrl: "https://www.google.com/maps/search/?api=1&query=Aura+Sky+Lounge+Haridwar",
      poster: "assets/flyers/nye-gala.jpg?v=27dec", teaser: "assets/video/nye-gala-teaser.mp4?v=27dec", teaserPoster: "assets/video/nye-gala-teaser.jpg", menuImage: "assets/flyers/nye-gala-menu.jpg",
      dress: "Shimmer Gold & Black",
      // Immersive event page (gala.js). No prices on the page itself: prices show only in the booking form and the Offers panel.
      layout: "gala",
      galaHero: "assets/gala/hero.jpg", galaFinale: "assets/gala/fireworks.jpg",
      tagline: "A night to remember.",
      scenes: [
        { id: "fireworks", word: "Sparkle.", line: "The sky turns gold at twelve", img: "assets/gala/fireworks.jpg", tag: "12:00 AM · Grand finale", title: "Midnight fireworks", text: "Count down the final seconds of 2026 together, and the moment the clock strikes twelve, fireworks light up the sky to welcome 2027." },
        { id: "feast", word: "Savour.", line: "An unlimited Gala feast", img: "assets/gala/feast.jpg", tag: "All evening", title: "The Gala feast", text: "A signature mocktail when you arrive, then an unlimited feast all evening: hot soup, starters, a full main course, an assorted bread basket and ice cream.", menu: true },
        { id: "dj", word: "Dance.", line: "Till the clock strikes twelve", img: "assets/gala/dance.jpg", tag: "Live DJ · All night", title: "Non-stop DJ & dance music", text: "Our DJ keeps the floor alive from the first song to the final countdown: non-stop dance music for every age, and a warm bonfire to gather round between songs." },
        { id: "tambola", word: "Play.", line: "Tambola, cash prizes & surprise games", img: "assets/gala/play-tambola.jpg", tag: "Tambola · Surprise games", title: "Tambola & games", text: "Dab your numbers, call your wins and play for real cash prizes, then join our surprise games, where every round has a winner.", more: ["Main Tambola: a cash prize of up to ₹500 for the final Full House. If two or more guests complete the final Full House together, the prize is shared equally between them.", "Tambola tickets are included in the pass for every guest aged 10 and above, so there is nothing extra to pay.", "Children under 10 are welcome to play too: a ticket is ₹100, paid in cash when tickets are sold at the event.", "All other games are free, with assured prizes for adults, teens and kids. We will reveal the surprise games on the night."] },
        { id: "kids", word: "Create.", line: "Little hands, big ideas", img: "assets/gala/kids.jpg", tag: "For the little ones", title: "Kids' creative corner", text: "Ludo, ball games and a hands-on creative corner, with parents close by all evening." },
        { id: "wish", word: "Wish.", line: "Write your 2027", img: "assets/gala/wish.jpg", tag: "Manifestation corner", title: "Wish for 2027", text: "Pick a luck card, drop your wish in the 2027 wish jar and join the affirmation ritual for the year ahead." },
        { id: "photo", img: "assets/gala/carpet.jpg", word: "Smile.", line: "Selfies & family portraits", tag: "Selfie & photo corner", title: "Selfie & family photo corner", text: "A glittering photo corner made for selfies and family portraits. Capture your happiest moments of the night and take the first memories of 2027 home with you." }
      ],
      flow: [
        ["7:00 PM onwards", "Doors open", "Come early: a welcome mocktail as you arrive"],
        ["From 7 PM", "Feast & DJ", "The feast opens, the non-stop DJ starts, the bonfire is lit"],
        ["All evening", "Tambola & games", "Tambola for cash prizes, free games with assured prizes and the kids' corner"],
        ["Before midnight", "Wishes & photos", "The manifestation ritual and family photos"],
        ["12:00 AM", "Countdown & fireworks", "Fireworks light up the sky right after the countdown"]
      ],
      // Regular prices (pricing sheet "NYE pricing .pdf", 12 Dec 2026). Change them here AND in apps-script/Code.gs together.
      // slots: who each pass admits (a = adult 18+, t = teen 10–17, c = child 5–9).
      // separate: what the same people cost on single passes (shown as the package saving).
      passes: [
        { id: "famkids", label: "Family of 4 – Kids", admits: "2 adults + 2 children (5–9)", price: 3300, separate: 3800, slots: "aacc", family: true },
        { id: "fammixed", label: "Family of 4 – Mixed", admits: "2 adults + 1 child (5–9) + 1 teen (10–17)", price: 3500, separate: 4200, slots: "aact", family: true },
        { id: "famteens", label: "Family of 4 – Teens", admits: "2 adults + 2 teens (10–17)", price: 3900, separate: 4600, slots: "aatt", family: true },
        { id: "couple", label: "Couple package", admits: "2 adults (18+)", price: 2200, separate: 2400, slots: "aa" },
        { id: "adult", label: "Adult pass", admits: "1 guest aged 18+", price: 1200, slots: "a" },
        { id: "teen", label: "Teen pass", admits: "1 guest aged 10–17", price: 1100, slots: "t" },
        { id: "child", label: "Child pass", admits: "1 child aged 5–9", price: 700, slots: "c" }
      ],
      offers: [
        { until: "2026-12-25T23:59:59+05:30", pct: 20, label: "Early bird 20% off", note: "until 25 Dec" }
      ],
      // Group offers, by date (the first one not yet ended applies; keep in step with apps-script/Code.gs).
      groups: [
        { until: "2026-12-25T23:59:59+05:30", family: 4, pct: 8, title: "Group offer", // on top of Early Bird
          know: "Booking 4 or more family packages? You get an extra 8% off the whole order.",
          card: "Book 4 or more family packages and get an extra 8% off the whole order.",
          tip: "4+ family packages in one booking get an extra 8% off." },
        { until: "2026-12-31T10:00:00+05:30", guests: 10, pct: 10, title: "Come with 10+, get 10% off", // any passes; under-5s not counted; on regular prices
          know: "Coming as a group? 10 or more guests (aged 5+) in one booking get 10% off the whole order.",
          card: "10 or more guests (aged 5+) in one booking get 10% off the whole order.",
          tip: "10 or more guests (aged 5+) in one booking get 10% off." }
      ],
      opens: "2026-12-14T00:00:00+05:30",  // booking opens 14 Dec, 12:00 AM: until then every Book button is inactive
      closes: "2026-12-31T10:00:00+05:30", // bookings close 31 Dec, 10:00 AM
      included: [
        "Welcome mocktail on arrival", "Unlimited feast all evening", "Non-stop DJ, dance floor & bonfire", "Tambola with cash prizes (ticket included for ages 10+)",
        "Free games with assured prizes for adults, teens and kids", "Manifestation corner: luck cards, 2027 wish jar & affirmation ritual",
        "Kids' games (ludo, ball games) & a hands-on creative corner", "Selfie & family photo corner", "Fireworks right after the midnight countdown"
      ],
      menu: [
        ["Welcome drink", "Signature Mocktail"], ["Soup", "Hot Soup"], ["Starters", "Noodles · French Fries · Manchurian"],
        ["Main course", "Dal Makhani · Paneer Sabzi · Mix Veg · Rice"], ["Breads", "Assorted Bread Basket"], ["Dessert", "Ice Cream"]
      ],
      goodToKnow: [
        "Kids under 5 come free. Add them to your booking so we can plan seats and food.",
        "Parents stay with their children throughout the evening.",
        "Carry Aadhaar or any valid Government of India ID: for the lead guest, and for every child to confirm their age.",
        "{group}",
        "Have a referral or partner code? It takes {code}. If your booking qualifies for the group offer, the {pct}% applies instead.",
        "Bookings close on 31 December 2026 at 10:00 AM."
      ],
      // Shown in the booking form (guest must tick to agree) and on terms.html. Counter charges are fixed and paid at the venue.
      entryRules: [
        "The lead guest named on the booking must be 18 or older and show their Aadhaar card at the entry.",
        "Every guest's full name and age must be filled in the booking form.",
        "For children, a parent or guardian must show the child's Aadhaar card or any valid Government of India ID at the entry to confirm the age.",
        "If a guest's age doesn't match the pass booked, the regular price of the correct pass is paid at the counter: ₹700 for a child aged 5–9, ₹1,100 for a teen aged 10–17, and ₹1,200 for a guest aged 18 or above, who is counted as an adult.",
        "Tambola tickets are included for guests aged 10 and above. Children under 10 who want to play pay ₹100 per ticket, in cash, when tickets are sold at the event.",
        "All other games are free, with assured prizes for adults, teens and kids."
      ]
    }
  ],

  // Highlights section: a looping film of past events plus two scrolling photo ribbons.
  // Public photos show crafts, hands and games, not children's faces.
  HIGHLIGHTS: {
    video: "assets/video/monachi-highlights.mp4", poster: "assets/video/monachi-highlights.jpg",
    photos: [
      { src: "assets/highlights/flower-lavender.jpg", event: "Flower workshop" },
      { src: "assets/highlights/halloween-spider-web.jpg", event: "Halloween party" },
      { src: "assets/highlights/cookies-choc.jpg", event: "Kids baker class" },
      { src: "assets/highlights/tiedye-sunburst.jpg", event: "Tie & dye" },
      { src: "assets/highlights/flower-blue.jpg", event: "Flower workshop" },
      { src: "assets/highlights/halloween-trick-or-treat.jpg", event: "Halloween party" },
      { src: "assets/highlights/clay-heroes.jpg", event: "Clay workshop" },
      { src: "assets/highlights/cookies-dough.jpg", event: "Kids baker class" },
      { src: "assets/highlights/halloween-monster.jpg", event: "Halloween party" },
      { src: "assets/highlights/flower-white.jpg", event: "Flower workshop" },
      { src: "assets/highlights/tiedye-bundles.jpg", event: "Tie & dye" },
      { src: "assets/highlights/flower-purple.jpg", event: "Flower workshop" },
      { src: "assets/highlights/halloween-snacks.jpg", event: "Halloween party" },
      { src: "assets/highlights/clay-spiderman.jpg", event: "Clay workshop" },
      { src: "assets/highlights/tiedye-mandala.jpg", event: "Tie & dye" },
      { src: "assets/highlights/cookies-baked.jpg", event: "Kids baker class" }
    ]
  },

  // Previous workshops shown in the gallery. Add photos to assets/workshops/ and list them here.
  PAST: [
    { title: "Halloween Party", detail: "31 October 2026 · games, crafts, tattoos and a Best Costume Award for our little monsters", photos: ["assets/halloween-poster.jpg"] },
    { title: "DIY Flower Workshop", detail: "Flowers made from pipe cleaners", photos: ["assets/workshops/flowers-1.jpg", "assets/workshops/flowers-2.jpg"] },
    { title: "Kids Baker Class", detail: "12 June 2026 · little chefs baked chocolate cookies", photos: ["assets/flyers/kids-baker-class-jun-2026.jpg", "assets/workshops/cookies-1.jpg", "assets/workshops/cookies-2.jpg"] },
    { title: "Clay Workshop", detail: "Kids sculpted their own superhero figures from clay", photos: ["assets/workshops/clay-1.jpg", "assets/workshops/clay-2.jpg"], art: "clay" },
    { title: "Tie & Dye Workshop", detail: "Tied, dyed and unwrapped their own colourful cloths", photos: ["assets/workshops/tiedye-1.jpg", "assets/workshops/tiedye-3.jpg", "assets/workshops/tiedye-2.jpg"], art: "tiedye" }
  ],

  // Private party enquiries.
  ENQUIRIES: [
    { id: "birthday", title: "Birthday Party DIY", text: "A craft-themed birthday at your venue or ours. We bring the materials, the host and the fun." },
    { id: "kitty", title: "Kitty Party DIY", text: "Pearl canvas, custom tumblers, coin trees and more. A creative afternoon for your group." }
  ]
};
