// Little Fjord Creamery: a small local-business site with no online ordering.
// Same file powers both versions. The "with" version adds webmcp-tools.js on top.
(function () {
  const state = { data: null, filter: {}, sent: [] };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => "$" + n.toFixed(2);
  const isEmail = (s) => /^[^\s@]+@[^\s@]+$/.test(String(s || ""));
  const required = (...values) => values.every((v) => String(v || "").trim());
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  const api = {
    ready: fetch(new URL("../data/shop.json", document.currentScript.src)).then((r) => r.json()).then((d) => (state.data = d)),
    get data() { return state.data; },
    locations: () => state.data.locations.map((l) => ({ ...l })),
    prices: () => state.data.prices.map((p) => ({ ...p })),
    flavours({ diet, location_id } = {}) {
      return state.data.flavours.filter((f) => (!diet || f.tags.includes(diet)) && (!location_id || f.at.includes(location_id))).map((f) => ({ ...f }));
    },
    message({ name, email, message }) {
      if (!required(name, message) || !isEmail(email)) throw new Error("Enter a name, an email address and a message");
      state.sent.push({ type: "message", name, email, message });
      return { status: "sent" };
    },
    catering({ name, email, message, event_date, guests }) {
      if (!required(name, message) || !isEmail(email)) throw new Error("Enter a name, an email address and a message");
      if (event_date && event_date < today()) throw new Error("The event date can't be in the past");
      state.sent.push({ type: "catering", name, email, message, event_date, guests });
      return { status: "sent" };
    },
  };
  window.DemoStore = api;

  // ---------- UI ----------
  const $ = (sel) => document.querySelector(sel);
  const header = () => `<div class="demo-banner"><strong>Demo shop.</strong> ${esc(state.data.shop.note)} ${esc(window.DEMO_VARIANT_NOTE || "")}</div>
    <header class="site"><div class="site-inner"><a class="logo" href="#/">Little Fjord <span>Creamery</span></a><span style="flex:1"></span>
    <a class="cart-link" href="#/">Flavours</a><a class="cart-link" href="#/visit">Visit</a><a class="cart-link" href="#/catering">Catering</a><a class="cart-link" href="#/contact">Contact</a></div></header>`;
  function home() {
    const list = api.flavours(state.filter);
    const options = (values, current) => values.map(([v, n]) => `<option value="${v}" ${v === current ? "selected" : ""}>${esc(n)}</option>`).join("");
    return `<h2>Today's flavours</h2><div class="opts">
      <label class="form-row">Dietary<select id="diet">${options([["", "Any"], ["vegan", "Vegan"], ["gluten-free", "Gluten-free"]], state.filter.diet || "")}</select></label>
      <label class="form-row">Shop<select id="shop">${options([["", "Both"], ...state.data.locations.map((l) => [l.id, l.name])], state.filter.location_id || "")}</select></label></div>
      <div class="grid">${list.map((f) => `<div class="panel"><b>${esc(f.name)}</b><div class="meta">${esc(f.tags.join(" · "))}</div></div>`).join("") || "<p>No flavours match.</p>"}</div>
      <h3>Prices at the counter</h3>${state.data.prices.map((p) => `<p>${esc(p.name)} · ${money(p.price)}</p>`).join("")}
      <p class="meta">We scoop in person only. Find us on delivery apps for pints. Give the gift of a sundae: bring a friend.</p>`;
  }
  const visit = () => `<h2>Visit us</h2><div class="grid">${state.data.locations.map((l) => `<div class="panel"><b>${esc(l.name)}</b><p>${esc(l.address)}</p><p class="meta">${esc(l.hours)}<br>${esc(l.phone)}</p></div>`).join("")}</div>`;
  const field = (id, label, type = "text") => `<div class="form-row"><label for="${id}">${label}</label><input id="${id}" type="${type}"></div>`;
  const form = (title, intro, extra) => `<div class="panel"><h2>${title}</h2><p>${intro}</p>${field("fName", "Name")}${field("fEmail", "Email", "email")}${extra}
    <div class="form-row"><label for="fMsg">Message</label><textarea id="fMsg" rows="4"></textarea></div><button class="btn" id="send">Send</button> <span class="meta" id="out" role="status"></span></div>`;

  function render() {
    if (!state.data) return;
    const h = location.hash || "#/";
    const body = h === "#/visit" ? visit() : h === "#/contact" ? form("Contact us", "Questions about flavours, allergens or anything else.", "")
      : h === "#/catering" ? form("Catering", "A scoop cart for your event.", field("fDate", "Event date", "date") + field("fGuests", "Number of guests", "number")) : home();
    $("#app").innerHTML = header() + `<main>${body}</main>`;
    const on = (sel, evt, fn) => { const el = $(sel); if (el) el[evt] = fn; };
    on("#diet", "onchange", (e) => { state.filter.diet = e.target.value || undefined; render(); });
    on("#shop", "onchange", (e) => { state.filter.location_id = e.target.value || undefined; render(); });
    on("#send", "onclick", () => {
      const values = { name: $("#fName").value, email: $("#fEmail").value, message: $("#fMsg").value };
      try {
        if (location.hash === "#/catering") api.catering({ ...values, event_date: $("#fDate").value, guests: Number($("#fGuests").value) });
        else api.message(values);
        $("#out").textContent = "Sent (demo: nothing leaves your browser).";
      } catch (e) { $("#out").textContent = e.message; }
    });
  }
  api.show = (hash, filter) => { if (filter) state.filter = filter; location.hash = hash; render(); };
  window.addEventListener("hashchange", render);
  api.ready.then(render);
})();
