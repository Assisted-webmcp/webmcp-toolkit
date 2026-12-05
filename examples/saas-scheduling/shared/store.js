// Tidewheel: a small marketing and docs site for a fictional scheduling product.
// Same file powers both versions. The "with" version adds webmcp-tools.js on top.
(function () {
  const TRIAL_PLANS = ["team", "business"];
  const state = { data: null, query: "", trial: {}, leads: [] };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isEmail = (s) => /^[^\s@]+@[^\s@]+$/.test(String(s || ""));
  const need = (name, email) => { if (!String(name || "").trim() || !isEmail(email)) throw new Error("Enter a name and an email address"); };

  const api = {
    ready: fetch(new URL("../data/product.json", document.currentScript.src)).then((r) => r.json()).then((d) => (state.data = d)),
    get data() { return state.data; },
    plans: () => state.data.plans.map((p) => ({ ...p })),
    searchDocs(query = "") {
      const words = String(query).toLowerCase().split(/\s+/).filter((w) => w.length > 2);
      return state.data.docs.filter((d) => words.every((w) => `${d.title} ${d.body}`.toLowerCase().includes(w.replace(/s$/, ""))));
    },
    doc(id) { const d = state.data.docs.find((x) => x.id === id); if (!d) throw new Error("No article with id " + id); return { ...d }; },
    // Fill in the trial form. The person sets a password and creates the account themselves.
    startTrial({ name, email, plan }) {
      need(name, email);
      if (!TRIAL_PLANS.includes(plan)) throw new Error("Free trials are for: " + TRIAL_PLANS.join(", "));
      state.trial = { name, email, plan }; api.show("#/trial");
    },
    requestDemo({ name, email, company }) { need(name, email); state.leads.push({ name, email, company }); return { status: "sent" }; },
  };
  window.DemoStore = api;

  // ---------- UI ----------
  const $ = (sel) => document.querySelector(sel);
  const header = () => `<div class="demo-banner"><strong>Demo product.</strong> ${esc(state.data.product.note)} ${esc(window.DEMO_VARIANT_NOTE || "")}</div>
    <header class="site"><div class="site-inner"><a class="logo" href="#/">Tide<span>wheel</span></a><span style="flex:1"></span>
    <a class="cart-link" href="#/pricing">Pricing</a><a class="cart-link" href="#/docs">Docs</a><a class="cart-link" href="#/demo">Request a demo</a><a class="cart-link" href="#/signin">Sign in</a><a class="cart-link" href="#/trial">Start free trial</a></div></header>`;
  const home = () => `<div class="panel"><h1>Scheduling without the back and forth</h1><p>Share one link. People book a meeting when you're free.</p><a class="btn" href="#/trial" style="text-decoration:none;display:inline-block">Start free trial</a></div>`;
  const pricing = () => `<h2>Pricing</h2><div class="grid">${state.data.plans.map((p) => `<div class="panel"><b>${esc(p.name)}</b><p class="price">$${p.price} <span class="meta">${esc(p.per)}</span></p>${p.features.map((f) => `<div class="meta">${esc(f)}</div>`).join("")}</div>`).join("")}</div><p class="meta">Plans renew monthly. Cancel anytime.</p>`;
  const docs = () => `<h2>Help docs</h2><form id="docSearch"><input id="dq" type="search" value="${esc(state.query)}" placeholder="Search the docs" aria-label="Search the docs"> <button class="btn secondary">Search</button></form>
    ${api.searchDocs(state.query).map((d) => `<p><a href="#/docs/${d.id}">${esc(d.title)}</a></p>`).join("") || "<p>No articles match.</p>"}`;
  const article = (id) => { try { const d = api.doc(id); return `<p><a href="#/docs">← Docs</a></p><div class="panel"><h2>${esc(d.title)}</h2><p>${esc(d.body)}</p></div>`; } catch { return "<p>Article not found.</p>"; } };
  const field = (id, label, type = "text", value = "") => `<div class="form-row"><label for="${id}">${label}</label><input id="${id}" type="${type}" value="${esc(value)}" autocomplete="off"></div>`;
  const trial = () => { const t = state.trial; return `<div class="panel"><h2>Start your 14-day free trial</h2>${field("tName", "Name", "text", t.name || "")}${field("tEmail", "Work email", "email", t.email || "")}
    <div class="form-row"><label for="tPlan">Plan</label><select id="tPlan">${TRIAL_PLANS.map((p) => `<option value="${p}" ${t.plan === p ? "selected" : ""}>${p}</option>`).join("")}</select></div>${field("tPass", "Choose a password", "password")}<button class="btn" id="create">Create account</button> <span class="meta" id="out" role="status"></span></div>`; };
  const demo = () => `<div class="panel"><h2>Request a demo</h2>${field("qName", "Name")}${field("qEmail", "Work email", "email")}${field("qCompany", "Company")}<button class="btn" id="ask">Request demo</button> <span class="meta" id="out" role="status"></span></div>`;
  const signin = () => `<div class="panel"><h2>Sign in</h2>${field("sEmail", "Email", "email")}${field("sPass", "Password", "password")}<button class="btn" id="in">Sign in</button> <span class="meta" id="out" role="status"></span></div>`;

  function render() {
    if (!state.data) return;
    const h = location.hash || "#/";
    const body = h === "#/pricing" ? pricing() : h === "#/docs" ? docs() : h.startsWith("#/docs/") ? article(h.slice(7)) : h === "#/trial" ? trial() : h === "#/demo" ? demo() : h === "#/signin" ? signin() : home();
    $("#app").innerHTML = header() + `<main>${body}</main>`;
    const on = (sel, evt, fn) => { const el = $(sel); if (el) el[evt] = fn; };
    const out = (text) => { $("#out").textContent = text; };
    on("#docSearch", "onsubmit", (e) => { e.preventDefault(); state.query = $("#dq").value; render(); });
    on("#create", "onclick", () => { try { need($("#tName").value, $("#tEmail").value); if ($("#tPass").value.length < 8) throw new Error("Use a password of 8 or more characters"); $("#tPass").value = ""; out("Demo: no account was created."); } catch (e) { out(e.message); } });
    on("#ask", "onclick", () => { try { api.requestDemo({ name: $("#qName").value, email: $("#qEmail").value, company: $("#qCompany").value }); out("Sent (demo)."); } catch (e) { out(e.message); } });
    on("#in", "onclick", () => out("Demo: there are no accounts."));
  }
  api.show = (hash) => { location.hash = hash; render(); };
  api.showDocs = (query) => { state.query = query || ""; api.show("#/docs"); };
  window.addEventListener("hashchange", render);
  api.ready.then(render);
})();
