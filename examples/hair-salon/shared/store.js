// Juniper & Comb: a tiny static salon site used to demo WebMCP appointments.
// Same file powers both versions. Free times are generated from a seed, so they are stable and never real.
(function () {
  const listeners = {};
  const state = { data: null, bookings: [], draft: null, details: {}, found: null, date: "", service: "cut-short", stylist: "any" };
  const emit = (evt, d) => (listeners[evt] || []).forEach((fn) => fn(d));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => "$" + n;
  const TIMES = ["10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"];
  const MAX_DAYS = 90;

  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const today = () => iso(new Date());
  const isOpen = (date) => ![0, 1].includes(parse(date).getDay()); // closed Sunday and Monday
  const nextOpen = (date) => { while (!isOpen(date)) date = addDays(date, 1); return date; };
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

  const service = (id) => { const s = state.data.services.find((x) => x.id === id); if (!s) throw new Error("No service with id " + id); return s; };
  const stylistName = (id) => state.data.stylists.find((x) => x.id === id).name;
  function checkDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || iso(parse(date)) !== date) throw new Error("Dates must look like 2026-12-12 (YYYY-MM-DD)");
    if (date <= today()) throw new Error("Book at least one day ahead");
    if (date > addDays(today(), MAX_DAYS)) throw new Error(`Bookings open ${MAX_DAYS} days ahead`);
    if (!isOpen(date)) throw new Error("The salon is closed on Sundays and Mondays");
  }
  const free = (stylist, date, time) => hash(`${stylist}|${date}|${time}`) % 100 < 65 && !state.bookings.some((b) => b.status === "Booked" && b.stylist === stylist && b.date === date && b.time === time);
  function slot(service_id, date, time, stylist) {
    service(service_id); checkDate(date);
    if (!TIMES.includes(time)) throw new Error("Times are: " + TIMES.join(", "));
    const who = stylist === "any" ? state.data.stylists.map((s) => s.id).find((id) => free(id, date, time)) : state.data.stylists.some((s) => s.id === stylist) && free(stylist, date, time) && stylist;
    if (!who) throw new Error(`${time} on ${date} isn't free. Check availability again.`);
    return { service: service_id, date, time, stylist: who };
  }
  const view = (b) => ({ code: b.code, status: b.status, service: service(b.service).name, date: b.date, time: b.time, stylist: stylistName(b.stylist) });
  function find(code, last_name) {
    const b = state.bookings.find((x) => x.code === String(code || "").trim().toUpperCase() && x.last_name.toLowerCase() === String(last_name || "").trim().toLowerCase());
    if (!b) throw new Error("No appointment matches that code and last name");
    return b;
  }
  const active = (b) => { if (b.status !== "Booked") throw new Error("That appointment is cancelled"); return b; };

  const api = {
    ready: fetch(new URL("../data/salon.json", document.currentScript.src)).then((r) => r.json()).then((d) => {
      state.data = d;
      state.date = nextOpen(addDays(today(), 1));
      // A seeded appointment for trying reschedule and cancel.
      state.bookings.push({ code: "JC-3157", last_name: "Rivera", status: "Booked", service: "cut-long", date: nextOpen(addDays(today(), 10)), time: "11:00", stylist: "mira" });
      return d;
    }),
    get data() { return state.data; },
    on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
    nextOpen: (days = 1) => nextOpen(addDays(today(), days)),
    services: () => state.data.services.map((s) => ({ ...s })),
    salon: () => ({ ...state.data.salon }),
    availability(service_id, date, stylist = "any") {
      service(service_id); checkDate(date);
      const people = stylist === "any" ? state.data.stylists : state.data.stylists.filter((s) => s.id === stylist);
      if (!people.length) throw new Error("No stylist with id " + stylist);
      Object.assign(state, { service: service_id, date, stylist });
      return { service: service(service_id).name, date, times: TIMES.map((time) => ({ time, stylists: people.filter((p) => free(p.id, date, time)).map((p) => p.id) })).filter((t) => t.stylists.length) };
    },
    // Choose a free time. The person then types their details and confirms.
    // Details the person gave are only filled into the form. They still press Confirm.
    draft(service_id, date, time, stylist, details = {}) { state.draft = slot(service_id, date, time, stylist); state.details = details; location.hash = "#/book"; render(); return state.draft; },
    confirm({ first_name, last_name, phone }) {
      if (!state.draft) throw new Error("Choose a time first");
      if (!String(first_name || "").trim() || !String(last_name || "").trim() || !String(phone || "").trim()) throw new Error("Enter your name and phone number");
      const d = state.draft, b = { code: "JC-" + Math.floor(4000 + Math.random() * 5000), last_name: last_name.trim(), status: "Booked", ...slot(d.service, d.date, d.time, d.stylist) };
      state.bookings.push(b); state.draft = null; state.details = {}; emit("change");
      return view(b);
    },
    appointment: (code, last_name) => view(find(code, last_name)),
    checkMove(code, last_name, date, time) {
      const b = active(find(code, last_name));
      return { from: view(b), to: slot(b.service, date, time, b.stylist) };
    },
    reschedule(code, last_name, date, time) {
      const { to } = api.checkMove(code, last_name, date, time), b = find(code, last_name);
      Object.assign(b, { date: to.date, time: to.time }); state.found = view(b); emit("change");
      return view(b);
    },
    checkCancel: (code, last_name) => view(active(find(code, last_name))),
    cancel(code, last_name) { const b = active(find(code, last_name)); b.status = "Cancelled"; state.found = view(b); emit("change"); return view(b); },
  };
  window.DemoStore = api;

  // ---------- UI ----------
  const $ = (sel) => document.querySelector(sel);
  const say = (sel, text) => { const el = $(sel); if (el) el.textContent = text; };
  const header = () => `<div class="demo-banner"><strong>Demo salon.</strong> ${esc(state.data.salon.note)} ${esc(window.DEMO_VARIANT_NOTE || "")}</div>
    <header class="site"><div class="site-inner"><a class="logo" href="#/">Juniper <span>&amp; Comb</span></a><span style="flex:1"></span>
    <a class="cart-link" href="#/">Services</a><a class="cart-link" href="#/book">Book</a><a class="cart-link" href="#/manage">My appointment</a><a class="cart-link" href="#/lookbook">Lookbook</a><a class="cart-link" href="#/visit">Visit</a></div></header>`;
  const home = () => `<h2>Services and prices</h2><div class="panel">${state.data.services.map((s) => `<div class="cart-row"><span>${esc(s.name)}<br><span class="meta">${s.minutes} minutes</span></span><span class="price">${money(s.price)}</span></div>`).join("")}</div>
    <h3>On our shelf</h3><p class="meta">Sold in the salon only.</p>${state.data.shelf.map((p) => `<p>${esc(p.name)} · ${money(p.price)}</p>`).join("")}`;
  const options = (list, current) => list.map(([v, n]) => `<option value="${v}" ${v === current ? "selected" : ""}>${esc(n)}</option>`).join("");
  function bookView() {
    if (state.draft) {
      const d = state.draft;
      return `<div class="panel"><h2>Your details</h2><p>${esc(service(d.service).name)} with ${esc(stylistName(d.stylist))}, ${d.date} at ${d.time}</p><div class="notice">Demo: nothing is really booked.</div>
        ${[["first", "First name", "first_name"], ["last", "Last name", "last_name"], ["phone", "Phone", "phone"]].map(([id, l, key]) => `<div class="form-row"><label for="${id}">${l}</label><input id="${id}" value="${esc(state.details[key] || "")}" autocomplete="off"></div>`).join("")}
        <button class="btn" id="confirm">Confirm appointment</button> <button class="btn secondary" id="back">Change time</button> <span class="out" id="msg" role="status"></span></div>`;
    }
    let times = "";
    try { const a = api.availability(state.service, state.date, state.stylist); times = a.times.map((t) => `<button class="btn secondary" data-time="${t.time}">${t.time}</button>`).join(" ") || "No free times that day."; }
    catch (e) { times = `<span class="out">${esc(e.message)}</span>`; }
    return `<div class="panel"><h2>Book an appointment</h2><div class="opts">
      <label class="form-row">Service<select id="service">${options(state.data.services.map((s) => [s.id, s.name]), state.service)}</select></label>
      <label class="form-row">Stylist<select id="stylist">${options([["any", "Anyone"], ...state.data.stylists.map((s) => [s.id, s.name])], state.stylist)}</select></label>
      <label class="form-row">Date<input id="date" type="date" value="${state.date}"></label></div><div>${times}</div></div>`;
  }
  function manageView() {
    const r = state.found;
    return `<div class="panel"><h2>My appointment</h2><p class="meta">Try <b>JC-3157</b> with last name <b>Rivera</b>.</p>
      <div class="form-row"><label for="code">Booking code</label><input id="code"></div><div class="form-row"><label for="who">Last name</label><input id="who"></div><button class="btn" id="look">Look up</button> <span class="out" id="msg" role="status"></span></div>
      ${r ? `<div class="panel"><p><b>${esc(r.code)}</b> · ${esc(r.status)}<br>${esc(r.service)} with ${esc(r.stylist)}, ${r.date} at ${r.time}</p>${r.status === "Booked" ? `<div class="opts"><label class="form-row">New date<input id="newDate" type="date"></label><label class="form-row">New time<select id="newTime">${options(TIMES.map((t) => [t, t]))}</select></label></div><button class="btn secondary" id="move">Reschedule</button> <button class="btn secondary" id="drop">Cancel appointment</button> <span class="out" id="msg2" role="status"></span><p class="meta">Please cancel at least 24 hours ahead.</p>` : ""}</div>` : ""}`;
  }
  const lookbook = () => `<div class="panel"><h2>Lookbook</h2><p>Our book of favourite cuts and colours from the chair.</p><p class="meta">Soft layers · Copper gloss · Cropped curls</p></div>`;
  const visit = () => `<div class="panel"><h2>Visit us</h2><p>${esc(state.data.salon.address)}<br>${esc(state.data.salon.hours)}<br>Questions? Call ${esc(state.data.salon.phone)}.</p></div>`;

  function render() {
    if (!state.data) return;
    const h = location.hash || "#/";
    const body = h === "#/book" ? bookView() : h === "#/manage" ? manageView() : h === "#/lookbook" ? lookbook() : h === "#/visit" ? visit() : h.startsWith("#/booked/") ? `<div class="panel"><h2>Booked (demo)</h2><p>Your code is <b>${esc(h.slice(9))}</b>. Keep it with your last name.</p></div>` : home();
    $("#app").innerHTML = header() + `<main>${body}</main>`;
    wire();
  }
  function wire() {
    const on = (sel, evt, fn) => { const el = $(sel); if (el) el[evt] = fn; };
    on("#service", "onchange", (e) => { state.service = e.target.value; render(); });
    on("#stylist", "onchange", (e) => { state.stylist = e.target.value; render(); });
    on("#date", "onchange", (e) => { state.date = e.target.value; render(); });
    document.querySelectorAll("[data-time]").forEach((b) => (b.onclick = () => api.draft(state.service, state.date, b.dataset.time, state.stylist)));
    on("#back", "onclick", () => { state.draft = null; render(); });
    on("#confirm", "onclick", () => { try { const b = api.confirm({ first_name: $("#first").value, last_name: $("#last").value, phone: $("#phone").value }); location.hash = "#/booked/" + b.code; } catch (e) { say("#msg", e.message); } });
    let who = { code: state.found && state.found.code, last: state.lastName };
    on("#look", "onclick", () => { try { state.found = api.appointment($("#code").value, $("#who").value); state.lastName = $("#who").value; render(); } catch (e) { state.found = null; render(); say("#msg", e.message); } });
    on("#move", "onclick", () => { try { api.reschedule(who.code, who.last, $("#newDate").value, $("#newTime").value); } catch (e) { say("#msg2", e.message); } });
    on("#drop", "onclick", () => { if (confirm("Cancel this appointment?")) api.cancel(who.code, who.last); });
  }
  api.show = (hash) => { location.hash = hash; render(); };
  // Tools that reschedule or cancel need the page to match; look the appointment up for the person.
  api.showAppointment = (code, last_name) => { state.found = api.appointment(code, last_name); state.lastName = last_name; api.show("#/manage"); };
  api.on("change", () => { if (location.hash === "#/manage") render(); });
  window.addEventListener("hashchange", render);
  api.ready.then(render);
})();
