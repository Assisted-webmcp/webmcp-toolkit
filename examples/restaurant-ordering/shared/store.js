// Copper Ladle Kitchen: a tiny static restaurant ordering site used to demo WebMCP.
// Same file powers both versions. The "with" version adds webmcp-tools.js on top.
(function () {
  const ICONS = { soups: "🍲", sandwiches: "🥪", salads: "🥗", drinks: "🥤", sweets: "🍪" };
  const MAX_QTY = 10;
  const listeners = {};
  const state = { data: null, contact: {}, filters: {}, type: "pickup", location: "riverside", lines: [], orders: [], catering: [], subscribers: [], cookiesOk: false, lookup: null };

  const emit = (evt, detail) => (listeners[evt] || []).forEach((fn) => fn(detail));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => "$" + Number(n).toFixed(2);
  const cents = (n) => Math.round(n * 100) / 100;
  const isEmail = (s) => /^[^\s@]+@[^\s@]+$/.test(String(s || ""));
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  const find = (id) => { const i = state.data.items.find((x) => x.id === id); if (!i) throw new Error("No menu item with id " + id); return i; };
  const loc = (id) => { const l = state.data.locations.find((x) => x.id === id); if (!l) throw new Error("No location with id " + id); return l; };

  // Check the choices against what the item really offers, and price the line.
  function buildLine(id, { size, bread, addons = [], quantity = 1 } = {}) {
    const item = find(id);
    if (item.sold_out) throw new Error(`${item.name} is sold out today`);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) throw new Error(`Quantity must be 1 to ${MAX_QTY}`);
    const pick = (value, allowed, label, describe = (x) => x) => {
      if (!allowed) { if (value) throw new Error(`${item.name} has no ${label} choice`); return undefined; }
      if (value && !allowed.includes(value)) throw new Error(`${label} must be one of: ${allowed.join(", ")}`);
      // REQ-23: never pick for the person. Name the options so the agent can ask.
      if (!value) throw new Error(`Which ${label} for ${item.name}? Ask the person: ${allowed.map(describe).join(", ")}`);
      return value;
    };
    const s = pick(size, item.sizes && item.sizes.map((x) => x.id), "size", (id) => `${id} (${money(item.price + item.sizes.find((x) => x.id === id).add)})`);
    const b = pick(bread, item.breads, "bread");
    for (const a of addons) if (!(item.addons || []).includes(a)) throw new Error(`${item.name} add-ons: ${(item.addons || []).join(", ") || "none"}`);
    const extra = (s ? item.sizes.find((x) => x.id === s).add : 0) + addons.reduce((n, a) => n + state.data.addons.find((x) => x.id === a).add, 0);
    return { id, name: item.name, quantity, size: s, bread: b, addons: [...addons], unit_price: cents(item.price + extra) };
  }

  function findOrder(number, email) {
    const o = state.orders.find((x) => x.number === String(number || "").trim().toUpperCase() && x.email.toLowerCase() === String(email || "").trim().toLowerCase());
    if (!o) throw new Error("No order matches that number and email");
    return o;
  }

  const api = {
    ready: fetch(new URL("../data/menu.json", document.currentScript.src)).then((r) => r.json()).then((d) => {
      state.data = d;
      // A past order for trying "order status" and "reorder".
      const lines = [buildLine("soup-lentil", { size: "bowl" }), buildLine("sand-hummus", { bread: "rye" })];
      state.orders.push({ number: "CL-20417", email: "jamie@example.com", status: "Picked up", order_type: "pickup", location: "riverside", lines, subtotal: cents(lines.reduce((n, l) => n + l.unit_price * l.quantity, 0)) });
      return d;
    }),
    get data() { return state.data; },
    on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
    today,
    item: (id) => find(id),

    search({ query, category, diet, max_price } = {}) {
      const words = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
      return state.data.items.filter((i) => (!category || i.category === category) && (!diet || i.tags.includes(diet)) && (max_price == null || i.price <= max_price)
        && words.every((w) => `${i.name} ${i.description} ${i.category} ${i.tags.join(" ")}`.toLowerCase().includes(w.replace(/s$/, ""))));
    },
    // Match by postal code or place name; with no match, list everything.
    locations(near) {
      const q = String(near || "").trim().toLowerCase();
      const hits = q ? state.data.locations.filter((l) => `${l.name} ${l.address} ${l.postal_code}`.toLowerCase().includes(q)) : [];
      return { matched: hits.length > 0, locations: hits.length ? hits : state.data.locations };
    },
    setOrderType(order_type, location_id = state.location) {
      if (!["pickup", "delivery"].includes(order_type)) throw new Error("Order type must be pickup or delivery");
      const l = loc(location_id);
      if (!l[order_type]) throw new Error(`${l.name} does not offer ${order_type}`);
      state.type = order_type; state.location = location_id; emit("change"); emit("order-changed");
      return api.order();
    },
    addItem(id, choices) {
      state.lines.push(buildLine(id, choices)); emit("change"); emit("order-changed");
      return api.order();
    },
    removeLine(i) { state.lines.splice(i, 1); emit("change"); },
    order() {
      const lines = state.lines.map((l) => ({ ...l, line_total: cents(l.unit_price * l.quantity) }));
      return { lines, items: lines.reduce((n, l) => n + l.quantity, 0), subtotal: cents(lines.reduce((n, l) => n + l.line_total, 0)), order_type: state.type, location_id: state.location, location: loc(state.location).name };
    },
    placeOrder({ name, email, address }) {
      const o = api.order();
      if (!o.items) throw new Error("The order is empty");
      if (!String(name || "").trim() || !isEmail(email)) throw new Error("Enter a name and an email address");
      if (o.order_type === "delivery" && !String(address || "").trim()) throw new Error("Enter a delivery address");
      const made = { number: "CL-" + Math.floor(30000 + Math.random() * 60000), email: email.trim(), status: "Received (demo)", order_type: o.order_type, location: o.location_id, lines: state.lines, subtotal: o.subtotal };
      state.orders.push(made); state.lines = []; emit("change");
      return made;
    },
    // The person's own orders only: number plus email. No name or address returned.
    orderStatus(number, email) {
      const o = findOrder(number, email);
      return { number: o.number, status: o.status, order_type: o.order_type, location: loc(o.location).name, items: o.lines.map((l) => ({ name: l.name, quantity: l.quantity })), subtotal: o.subtotal };
    },
    reorder(number, email) {
      const o = findOrder(number, email), added = [], skipped = [];
      for (const l of o.lines) {
        try { state.lines.push(buildLine(l.id, l)); added.push(l.name); } catch (e) { skipped.push(`${l.name}: ${e.message}`); }
      }
      emit("change"); emit("order-changed");
      return { ...api.order(), added, skipped };
    },
    sendCatering({ name, email, event_date, guests, message }) {
      if (!String(name || "").trim() || !isEmail(email) || !String(message || "").trim()) throw new Error("Enter a name, an email address and a message");
      if (event_date && event_date < today()) throw new Error("The event date can't be in the past");
      state.catering.push({ name, email, event_date, guests, message }); emit("change");
      return { status: "sent" };
    },
    subscribe(email) {
      if (!isEmail(email)) throw new Error("Enter an email address");
      state.subscribers.push(email); emit("change");
      return { status: "sent" };
    },
    // Contact details the person gave only fill in the checkout form. They still place the order.
    prefill(contact) { state.contact = { ...contact }; },
    go(hash) { location.hash = hash; },
  };
  window.DemoStore = api;

  // ---------- UI ----------
  const $ = (sel, el = document) => el.querySelector(sel);
  const say = (sel, text) => { const el = $(sel); if (el) el.textContent = text; };

  function header() {
    return `
      <div class="demo-banner"><strong>Demo restaurant.</strong> ${esc(state.data.store.note)} ${esc(window.DEMO_VARIANT_NOTE || "")}</div>
      <header class="site"><div class="site-inner">
        <a class="logo" href="#/">Copper Ladle <span>Kitchen</span></a>
        <span style="flex:1"></span>
        <a class="cart-link" href="#/">Menu</a><a class="cart-link" href="#/locations">Locations</a><a class="cart-link" href="#/catering">Catering</a><a class="cart-link" href="#/orders">My orders</a>
        <a class="cart-link" href="#/order" id="orderLink">Your order<span class="cart-count">${api.order().items}</span></a>
      </div></header>`;
  }
  const card = (i) => `<a class="card" href="#/item/${i.id}"><div class="thumb" aria-hidden="true">${ICONS[i.category]}</div><div class="name">${esc(i.name)}</div><div><span class="price">${money(i.price)}</span></div><div class="meta">${esc(i.tags.join(" · "))}</div>${i.sold_out ? `<div class="meta out">Sold out today</div>` : ""}</a>`;
  function menu() {
    const f = state.filters, d = state.data, list = api.search(f);
    const options = (values, current) => values.map(([v, n]) => `<option value="${v}" ${current === v ? "selected" : ""}>${esc(n)}</option>`).join("");
    return `<div class="layout"><aside class="filters"><h3>Menu</h3>
      <label for="fCat">Category</label><select id="fCat"><option value="">All</option>${options(d.categories.map((c) => [c.id, c.name]), f.category)}</select>
      <label for="fDiet">Dietary</label><select id="fDiet"><option value="">Any</option>${options([["vegetarian", "Vegetarian"], ["vegan", "Vegan"], ["gluten-free", "Gluten-free"]], f.diet)}</select></aside>
      <section><p class="result-count">${list.length} items${f.query || f.max_price != null ? ` matching your search · <button class="btn secondary" id="fClear">Show all</button>` : ""}</p><div class="grid">${list.map(card).join("") || "<p>Nothing matches.</p>"}</div></section></div>`;
  }
  function itemView(id) {
    let i; try { i = find(id); } catch { return "<p>Item not found.</p>"; }
    const select = (name, label, values) => values ? `<label class="form-row">${label}<select id="${name}">${values.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join("")}</select></label>` : "";
    return `<p><a href="#/">← Menu</a></p><div class="pdp"><div class="thumb panel" aria-hidden="true">${ICONS[i.category]}</div><div>
      <h1>${esc(i.name)}</h1><div><span class="price">${money(i.price)}</span> <span class="meta">${esc(i.tags.join(" · "))}</span></div><p>${esc(i.description)}</p>
      <div class="opts">${select("size", "Size", i.sizes && i.sizes.map((s) => [s.id, s.add ? `${s.name} (+${money(s.add)})` : s.name]))}${select("bread", "Bread", i.breads && i.breads.map((b) => [b, b]))}
      <label class="form-row">Quantity<input id="qty" type="number" min="1" max="${MAX_QTY}" value="1"></label></div>
      <div class="opts">${(i.addons || []).map((a) => { const x = state.data.addons.find((y) => y.id === a); return `<label><input type="checkbox" name="addon" value="${a}"> ${esc(x.name)} (+${money(x.add)})</label>`; }).join("")}</div>
      <button class="btn" id="add" ${i.sold_out ? "disabled" : ""}>${i.sold_out ? "Sold out today" : "Add to order"}</button> <span class="meta" id="msg" role="status"></span></div></div>`;
  }
  const locationsView = () => `<h2>Locations</h2><div class="grid">${state.data.locations.map((l) => `<div class="panel"><b>${esc(l.name)}</b><p>${esc(l.address)} ${esc(l.postal_code)}</p><p class="meta">${esc(l.hours)}<br>${[l.pickup && "Pickup", l.delivery && "Delivery"].filter(Boolean).join(" · ")}</p></div>`).join("")}</div>`;
  const lineText = (l) => [l.size, l.bread, ...l.addons].filter(Boolean).join(", ");
  function orderView() {
    const o = api.order();
    const choose = `<div class="opts"><label class="form-row">Pickup or delivery<select id="oType">${["pickup", "delivery"].map((t) => `<option value="${t}" ${o.order_type === t ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label class="form-row">Location<select id="oLoc">${state.data.locations.map((l) => `<option value="${l.id}" ${o.location_id === l.id ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></label></div><span class="out" id="typeMsg" role="status"></span>`;
    return `<div class="panel"><h2>Your order</h2>${choose}${o.lines.map((l, n) => `<div class="cart-row"><span>${esc(l.name)} × ${l.quantity}<br><span class="meta">${esc(lineText(l))}</span></span><span>${money(l.line_total)} <button class="btn secondary" data-rm="${n}" aria-label="Remove">✕</button></span></div>`).join("") || "<p>Your order is empty.</p>"}
      ${o.items ? `<p><strong>Subtotal ${money(o.subtotal)}</strong></p><a class="btn" href="#/checkout" style="text-decoration:none;display:inline-block">Go to checkout</a>` : ""}</div>`;
  }
  const field = (id, label, type = "text", value = "") => `<div class="form-row"><label for="${id}">${label}</label><input id="${id}" type="${type}" value="${esc(value)}" autocomplete="off"></div>`;
  function checkoutView() {
    const o = api.order(); if (!o.items) return orderView();
    return `<div class="panel"><h2>Checkout</h2><p>${o.items} item(s) · ${money(o.subtotal)} · ${esc(o.order_type)} · ${esc(o.location)}</p><div class="notice">Demo checkout: no payment is taken and no food is made.</div>
      ${field("cname", "Name for the order", "text", state.contact.name || "")}${field("cemail", "Email for your receipt", "email", state.contact.email || "")}${o.order_type === "delivery" ? field("caddr", "Delivery address") : ""}
      <button class="btn" id="place">Place demo order</button> <span class="out" id="msg" role="status"></span></div>`;
  }
  function ordersView() {
    const r = state.lookup;
    return `<div class="panel"><h2>My orders</h2><p class="meta">Enter your order number and email. Try <b>CL-20417</b> with <b>jamie@example.com</b>.</p>${field("mNum", "Order number")}${field("mEmail", "Email", "email")}<button class="btn" id="mFind">Look up</button></div>
      ${!r ? "" : r.error ? `<div class="notice">${esc(r.error)}</div>` : `<div class="panel"><p><b>${esc(r.number)}</b> · ${esc(r.status)} · ${esc(r.location)}</p><p>${r.items.map((i) => `${esc(i.name)} × ${i.quantity}`).join("<br>")}</p><p>${money(r.subtotal)}</p><button class="btn secondary" id="again">Order again</button></div>`}`;
  }
  const cateringView = () => `<div class="panel"><h2>Catering</h2><p>Soup and sandwiches for 10 or more. Tell us about your event.</p>${field("kName", "Name")}${field("kEmail", "Email", "email")}${field("kDate", "Event date", "date")}${field("kGuests", "Number of guests", "number")}
    <div class="form-row"><label for="kMsg">About your event</label><textarea id="kMsg" rows="4"></textarea></div><button class="btn" id="kSend">Send catering request</button> <span class="meta" id="kOut" role="status"></span></div>`;
  const footer = () => `<footer class="site"><form id="news"><label for="nEmail">Get our weekly soup list by email</label><br><input id="nEmail" type="email" placeholder="you@example.com"> <button class="btn secondary">Subscribe</button> <span id="nOut" role="status"></span></form>
    <p>Give the gift of soup: bring a friend.</p><p>Our recipe book is coming soon.</p></footer>`;
  const cookie = () => state.cookiesOk ? "" : `<div class="cookie" role="region" aria-label="Cookie preferences"><b>We use demo cookies</b><br>See who they are shared with.<input type="search" placeholder="Search vendors" aria-label="Vendor search"><button class="btn" id="cookieOk">OK</button></div>`;

  function render() {
    if (!state.data) return;
    const h = location.hash || "#/";
    const body = h.startsWith("#/item/") ? itemView(h.slice(7)) : h === "#/locations" ? locationsView() : h === "#/order" ? orderView() : h === "#/checkout" ? checkoutView()
      : h === "#/orders" ? ordersView() : h === "#/catering" ? cateringView() : h.startsWith("#/placed/") ? `<div class="panel"><h2>Demo order ${esc(h.slice(9))} placed</h2><a href="#/">Back to the menu</a></div>` : menu();
    $("#app").innerHTML = header() + `<main>${body}</main>` + footer() + cookie();
    wire();
  }
  function wire() {
    const on = (sel, evt, fn) => { const el = $(sel); if (el) el[evt] = fn; };
    const val = (sel) => ($(sel) ? $(sel).value : "");
    on("#fClear", "onclick", () => { state.filters = {}; render(); });
    on("#fCat", "onchange", (e) => { state.filters.category = e.target.value || undefined; render(); });
    on("#fDiet", "onchange", (e) => { state.filters.diet = e.target.value || undefined; render(); });
    on("#add", "onclick", () => {
      try {
        api.addItem(location.hash.slice(7), { size: val("#size") || undefined, bread: val("#bread") || undefined, quantity: Number(val("#qty")), addons: [...document.querySelectorAll("[name=addon]:checked")].map((x) => x.value) });
        say("#msg", "Added to your order.");
      } catch (e) { say("#msg", e.message); }
    });
    const changeType = () => { try { api.setOrderType(val("#oType"), val("#oLoc")); } catch (e) { render(); say("#typeMsg", e.message); } };
    on("#oType", "onchange", changeType); on("#oLoc", "onchange", changeType);
    document.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => api.removeLine(Number(b.dataset.rm))));
    on("#place", "onclick", () => { try { const o = api.placeOrder({ name: val("#cname"), email: val("#cemail"), address: val("#caddr") }); location.hash = "#/placed/" + o.number; } catch (e) { say("#msg", e.message); } });
    let email = "";
    on("#mFind", "onclick", () => { email = val("#mEmail"); try { state.lookup = { ...api.orderStatus(val("#mNum"), email), email }; } catch (e) { state.lookup = { error: e.message }; } render(); });
    on("#again", "onclick", () => { api.reorder(state.lookup.number, state.lookup.email); location.hash = "#/order"; });
    on("#kSend", "onclick", () => {
      try { api.sendCatering({ name: val("#kName"), email: val("#kEmail"), event_date: val("#kDate"), guests: Number(val("#kGuests")), message: val("#kMsg") }); render(); say("#kOut", "Sent (demo: nothing leaves your browser)."); }
      catch (e) { say("#kOut", e.message); }
    });
    on("#news", "onsubmit", (e) => { e.preventDefault(); try { api.subscribe(val("#nEmail")); say("#nOut", "Subscribed (demo)."); $("#nEmail").value = ""; } catch (err) { say("#nOut", err.message); } });
    on("#cookieOk", "onclick", () => { state.cookiesOk = true; render(); });
  }

  // Let tools set what the customer sees, so the page reflects what the agent did.
  api.showResults = (filters) => { state.filters = filters; location.hash = "#/"; render(); };
  // Re-render on changes, except the catering and menu-item pages, so typed values and messages stay.
  api.on("change", () => { if (["#/order", "#/checkout"].includes(location.hash)) render(); else { const c = $("#orderLink .cart-count"); if (c) c.textContent = api.order().items; } });
  api.on("order-changed", () => { const el = $("#orderLink"); if (el) { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); } });
  window.addEventListener("hashchange", render);
  api.ready.then(render);
})();
