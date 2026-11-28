// Ridgeline Demo Outfitters: a tiny static store used to demo WebMCP.
// Same file powers both versions. The "with" version adds webmcp-tools.js on top.
(function () {
  const ICONS = { tents: "⛺", "sleeping-bags": "🛌", "sleeping-pads": "🟫", backpacks: "🎒", jackets: "🧥", footwear: "🥾", cooking: "🔥" };
  const listeners = {};
  const state = { data: null, cart: [], orders: [], location: "seattle", filters: {} };

  const emit = (evt, detail) => (listeners[evt] || []).forEach((fn) => fn(detail));
  const money = (n) => "$" + Number(n).toFixed(0);
  const kg = (g) => (g / 1000).toFixed(2) + " kg";
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const capacityOf = (p) => parseInt((p.specs.capacity || "").split("-")[0], 10) || null;
  const totalStock = (p, loc) => Object.values(p.stock[loc] || {}).reduce((a, b) => a + b, 0);

  // ---------- Store API (what tools and the UI both use) ----------
  const api = {
    ready: fetch(new URL("../data/products.json", document.currentScript.src)).then((r) => r.json()).then((d) => { state.data = d; return d; }),
    get data() { return state.data; },
    get location() { return state.location; },
    setLocation(loc) { state.location = loc; emit("change"); },
    on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },

    search(f = {}) {
      let list = state.data.products.slice();
      if (f.query) { const q = f.query.toLowerCase(); list = list.filter((p) => (p.name + " " + p.brand + " " + p.description + " " + p.category).toLowerCase().includes(q)); }
      if (f.category) list = list.filter((p) => p.category === f.category);
      if (f.max_price != null) list = list.filter((p) => p.price <= f.max_price);
      if (f.max_weight_g != null) list = list.filter((p) => p.weight_g <= f.max_weight_g);
      if (f.min_capacity != null) list = list.filter((p) => (capacityOf(p) || 0) >= f.min_capacity);
      if (f.capacity != null) list = list.filter((p) => capacityOf(p) === f.capacity);
      if (f.max_temp_rating_f != null) list = list.filter((p) => p.specs.temp_rating_f != null && p.specs.temp_rating_f <= f.max_temp_rating_f);
      if (f.seasons) list = list.filter((p) => p.specs.seasons === f.seasons);
      if (f.in_stock_at) list = list.filter((p) => totalStock(p, f.in_stock_at) > 0);
      const sorts = { price: (a, b) => a.price - b.price, weight: (a, b) => a.weight_g - b.weight_g, rating: (a, b) => b.rating - a.rating };
      if (f.sort && sorts[f.sort]) list.sort(sorts[f.sort]);
      return list;
    },
    get(id) { return state.data.products.find((p) => p.id === id) || null; },
    stockAt(id, loc) {
      const p = api.get(id); if (!p) return null;
      const locs = loc ? state.data.locations.filter((l) => l.id === loc) : state.data.locations;
      return locs.map((l) => ({ location: l.id, name: l.name, pickup: l.pickup, sizes: p.stock[l.id] || {}, total: totalStock(p, l.id) }));
    },
    addToCart(id, size, qty = 1) {
      const p = api.get(id); if (!p) throw new Error("No product with id " + id);
      if (!p.sizes.includes(size)) throw new Error("Size must be one of: " + p.sizes.join(", "));
      const line = state.cart.find((l) => l.id === id && l.size === size);
      if (line) line.qty += qty; else state.cart.push({ id, size, qty });
      emit("change"); emit("cart", { id, size, qty });
      return api.cart();
    },
    removeFromCart(i) { state.cart.splice(i, 1); emit("change"); },
    cart() {
      const lines = state.cart.map((l) => { const p = api.get(l.id); return { id: l.id, name: p.name, size: l.size, qty: l.qty, unit_price: p.price, line_total: p.price * l.qty }; });
      return { lines, items: lines.reduce((a, l) => a + l.qty, 0), subtotal: lines.reduce((a, l) => a + l.line_total, 0), pickup_location: state.location };
    },
    placeOrder(name) {
      const c = api.cart(); if (!c.items) throw new Error("Cart is empty");
      const order = { id: "RDO-" + Math.floor(100000 + Math.random() * 900000), name, ...c, status: "Ready for pickup soon", created: new Date().toISOString() };
      state.orders.push(order); state.cart = []; emit("change"); emit("order", order);
      return order;
    },
    go(hash) { location.hash = hash; },
  };
  window.DemoStore = api;

  // ---------- UI ----------
  const $ = (sel, el = document) => el.querySelector(sel);

  function header() {
    const d = state.data, c = api.cart();
    return `
      <div class="demo-banner"><strong>Demo store.</strong> ${esc(d.store.note)} ${esc(window.DEMO_VARIANT_NOTE || "")}</div>
      <header class="site"><div class="site-inner">
        <a class="logo" href="#/">Ridgeline <span>Demo Outfitters</span></a>
        <form class="site-search" id="searchForm"><input id="q" type="search" placeholder="Search tents, bags, boots…" value="${esc(state.filters.query || "")}" aria-label="Search products"></form>
        <label class="loc">Pickup store <select id="loc" aria-label="Pickup store">${d.locations.map((l) => `<option value="${l.id}" ${l.id === state.location ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></label>
        <a class="cart-link" href="#/cart" id="cartLink">Cart<span class="cart-count">${c.items}</span></a>
      </div></header>`;
  }

  function card(p) {
    const n = totalStock(p, state.location);
    return `<a class="card" href="#/p/${p.id}">
      <div class="thumb" aria-hidden="true">${ICONS[p.category] || "🏕️"}</div>
      <div class="brand">${esc(p.brand)}</div>
      <div class="name">${esc(p.name)}</div>
      <div><span class="price">${money(p.price)}</span> <span class="member">Members ${money(p.member_price)}</span></div>
      <div class="meta">${kg(p.weight_g)} · ★ ${p.rating} (${p.reviews})</div>
      <div class="meta ${n ? "in" : "out"}">${n ? "In stock" : "Out of stock"} at ${esc(locName(state.location))}</div>
    </a>`;
  }
  const locName = (id) => (state.data.locations.find((l) => l.id === id) || {}).name || id;

  function catalog() {
    const f = state.filters, d = state.data;
    const list = api.search({ ...f, in_stock_at: f.instock ? state.location : undefined });
    return `<div class="layout">
      <aside class="filters"><h3>Filter</h3>
        <label for="fCat">Category</label><select id="fCat"><option value="">All</option>${d.categories.map((c) => `<option value="${c.id}" ${f.category === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
        <label for="fPrice">Max price ($)</label><input id="fPrice" type="number" min="0" value="${f.max_price ?? ""}">
        <label for="fWeight">Max weight (g)</label><input id="fWeight" type="number" min="0" value="${f.max_weight_g ?? ""}">
        <label class="check"><input id="fStock" type="checkbox" ${f.instock ? "checked" : ""}> In stock at ${esc(locName(state.location))}</label>
        <label for="fSort">Sort by</label><select id="fSort"><option value="">Featured</option><option value="price" ${f.sort === "price" ? "selected" : ""}>Price</option><option value="weight" ${f.sort === "weight" ? "selected" : ""}>Weight</option><option value="rating" ${f.sort === "rating" ? "selected" : ""}>Rating</option></select>
      </aside>
      <section><p class="result-count">${list.length} products</p><div class="grid">${list.map(card).join("") || "<p>No products match.</p>"}</div></section>
    </div>`;
  }

  function product(id) {
    const p = api.get(id); if (!p) return "<p>Product not found.</p>";
    const specs = Object.entries({ Weight: kg(p.weight_g), ...Object.fromEntries(Object.entries(p.specs).map(([k, v]) => [k.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()), v])) });
    const stock = api.stockAt(p.id);
    return `<p><a href="#/">← All products</a></p><div class="pdp">
      <div class="thumb panel" aria-hidden="true">${ICONS[p.category] || "🏕️"}</div>
      <div>
        <div class="meta">${esc(p.brand)}</div><h1>${esc(p.name)}</h1>
        <div><span class="price">${money(p.price)}</span> <span class="member">Members ${money(p.member_price)}</span> <span class="meta">★ ${p.rating} (${p.reviews} reviews)</span></div>
        <p>${esc(p.description)}</p>
        <table class="specs">${specs.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
        <label class="form-row">Size<select id="size">${p.sizes.map((s) => `<option>${esc(s)}</option>`).join("")}</select></label>
        <button class="btn" id="add">Add to cart</button>
        <h3>Pickup availability</h3>
        <ul class="stock-list">${stock.map((s) => `<li><span>${esc(s.name)}</span><span class="${s.total ? "in" : "out"}">${s.total ? s.total + " in stock · " + esc(s.pickup) : "Out of stock"}</span></li>`).join("")}</ul>
      </div></div>`;
  }

  function cartView() {
    const c = api.cart();
    if (!c.items) return `<div class="panel"><h2>Your cart is empty</h2><a href="#/">Keep shopping</a></div>`;
    return `<div class="panel"><h2>Cart</h2>${c.lines.map((l, i) => `<div class="cart-row"><span>${esc(l.name)} · ${esc(l.size)} × ${l.qty}</span><span>${money(l.line_total)} <button class="btn secondary" data-rm="${i}" aria-label="Remove">✕</button></span></div>`).join("")}
      <p><strong>Subtotal ${money(c.subtotal)}</strong> · Pickup at ${esc(locName(state.location))}</p>
      <a class="btn" href="#/checkout" style="text-decoration:none;display:inline-block">Go to checkout</a></div>`;
  }

  function checkoutView() {
    const c = api.cart();
    if (!c.items) return cartView();
    return `<div class="panel"><h2>Checkout</h2>
      <p>${c.items} item(s) · ${money(c.subtotal)} · Pickup at ${esc(locName(state.location))}</p>
      <div class="notice">Demo checkout: no payment is taken and nothing ships.</div>
      <div class="form-row"><label for="cname">Name for pickup</label><input id="cname" autocomplete="off" placeholder="Your name"></div>
      <button class="btn" id="place">Place demo order</button></div>`;
  }

  function orderView(id) {
    const o = state.orders.find((x) => x.id === id); if (!o) return "<p>Order not found.</p>";
    return `<div class="panel"><h2>Order ${esc(o.id)} placed</h2><p>${o.items} item(s), ${money(o.subtotal)}. ${esc(o.status)} at ${esc(locName(o.pickup_location))}.</p><a href="#/">Back to the store</a></div>`;
  }

  function render() {
    if (!state.data) return;
    const h = location.hash || "#/";
    let body;
    if (h.startsWith("#/p/")) body = product(h.slice(4));
    else if (h === "#/cart") body = cartView();
    else if (h === "#/checkout") body = checkoutView();
    else if (h.startsWith("#/order/")) body = orderView(h.slice(8));
    else body = catalog();
    $("#app").innerHTML = header() + `<main>${body}</main>`;
    wire();
  }

  function wire() {
    $("#loc").onchange = (e) => api.setLocation(e.target.value);
    $("#searchForm").onsubmit = (e) => { e.preventDefault(); state.filters.query = $("#q").value.trim() || undefined; location.hash = "#/"; render(); };
    const num = (v) => (v === "" ? undefined : Number(v));
    const on = (id, fn) => { const el = $(id); if (el) el.onchange = fn; };
    on("#fCat", (e) => { state.filters.category = e.target.value || undefined; render(); });
    on("#fPrice", (e) => { state.filters.max_price = num(e.target.value); render(); });
    on("#fWeight", (e) => { state.filters.max_weight_g = num(e.target.value); render(); });
    on("#fStock", (e) => { state.filters.instock = e.target.checked; render(); });
    on("#fSort", (e) => { state.filters.sort = e.target.value || undefined; render(); });
    const add = $("#add"); if (add) add.onclick = () => { api.addToCart(location.hash.slice(4), $("#size").value, 1); };
    document.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => api.removeFromCart(Number(b.dataset.rm))));
    const place = $("#place"); if (place) place.onclick = () => { const o = api.placeOrder($("#cname").value || "Guest"); location.hash = "#/order/" + o.id; };
  }

  // Let tools set what the shopper sees, so the page reflects what the agent did.
  api.showResults = (filters) => { state.filters = { ...filters, instock: !!filters.in_stock_at }; if (filters.in_stock_at) state.location = filters.in_stock_at; location.hash = "#/"; render(); };

  api.on("change", render);
  api.on("cart", () => { const el = $("#cartLink"); if (el) { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); } });
  window.addEventListener("hashchange", render);
  api.ready.then(render);
})();
