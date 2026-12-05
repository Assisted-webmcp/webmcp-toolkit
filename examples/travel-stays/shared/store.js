// Harbor & Pine Stays: a tiny static travel site used to demo WebMCP.
// Same file powers both versions. The "with" version adds webmcp-tools.js on top.
// Availability is generated from a seed (property + date), so the demo is stable and never real.
(function () {
  const ICONS = { cabin: "🛖", cottage: "🏡", hotel: "🏨", bnb: "🛏️" };
  const listeners = {};
  const state = { data: null, trip: [], contact: {}, bookings: [], filters: {}, dates: {} };
  const MAX_NIGHTS = 14, MAX_HOLDS = 3, MAX_DAYS_AHEAD = 365;

  const emit = (evt, detail) => (listeners[evt] || []).forEach((fn) => fn(detail));
  const money = (n) => "$" + Number(n).toFixed(0);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- Dates (all as YYYY-MM-DD, local time) ----------
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
  const today = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d; };
  const addDays = (s, n) => { const d = typeof s === "string" ? parse(s) : new Date(s); d.setDate(d.getDate() + n); return iso(d); };
  const nightsBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
  const fmt = (s) => parse(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s;
  const nextWeekday = (dow, from = today()) => { const d = new Date(from); d.setDate(d.getDate() + ((dow - d.getDay() + 7) % 7)); return iso(d); };

  // ---------- Generated availability and live prices ----------
  const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const isWeekendNight = (date) => [5, 6].includes(parse(date).getDay());
  const nightAvailable = (id, date) => hash(id + "|" + date) % 100 < (isWeekendNight(date) ? 62 : 80);
  const nightPrice = (s, date) => Math.round(s.nightly_price * (isWeekendNight(date) ? 1 + s.weekend_premium : 1));
  const destOf = (id) => state.data.destinations.find((d) => d.id === id);
  const destName = (id) => (destOf(id) || {}).name || id;
  const typeName = (id) => (state.data.types.find((t) => t.id === id) || {}).name || id;
  const policyText = (s) => (s.free_cancel_days ? `Free cancellation until ${s.free_cancel_days} days before check-in. After that, the first night is not refunded.` : "Non-refundable.");

  // ---------- Site API (what tools and the UI both use) ----------
  const api = {
    ready: fetch(new URL("../data/stays.json", document.currentScript.src)).then((r) => r.json()).then((d) => { state.data = d; seedBooking(); return d; }),
    get data() { return state.data; },
    on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
    fmt, today: () => iso(today()),

    // Turn plain English in `query` into filters, e.g. "pet-friendly cabin on the coast, 2 guests, under $200 a night, next weekend".
    // Explicit filters always win over what's read from the text. Words left over are keywords.
    interpret(input = {}) {
      const f = typeof input === "string" ? { query: input } : { ...input };
      if (!f.query) return f;
      let q = " " + String(f.query).toLowerCase().replace(/[–—]/g, "-").replace(/[’']s\b/g, "").replace(/[^\w$.\-&/ ]+/g, " ") + " ";
      const take = (re, fn) => { const m = q.match(re); if (m) { fn(m); q = q.replace(re, " "); } };
      const set = (k, v) => { if (f[k] == null) f[k] = v; };
      const MON = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
      const monthIdx = (m) => MON.split("|").indexOf(m.slice(0, 3));
      const future = (mi, day) => { const t = today(); let d = new Date(t.getFullYear(), mi, day, 12); if (d < t) d = new Date(t.getFullYear() + 1, mi, day, 12); return iso(d); };
      let nights = null;
      take(/\b(\d+)[\s-]*nights?\b/, (m) => { nights = Number(m[1]); });
      take(/\b(this|next)\s+weekend\b/, (m) => { const fri = nextWeekday(5); set("check_in", m[1] === "next" ? addDays(fri, 7) : fri); nights = nights || 2; });
      const ORD = "(?:st|nd|rd|th)?";
      take(new RegExp(`\\b(${MON})[a-z]*\\.?\\s+(\\d{1,2})${ORD}\\s*(?:to|-|through|until|thru)\\s*(?:(${MON})[a-z]*\\.?\\s+)?(\\d{1,2})${ORD}\\b`), (m) => {
        const a = future(monthIdx(m[1]), Number(m[2]));
        const b = m[3] ? future(monthIdx(m[3]), Number(m[4])) : (() => { const d = parse(a); d.setDate(Number(m[4])); if (d <= parse(a)) d.setMonth(d.getMonth() + 1); return iso(d); })();
        set("check_in", a); set("check_out", b);
      });
      take(new RegExp(`\\b(?:on|from|starting|arriving)?\\s*(${MON})[a-z]*\\.?\\s+(\\d{1,2})${ORD}\\b`), (m) => { set("check_in", future(monthIdx(m[1]), Number(m[2]))); nights = nights || 2; });
      if (f.check_in && !f.check_out && nights) f.check_out = addDays(f.check_in, nights);
      take(/\bfamily of (\d+)\b/, (m) => set("guests", Number(m[1])));
      take(/\b(\d+)\s*(?:guests?|people|persons?|adults?|of us|ppl|travell?ers?)\b/, (m) => set("guests", Number(m[1])));
      take(/\bfor\s+(\d+)\b/, (m) => set("guests", Number(m[1])));
      take(/\b(couple|two of us|romantic)\b/, () => set("guests", 2));
      take(/\b(solo|just me)\b/, () => set("guests", 1));
      take(/\b(?:under|below|less than|max|up to|<)\s*\$?\s*(\d+)(?:\s*(?:usd|dollars?))?(?:\s*(?:a|per|\/)\s*night)?/, (m) => set("max_price", Number(m[1])));
      take(/\bpet[\s-]*friendly\b|\bdog[\s-]*friendly\b|\bwith (?:a |my )?(?:dog|pets?)\b|\bpets? allowed\b/, () => set("pet_friendly", true));
      take(/\bfree cancell?ation\b|\brefundable\b|\bflexible\b/, () => set("free_cancellation", true));
      const AMS = [["hot tub", /\bhot ?tubs?\b/], ["fireplace", /\bfire ?places?\b|\bwood ?stove\b/], ["kitchen", /\bkitchens?\b/], ["wifi", /\bwi-?fi\b/], ["parking", /\bparking\b/], ["ev charger", /\bev charg(?:er|ing)\b/], ["waterfront", /\bwater ?front\b|\bon the water\b|\blake ?front\b/], ["breakfast", /\bbreakfast\b/]];
      for (const [id, re] of AMS) if (re.test(q)) { f.amenities = [...new Set([...(f.amenities || []), id])]; q = q.replace(re, " "); }
      const DESTS = [["coast", /\b(oregon coast|the coast|coast|coastal|cannon beach|seaside|beach)\b/], ["tahoe", /\b(lake tahoe|tahoe|truckee|stateline)\b/], ["hudson", /\b(hudson valley|hudson|catskills?|kingston)\b/]];
      for (const [id, re] of DESTS) if (!f.destination && re.test(q)) { f.destination = id; q = q.replace(re, " "); }
      const TYPES = [["cabin", /\b(cabins?|lodges?|retreats?)\b/], ["cottage", /\b(cottages?|farmhouses?|lofts?|boathouses?)\b/], ["hotel", /\b(hotels?|inns?|motels?)\b/], ["bnb", /\b(b&b|bnb|bed and breakfast)s?\b/]];
      for (const [id, re] of TYPES) if (!f.type && re.test(q)) { f.type = id; q = q.replace(re, " "); }
      take(/\b(cheapest|cheaper|budget)\b/, () => set("sort", "price"));
      take(/\b(best|top|highest)[\s-]*(?:rated)?\b/, () => set("sort", "rating"));
      const STOP = new Set("a an the and or for me my i we can could you please find search show get look looking want need browse list any some all of to with that this stay stays place places somewhere night nights per in at near from on available weekend trip getaway vacation holiday book booking".split(" "));
      const words = q.split(/\s+/).filter((w) => w && !STOP.has(w) && !/^\$?\d+$/.test(w));
      f.query = words.length ? words.join(" ") : undefined;
      return f;
    },

    search(input = {}) {
      const f = api.interpret(input);
      let list = state.data.stays.slice();
      if (f.query) {
        const words = f.query.split(/\s+/).map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));
        list = list.filter((s) => { const t = (s.name + " " + s.description + " " + s.type + " " + destName(s.destination)).toLowerCase(); return words.every((w) => t.includes(w)); });
      }
      if (f.destination) list = list.filter((s) => s.destination === f.destination);
      if (f.type) list = list.filter((s) => s.type === f.type);
      if (f.max_price != null) list = list.filter((s) => s.nightly_price <= f.max_price);
      if (f.guests != null) list = list.filter((s) => s.max_guests >= f.guests);
      if (f.pet_friendly) list = list.filter((s) => s.pet_friendly);
      if (f.free_cancellation) list = list.filter((s) => s.free_cancel_days > 0);
      if (f.amenities && f.amenities.length) list = list.filter((s) => f.amenities.every((a) => s.amenities.includes(a)));
      if (f.check_in && f.check_out && validDate(f.check_in) && validDate(f.check_out) && f.check_out > f.check_in) {
        const n = nightsBetween(f.check_in, f.check_out);
        list = list.filter((s) => n >= s.min_nights && nightList(f.check_in, f.check_out).every((d) => nightAvailable(s.id, d)));
      }
      const sorts = { price: (a, b) => a.nightly_price - b.nightly_price, rating: (a, b) => b.rating - a.rating };
      if (f.sort && sorts[f.sort]) list.sort(sorts[f.sort]);
      return list;
    },
    get(id) { return state.data.stays.find((s) => s.id === id) || null; },
    destName, typeName, policyText,

    // Price and availability for given dates. Always live (computed on every call).
    // Throws short errors for bad input; "not available" is a normal answer, not an error.
    quote(id, check_in, check_out, guests = 1) {
      const s = api.get(id); if (!s) throw new Error("No stay with id " + id);
      if (!validDate(check_in) || !validDate(check_out)) throw new Error("Dates must look like 2026-12-12 (YYYY-MM-DD)");
      if (check_in < iso(today())) throw new Error("Check-in can't be in the past");
      if (check_in > addDays(iso(today()), MAX_DAYS_AHEAD)) throw new Error(`Check-in must be within ${MAX_DAYS_AHEAD} days`);
      const nights = nightsBetween(check_in, check_out);
      if (nights < 1) throw new Error("Check-out must be after check-in");
      if (nights > MAX_NIGHTS) throw new Error(`Stays are limited to ${MAX_NIGHTS} nights`);
      if (nights < s.min_nights) throw new Error(`${s.name} needs at least ${s.min_nights} nights`);
      if (!Number.isInteger(guests) || guests < 1) throw new Error("Guests must be a whole number, 1 or more");
      if (guests > s.max_guests) throw new Error(`${s.name} sleeps up to ${s.max_guests} guests`);
      const dates = nightList(check_in, check_out);
      const unavailable = dates.filter((d) => !nightAvailable(id, d));
      const lodging = dates.reduce((a, d) => a + nightPrice(s, d), 0);
      const taxes = Math.round((lodging + s.cleaning_fee) * destOf(s.destination).tax_rate);
      const free_until = s.free_cancel_days ? addDays(check_in, -s.free_cancel_days) : null;
      return {
        id, name: s.name, check_in, check_out, nights, guests, available: unavailable.length === 0,
        unavailable_nights: unavailable, lodging_usd: lodging, cleaning_fee_usd: s.cleaning_fee, taxes_usd: taxes,
        total_usd: lodging + s.cleaning_fee + taxes, first_night_usd: nightPrice(s, dates[0]),
        cancellation: policyText(s), free_cancellation_until: free_until && free_until >= iso(today()) ? free_until : null,
      };
    },

    // Trip (holds). A hold is reversible: it only shows on the page and the person can remove it.
    holdRoom(id, check_in, check_out, guests = 1) {
      const q = api.quote(id, check_in, check_out, guests);
      if (!q.available) throw new Error("Not available for: " + q.unavailable_nights.map(fmt).join(", "));
      state.trip = state.trip.filter((t) => t.id !== id);
      if (state.trip.length >= MAX_HOLDS) throw new Error(`A trip can hold up to ${MAX_HOLDS} stays. Remove one first.`);
      state.trip.push({ id, check_in, check_out, guests });
      emit("change"); emit("trip", { id });
      return api.trip();
    },
    removeHold(i) { state.trip.splice(i, 1); emit("change"); },
    trip() {
      const items = state.trip.map((t) => ({ ...api.quote(t.id, t.check_in, t.check_out, t.guests) }));
      return { items, count: items.length, total_usd: items.reduce((a, q) => a + q.total_usd, 0), all_available: items.every((q) => q.available) };
    },

    // Bookings. These are the person's own data: found only with the code plus last name.
    placeBooking(name, email) {
      const t = api.trip(); if (!t.count) throw new Error("Trip is empty");
      if (!t.all_available) throw new Error("A held stay is no longer available. Remove it and search again.");
      const last = String(name || "").trim().split(/\s+/).pop() || "Guest";
      const made = t.items.map((q) => {
        const b = { code: "HP-" + Math.floor(10000 + Math.random() * 90000), last_name: last, email: email || "", status: "Confirmed", ...pick(q) };
        state.bookings.push(b); return b;
      });
      state.trip = []; emit("change"); emit("booking", made);
      return made;
    },
    bookingStatus(code, last_name) {
      const b = findBooking(code, last_name);
      return publicView(b);
    },
    refundFor(code, last_name) {
      const b = findBooking(code, last_name);
      return { code: b.code, name: b.name, check_in: b.check_in, check_out: b.check_out, ...refund(b) };
    },
    cancelBooking(code, last_name) {
      const b = findBooking(code, last_name);
      if (b.status === "Cancelled") throw new Error("That booking is already cancelled");
      const r = refund(b);
      b.status = "Cancelled"; b.refund_usd = r.refund_usd;
      emit("change"); emit("cancel", b);
      return { code: b.code, status: "cancelled", refund_usd: r.refund_usd, refund_note: r.note };
    },
    // Contact details the person gave only fill in the checkout form. They still place the booking.
    prefill(contact) { state.contact = { ...contact }; },
    go(hash) { location.hash = hash; },
  };
  window.DemoStore = api;

  function nightList(a, b) { const out = []; for (let d = a; d < b; d = addDays(d, 1)) out.push(d); return out; }
  const pick = (q) => ({ stay_id: q.id, name: q.name, check_in: q.check_in, check_out: q.check_out, nights: q.nights, guests: q.guests, total_usd: q.total_usd, first_night_usd: q.first_night_usd, free_cancellation_until: q.free_cancellation_until, cancellable: !/Non-refundable/.test(q.cancellation) });
  function findBooking(code, last) {
    const b = state.bookings.find((x) => x.code === String(code || "").trim().toUpperCase() && x.last_name.toLowerCase() === String(last || "").trim().toLowerCase());
    if (!b) throw new Error("No booking matches that code and last name");
    return b;
  }
  // REQ-8: return the minimum. No email, no other guests.
  const publicView = (b) => ({ code: b.code, status: b.status, stay: b.name, check_in: b.check_in, check_out: b.check_out, nights: b.nights, guests: b.guests, total_usd: b.total_usd, free_cancellation_until: b.free_cancellation_until });
  function refund(b) {
    if (b.status === "Cancelled") return { refund_usd: b.refund_usd || 0, note: "Already cancelled" };
    if (!b.cancellable) return { refund_usd: 0, note: "Non-refundable rate: nothing is refunded." };
    if (b.free_cancellation_until && iso(today()) <= b.free_cancellation_until) return { refund_usd: b.total_usd, note: "Free cancellation: full refund." };
    return { refund_usd: Math.max(0, b.total_usd - b.first_night_usd), note: "Free cancellation period has passed: the first night is not refunded." };
  }
  function seedBooking() {
    const check_in = addDays(iso(today()), 21), q = api.quote("coast-driftwood-cabin", check_in, addDays(check_in, 2), 3);
    state.bookings.push({ code: "HP-48213", last_name: "Rivera", email: "", status: "Confirmed", ...pick(q) });
  }

  // ---------- UI ----------
  const $ = (sel, el = document) => el.querySelector(sel);
  const dateLine = (a, b) => `${fmt(a)} to ${fmt(b)}`;

  function header() {
    const t = state.trip.length;
    return `
      <div class="demo-banner"><strong>Demo travel site.</strong> ${esc(state.data.store.note)} ${esc(window.DEMO_VARIANT_NOTE || "")}</div>
      <header class="site"><div class="site-inner">
        <a class="logo" href="#/">Harbor <span>&amp; Pine Stays</span></a>
        <form class="site-search" id="searchForm"><input id="q" type="search" placeholder="Search cabins, coast, tahoe, hot tub…" value="${esc(state.filters.query || "")}" aria-label="Search stays"></form>
        <a class="cart-link" href="#/manage">My bookings</a>
        <a class="cart-link" href="#/trip" id="tripLink">Trip<span class="cart-count">${t}</span></a>
      </div></header>`;
  }

  function card(s) {
    const d = state.dates, withDates = d.check_in && d.check_out && !d.error;
    let priceLine = `<span class="price">${money(s.nightly_price)}</span> <span class="meta">a night</span>`;
    if (withDates) { try { const q = api.quote(s.id, d.check_in, d.check_out, d.guests || 1); priceLine = `<span class="price">${money(q.total_usd)}</span> <span class="meta">total, ${q.nights} night${q.nights > 1 ? "s" : ""}</span>`; } catch (e) { /* price per night is fine */ } }
    return `<a class="card" href="#/s/${s.id}">
      <div class="thumb" aria-hidden="true">${ICONS[s.type] || "🏠"}</div>
      <div class="brand">${esc(destName(s.destination))} · ${esc(typeName(s.type))}</div>
      <div class="name">${esc(s.name)}</div>
      <div>${priceLine}</div>
      <div class="meta">Sleeps ${s.max_guests} · ★ ${s.rating} (${s.reviews})</div>
      <div class="meta ${s.free_cancel_days ? "in" : "out"}">${s.free_cancel_days ? "Free cancellation" : "Non-refundable"}${s.pet_friendly ? " · Pets OK" : ""}</div>
    </a>`;
  }

  function catalog() {
    const f = state.filters, d = state.data, dt = state.dates;
    const list = api.search({ ...f, check_in: dt.check_in, check_out: dt.check_out, guests: dt.guests });
    return `<div class="datebar panel">
        <label>Check-in<input type="date" id="dIn" min="${api.today()}" value="${dt.check_in || ""}"></label>
        <label>Check-out<input type="date" id="dOut" min="${api.today()}" value="${dt.check_out || ""}"></label>
        <label>Guests<input type="number" id="dGuests" min="1" max="8" value="${dt.guests || ""}" placeholder="Any"></label>
        <button class="btn" id="dApply">Update</button>
        ${dt.error ? `<span class="out">${esc(dt.error)}</span>` : ""}
      </div>
      <div class="layout">
      <aside class="filters"><h3>Filter</h3>
        <label for="fDest">Destination</label><select id="fDest"><option value="">All</option>${d.destinations.map((x) => `<option value="${x.id}" ${f.destination === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>
        <label for="fType">Type</label><select id="fType"><option value="">All</option>${d.types.map((x) => `<option value="${x.id}" ${f.type === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>
        <label for="fPrice">Max price a night ($)</label><input id="fPrice" type="number" min="0" value="${f.max_price ?? ""}">
        <label class="check"><input id="fPet" type="checkbox" ${f.pet_friendly ? "checked" : ""}> Pet-friendly</label>
        <label class="check"><input id="fFree" type="checkbox" ${f.free_cancellation ? "checked" : ""}> Free cancellation</label>
        <label for="fSort">Sort by</label><select id="fSort"><option value="">Featured</option><option value="price" ${f.sort === "price" ? "selected" : ""}>Price</option><option value="rating" ${f.sort === "rating" ? "selected" : ""}>Rating</option></select>
      </aside>
      <section><p class="result-count">${list.length} stays${dt.check_in && dt.check_out && !dt.error ? ` available ${esc(dateLine(dt.check_in, dt.check_out))}` : ""}</p><div class="grid">${list.map(card).join("") || "<p>No stays match.</p>"}</div></section>
    </div>`;
  }

  function stay(id) {
    const s = api.get(id); if (!s) return "<p>Stay not found.</p>";
    const dt = state.dates; let quoteHtml = `<p class="meta">Pick dates to see the price and availability.</p>`;
    if (dt.check_in && dt.check_out) {
      try {
        const q = api.quote(s.id, dt.check_in, dt.check_out, dt.guests || 1);
        quoteHtml = q.available
          ? `<table class="specs"><tr><td>${q.nights} night${q.nights > 1 ? "s" : ""}</td><td>${money(q.lodging_usd)}</td></tr><tr><td>Cleaning fee</td><td>${money(q.cleaning_fee_usd)}</td></tr><tr><td>Taxes</td><td>${money(q.taxes_usd)}</td></tr><tr><td><b>Total</b></td><td><b>${money(q.total_usd)}</b></td></tr></table><button class="btn" id="hold">Hold this stay</button>`
          : `<div class="notice">Not available for: ${esc(q.unavailable_nights.map(fmt).join(", "))}. Try other dates.</div>`;
      } catch (e) { quoteHtml = `<div class="notice">${esc(e.message)}</div>`; }
    }
    const rows = { Type: typeName(s.type), Destination: destName(s.destination), Sleeps: s.max_guests, Bedrooms: s.bedrooms, "Minimum stay": s.min_nights + " night" + (s.min_nights > 1 ? "s" : ""), Pets: s.pet_friendly ? "Welcome" : "Not allowed", Amenities: s.amenities.join(", "), Cancellation: policyText(s) };
    return `<p><a href="#/">← All stays</a></p><div class="pdp">
      <div class="thumb panel" aria-hidden="true">${ICONS[s.type] || "🏠"}</div>
      <div>
        <div class="meta">${esc(destName(s.destination))}</div><h1>${esc(s.name)}</h1>
        <div><span class="price">${money(s.nightly_price)}</span> <span class="meta">a night · Fri and Sat nights cost ${Math.round(s.weekend_premium * 100)}% more · ★ ${s.rating} (${s.reviews} reviews)</span></div>
        <p>${esc(s.description)}</p>
        <table class="specs">${Object.entries(rows).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
        <div class="datebar">
          <label>Check-in<input type="date" id="dIn" min="${api.today()}" value="${dt.check_in || ""}"></label>
          <label>Check-out<input type="date" id="dOut" min="${api.today()}" value="${dt.check_out || ""}"></label>
          <label>Guests<input type="number" id="dGuests" min="1" max="${s.max_guests}" value="${dt.guests || 1}"></label>
          <button class="btn secondary" id="dApply">Check</button>
        </div>
        ${quoteHtml}
      </div></div>`;
  }

  function tripView() {
    let t; try { t = api.trip(); } catch (e) { state.trip = []; t = api.trip(); }
    if (!t.count) return `<div class="panel"><h2>Your trip is empty</h2><a href="#/">Find a stay</a></div>`;
    return `<div class="panel"><h2>Trip</h2>${t.items.map((q, i) => `<div class="cart-row"><span>${esc(q.name)}<br><span class="meta">${esc(dateLine(q.check_in, q.check_out))} · ${q.guests} guest${q.guests > 1 ? "s" : ""} · ${esc(q.cancellation)}</span></span><span>${money(q.total_usd)} <button class="btn secondary" data-rm="${i}" aria-label="Remove">✕</button></span></div>`).join("")}
      ${t.all_available ? "" : `<div class="notice">A held stay is no longer available. Remove it.</div>`}
      <p><strong>Total ${money(t.total_usd)}</strong> (taxes and fees included)</p>
      <a class="btn" href="#/checkout" style="text-decoration:none;display:inline-block">Go to checkout</a></div>`;
  }

  function checkoutView() {
    const t = api.trip(); if (!t.count) return tripView();
    return `<div class="panel"><h2>Checkout</h2>
      <p>${t.count} stay(s) · ${money(t.total_usd)}</p>
      <div class="notice">Demo checkout: no payment is taken and nothing is booked.</div>
      <div class="form-row"><label for="cname">Full name</label><input id="cname" autocomplete="off" placeholder="Your name" value="${esc(state.contact.name || "")}"></div>
      <div class="form-row"><label for="cemail">Email</label><input id="cemail" type="email" autocomplete="off" placeholder="you@example.com" value="${esc(state.contact.email || "")}"></div>
      <button class="btn" id="place">Place demo booking</button></div>`;
  }

  function bookedView(codes) {
    const list = codes.split(",").map((c) => state.bookings.find((b) => b.code === c)).filter(Boolean);
    if (!list.length) return "<p>Booking not found.</p>";
    return `<div class="panel"><h2>Booked</h2>${list.map((b) => `<p><b>${esc(b.code)}</b> · ${esc(b.name)}<br><span class="meta">${esc(dateLine(b.check_in, b.check_out))} · ${b.guests} guest(s) · ${money(b.total_usd)}</span></p>`).join("")}<p class="meta">Keep your code and last name: you need both to look up or cancel a booking.</p><a href="#/manage">My bookings</a></div>`;
  }

  let manageResult = null;
  function manageView() {
    const r = manageResult;
    let out = "";
    if (r && r.error) out = `<div class="notice">${esc(r.error)}</div>`;
    else if (r) out = `<div class="panel"><p><b>${esc(r.code)}</b> · ${esc(r.status)}<br>${esc(r.stay)} · ${esc(dateLine(r.check_in, r.check_out))} · ${r.guests} guest(s) · ${money(r.total_usd)}</p>${r.status === "Confirmed" ? `<button class="btn secondary" id="cancel">Cancel booking</button>` : ""}</div>`;
    return `<div class="panel"><h2>My bookings</h2><p class="meta">Enter your booking code and last name. Try the demo booking <b>HP-48213</b> with last name <b>Rivera</b>.</p>
      <div class="form-row"><label for="mCode">Booking code</label><input id="mCode" placeholder="HP-12345"></div>
      <div class="form-row"><label for="mLast">Last name</label><input id="mLast" placeholder="Last name"></div>
      <button class="btn" id="mFind">Look up</button></div>${out}`;
  }

  function render() {
    if (!state.data) return;
    const h = location.hash || "#/";
    let body;
    if (h.startsWith("#/s/")) body = stay(h.slice(4));
    else if (h === "#/trip") body = tripView();
    else if (h === "#/checkout") body = checkoutView();
    else if (h.startsWith("#/booked/")) body = bookedView(h.slice(9));
    else if (h === "#/manage") body = manageView();
    else body = catalog();
    $("#app").innerHTML = header() + `<main>${body}</main>`;
    wire();
  }

  function readDates() {
    const a = $("#dIn").value, b = $("#dOut").value, g = $("#dGuests").value;
    state.dates = { check_in: a || undefined, check_out: b || undefined, guests: g ? Number(g) : undefined };
    if (a && b && b <= a) state.dates.error = "Check-out must be after check-in";
  }

  function wire() {
    $("#searchForm").onsubmit = (e) => { e.preventDefault(); state.filters.query = $("#q").value.trim() || undefined; if (state.filters.query) api.showResults(state.filters.query); else { location.hash = "#/"; render(); } };
    const num = (v) => (v === "" ? undefined : Number(v));
    const on = (id, fn) => { const el = $(id); if (el) el.onchange = fn; };
    on("#fDest", (e) => { state.filters.destination = e.target.value || undefined; render(); });
    on("#fType", (e) => { state.filters.type = e.target.value || undefined; render(); });
    on("#fPrice", (e) => { state.filters.max_price = num(e.target.value); render(); });
    on("#fPet", (e) => { state.filters.pet_friendly = e.target.checked || undefined; render(); });
    on("#fFree", (e) => { state.filters.free_cancellation = e.target.checked || undefined; render(); });
    on("#fSort", (e) => { state.filters.sort = e.target.value || undefined; render(); });
    const apply = $("#dApply"); if (apply) apply.onclick = () => { readDates(); render(); };
    const hold = $("#hold"); if (hold) hold.onclick = () => { try { api.holdRoom(location.hash.slice(4), state.dates.check_in, state.dates.check_out, state.dates.guests || 1); } catch (e) { alert(e.message); } };
    document.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => api.removeHold(Number(b.dataset.rm))));
    const place = $("#place"); if (place) place.onclick = () => { try { const made = api.placeBooking($("#cname").value || "Guest", $("#cemail").value); location.hash = "#/booked/" + made.map((b) => b.code).join(","); } catch (e) { alert(e.message); } };
    const find = $("#mFind"); if (find) find.onclick = () => { try { manageResult = api.bookingStatus($("#mCode").value, $("#mLast").value); manageResult._last = $("#mLast").value; } catch (e) { manageResult = { error: e.message }; } render(); };
    const cancel = $("#cancel"); if (cancel) cancel.onclick = () => {
      const r = api.refundFor(manageResult.code, manageResult._last);
      if (!confirm(`Cancel ${r.name}, ${dateLine(r.check_in, r.check_out)}? ${r.note} You get back ${money(r.refund_usd)}.`)) return;
      api.cancelBooking(manageResult.code, manageResult._last); manageResult = api.bookingStatus(manageResult.code, manageResult._last); render();
    };
  }

  // Let tools set what the traveler sees, so the page reflects what the agent did.
  api.showResults = (input) => {
    const f = api.interpret(input);
    const { check_in, check_out, guests, ...rest } = f;
    state.filters = rest; state.dates = { check_in, check_out, guests };
    location.hash = "#/"; render();
  };
  api.showStay = (id, dates) => { if (dates) state.dates = { ...state.dates, ...dates }; location.hash = "#/s/" + id; render(); };

  api.on("change", render);
  api.on("trip", () => { const el = $("#tripLink"); if (el) { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); } });
  window.addEventListener("hashchange", render);
  api.ready.then(render);
})();
