// Store extras: newsletter, gift cards, a gear quiz, repeat delivery of trail supplies,
// a wishlist and a ship-to country. Loaded before store.js, which calls DemoExtras(api).
window.DemoExtras = function (api) {
  const SUPPLIES = [
    { id: "supply-fuel", name: "Fuel Canister 230 g", price: 7 },
    { id: "supply-bars", name: "Trail Bars, box of 12", price: 18 },
    { id: "supply-filter", name: "Water Filter Cartridge", price: 24 },
  ];
  const FREQUENCIES = ["monthly", "every-2-months", "every-3-months"];
  const GIFT_AMOUNTS = [25, 50, 100];
  const REGIONS = { us: "United States", ca: "Canada" };
  const QUIZ = [
    { question: "What are you shopping for?", options: ["tents", "sleeping-bags", "backpacks"] },
    { question: "What matters most?", options: ["low weight", "low price", "top rating"] },
  ];
  const state = { wishlist: [], repeats: [], subscribers: [], region: "us", gift: null, answers: [] };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const changed = () => api.emit("change");
  const product = (id) => { const p = api.get(id); if (!p) throw new Error("No product with id " + id); return p; };
  const oneOf = (value, allowed, label) => {
    if (!value) throw new Error(`Which ${label}? Ask the person: ${allowed.join(", ")}`); // REQ-23
    if (!allowed.includes(value)) throw new Error(`${label} must be one of: ${allowed.join(", ")}`);
  };

  const picks = () => {
    const sort = { "low weight": "weight", "low price": "price", "top rating": "rating" }[state.answers[1]];
    return api.search({ category: state.answers[0], sort, in_stock_at: api.location }).slice(0, 3); // only what can be picked up
  };

  const extras = {
    supplies: () => SUPPLIES.map((s) => ({ ...s, frequencies: FREQUENCIES })),
    wishlist: () => ({ items: state.wishlist.map((id) => ({ id, name: product(id).name })) }),
    manageWishlist(id, action) {
      product(id); oneOf(action, ["add", "remove"], "action");
      state.wishlist = state.wishlist.filter((x) => x !== id);
      if (action === "add") state.wishlist.push(id);
      changed(); return extras.wishlist();
    },
    // Answers are given in order. Returns the next question, or recommendations.
    quiz(answers = []) {
      answers.forEach((a, i) => { if (!QUIZ[i]) throw new Error("The quiz has only " + QUIZ.length + " questions"); oneOf(a, QUIZ[i].options, "answer"); });
      state.answers = [...answers]; changed();
      return answers.length < QUIZ.length ? { done: false, ...QUIZ[answers.length] } : { done: true, recommendations: picks() };
    },
    subscribeAndSave(id, frequency) {
      const s = SUPPLIES.find((x) => x.id === id); if (!s) throw new Error("No supply with id " + id);
      oneOf(frequency, FREQUENCIES, "frequency");
      state.repeats = state.repeats.filter((r) => r.id !== id).concat({ id, name: s.name, frequency, price: s.price });
      changed(); return { repeats: state.repeats };
    },
    chooseGiftCard(amount, recipient_email) {
      if (!GIFT_AMOUNTS.includes(amount)) throw new Error("Gift cards come in: " + GIFT_AMOUNTS.map((a) => "$" + a).join(", "));
      state.gift = { amount, recipient_email }; changed(); return state.gift;
    },
    subscribe(email) {
      if (!/^[^\s@]+@[^\s@]+$/.test(String(email || ""))) throw new Error("Enter an email address");
      state.subscribers.push(email); changed(); return { status: "sent" };
    },
    setRegion(region) { oneOf(region, Object.keys(REGIONS), "region"); state.region = region; changed(); return { region, country: REGIONS[region], currency: "USD" }; },
    openGiftCardField() {
      location.hash = "#/redeem";
      setTimeout(() => { const el = document.querySelector("#giftCode"); if (el) el.focus(); }, 0);
    },
  };

  // ---------- UI ----------
  const money = (n) => "$" + n;
  const links = () => `<a class="cart-link" href="#/quiz">Gear quiz</a><a class="cart-link" href="#/supplies">Supplies</a><a class="cart-link" href="#/gift-cards">Gift cards</a><a class="cart-link" href="#/wishlist">Wishlist (${state.wishlist.length})</a>
    <label class="loc">Ship to <select id="region">${Object.entries(REGIONS).map(([k, v]) => `<option value="${k}" ${k === state.region ? "selected" : ""}>${v}</option>`).join("")}</select></label>`;
  const productActions = (p) => `<button class="btn secondary" id="wish">${state.wishlist.includes(p.id) ? "Remove from wishlist" : "Save to wishlist"}</button>`;
  const footer = () => `<footer class="extras">${state.region === "ca" ? "<p>Shipping to Canada. Demo prices stay in US dollars.</p>" : ""}
    <form id="news"><label for="nEmail">Trail notes newsletter</label> <input id="nEmail" type="email" placeholder="you@example.com"> <button class="btn secondary">Subscribe</button> <span id="nOut" role="status"></span></form>
    <p><a href="#/redeem">Redeem a gift card</a></p></footer>`;

  function view(hash) {
    if (hash === "#/wishlist") return `<div class="panel"><h2>Wishlist</h2>${extras.wishlist().items.map((i) => `<p><a href="#/p/${i.id}">${esc(i.name)}</a></p>`).join("") || "<p>Nothing saved yet.</p>"}</div>`;
    if (hash === "#/supplies") return `<div class="panel"><h2>Trail supplies</h2><p class="meta">Have these sent again and again. No payment is taken in this demo.</p>${SUPPLIES.map((s) => `<div class="cart-row"><span>${esc(s.name)} · ${money(s.price)}</span><span><select data-freq="${s.id}" aria-label="How often">${FREQUENCIES.map((f) => `<option>${f}</option>`).join("")}</select> <button class="btn" data-repeat="${s.id}">Subscribe and save</button></span></div>`).join("")}
      <h3>Your repeat deliveries (not yet paid)</h3>${state.repeats.map((r) => `<p>${esc(r.name)} · ${esc(r.frequency)}</p>`).join("") || "<p>None.</p>"}</div>`;
    if (hash === "#/gift-cards") return `<div class="panel"><h2>Gift cards</h2><p>${GIFT_AMOUNTS.map((a) => `<button class="btn ${state.gift && state.gift.amount === a ? "" : "secondary"}" data-gift="${a}">${money(a)}</button>`).join(" ")}</p>
      ${state.gift ? `<div class="notice">${money(state.gift.amount)} gift card${state.gift.recipient_email ? " for " + esc(state.gift.recipient_email) : ""} chosen. Demo: no payment is taken.</div>` : ""}</div>`;
    if (hash === "#/redeem") return `<div class="panel"><h2>Redeem a gift card</h2><div class="form-row"><label for="giftCode">Gift card code</label><input id="giftCode" autocomplete="off"></div><button class="btn" id="redeem">Apply</button> <span id="rOut" role="status"></span></div>`;
    if (hash === "#/quiz") {
      const q = QUIZ[state.answers.length];
      if (q) return `<div class="panel"><h2>Gear quiz</h2><p>${q.question}</p>${q.options.map((o) => `<button class="btn secondary" data-answer="${o}">${o}</button>`).join(" ")}</div>`;
      return `<div class="panel"><h2>Our picks for you</h2>${picks().map((p) => `<p><a href="#/p/${p.id}">${esc(p.name)}</a></p>`).join("")}<button class="btn secondary" id="restart">Start again</button></div>`;
    }
    return null;
  }

  function wire() {
    const on = (sel, evt, fn) => { const el = document.querySelector(sel); if (el) el[evt] = fn; };
    const all = (sel, fn) => document.querySelectorAll(sel).forEach((b) => (b.onclick = () => fn(b)));
    on("#region", "onchange", (e) => extras.setRegion(e.target.value));
    on("#news", "onsubmit", (e) => { e.preventDefault(); const out = document.querySelector("#nOut"); try { extras.subscribe(document.querySelector("#nEmail").value); document.querySelector("#nOut").textContent = "Subscribed (demo)."; } catch (err) { out.textContent = err.message; } });
    on("#wish", "onclick", () => { const id = location.hash.slice(4); extras.manageWishlist(id, state.wishlist.includes(id) ? "remove" : "add"); });
    on("#redeem", "onclick", () => { document.querySelector("#rOut").textContent = "Demo store: no gift card codes are real."; });
    on("#restart", "onclick", () => extras.quiz([]));
    all("[data-answer]", (b) => extras.quiz([...state.answers, b.dataset.answer]));
    all("[data-repeat]", (b) => extras.subscribeAndSave(b.dataset.repeat, document.querySelector(`[data-freq="${b.dataset.repeat}"]`).value));
    all("[data-gift]", (b) => extras.chooseGiftCard(Number(b.dataset.gift)));
  }
  return { extras, links, footer, productActions, view, wire };
};
