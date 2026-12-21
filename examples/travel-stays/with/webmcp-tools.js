// WebMCP tools for the demo travel site.
//
// The rules (risk levels, confirmation, declined-stays-declined, input checks, rate limit, log)
// come from packages/guard. This file only defines the tools. The WebMCP browser API shape
// lives in guard/adapter.js, so a spec change means editing one place there.
// Check https://webmachinelearning.github.io/webmcp/ before demos.
import { createGuard } from "./guard/guard.js";
import { registerWithBrowser, getToolManager, getModelContext } from "./guard/adapter.js";
import { outputSchema } from "./guard/output.js";

(function () {
  const store = window.DemoStore;
  const guard = createGuard({
    // Some clients send plain text instead of an object. For search, treat it as the query.
    coerceInput: (tool, text) => (tool === "search_stays" ? { query: text } : undefined),
    // REQ-17: log tool calls without personal data. Booking codes and last names stay out of the log.
    redact: (input) => { const o = { ...input }; if ("last_name" in o) o.last_name = "[removed]"; if ("code" in o) o.code = "[removed]"; for (const k of ["name", "email"]) if (k in o) o[k] = "[removed]"; return o; },
  });

  const MAX_RESULTS = 8;
  const DESTS = ["coast", "tahoe", "hudson"];
  const TYPES = ["cabin", "cottage", "hotel", "bnb"];
  const AMENITIES = ["hot tub", "fireplace", "kitchen", "wifi", "parking", "ev charger", "waterfront", "breakfast"];
  const dateProp = (what) => ({ type: "string", description: `${what}, as YYYY-MM-DD, e.g. 2026-12-11` });

  // ---------- What each tool returns (REQ-10) ----------
  const text = { type: "string" };
  const int = { type: "integer" };
  const num = { type: "number" };
  const bool = { type: "boolean" };
  const list = (items) => ({ type: "array", items });
  const shape = (properties, required = Object.keys(properties)) => ({ type: "object", properties, required });
  const returns = (properties, required) => outputSchema(shape(properties, required));
  const done = (...statuses) => returns({ status: { type: "string", enum: statuses }, message: text }, ["status"]);
  const textOrNull = { oneOf: [text, { type: "null" }] };
  const stay = { id: text, name: text, destination: text, type: text, nightly_price: int, currency: text, max_guests: int, bedrooms: int, rating: num, amenities: list(text), pet_friendly: bool, free_cancellation: bool, min_nights: int, total: int, nights: int };
  const stayRequired = ["id", "name", "nightly_price", "currency"];
  const quote = { id: text, name: text, check_in: text, check_out: text, nights: int, guests: int, available: bool, unavailable_nights: list(text), lodging: int, cleaning_fee: int, taxes: int, total: int, first_night: int, currency: text, cancellation: text, free_cancellation_until: textOrNull };
  const trip = { items: list(shape(quote)), count: int, total: int, currency: text, all_available: bool };

  // ---------- Tool definitions ----------
  const summary = (s, q) => ({
    id: s.id, name: s.name, destination: store.destName(s.destination), type: s.type, nightly_price_usd: s.nightly_price,
    max_guests: s.max_guests, bedrooms: s.bedrooms, rating: s.rating, amenities: s.amenities, pet_friendly: s.pet_friendly,
    free_cancellation: s.free_cancel_days > 0, min_nights: s.min_nights,
    ...(q ? { total_usd: q.total_usd, nights: q.nights } : {}),
  });
  const quoteOrNull = (s, f) => { if (!f.check_in || !f.check_out) return null; try { return store.quote(s.id, f.check_in, f.check_out, f.guests || 1); } catch { return null; } };

  const tools = [
    {
      name: "search_stays",
      risk: "read-only",
      description: "Find or browse the site's cabins, cottages, hotels and B&Bs, e.g. 'find a pet-friendly cabin on the coast for next weekend'. Start here: other tools need a stay id from this. You can pass plain English in query ('hot tub near tahoe for 4 people dec 12-14 under $300 a night') and it is turned into filters, or set the filters directly: destination, type, guests, price per night, dates, pets, free cancellation and amenities. When dates are given, only stays free on every night are returned, with the total price. Returns up to 8 matches and the filters it applied. Also updates the page to show the same results. If more than one fits and nothing the person said decides between them, ask which one; don't choose for them.",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "Plain English or keywords, e.g. 'pet-friendly cabin on the coast next weekend', 'cheapest B&B hudson valley'" },
          destination: { type: "string", enum: DESTS, description: "coast = Oregon Coast, tahoe = Lake Tahoe, hudson = Hudson Valley" },
          type: { type: "string", enum: TYPES },
          guests: { type: "integer", minimum: 1, maximum: 8 },
          max_price: { type: "number", description: "Maximum price per night in USD, before fees and taxes" },
          check_in: dateProp("Check-in date"),
          check_out: dateProp("Check-out date"),
          pet_friendly: { type: "boolean" },
          free_cancellation: { type: "boolean" },
          amenities: { type: "array", items: { type: "string", enum: AMENITIES } },
          sort: { type: "string", enum: ["price", "rating"] },
        },
        additionalProperties: false,
      },
      outputSchema: returns({ count: int, filters_applied: { type: "object" }, results: list(shape(stay, stayRequired)) }),
      execute: (input) => {
        const applied = store.interpret(input);
        const list = store.search(applied);
        store.showResults(applied);
        const filters_applied = Object.fromEntries(Object.entries(applied).filter(([, v]) => v != null));
        return { count: list.length, filters_applied, results: list.slice(0, MAX_RESULTS).map((s) => summary(s, quoteOrNull(s, applied))) };
      },
    },
    {
      name: "get_stay",
      risk: "read-only",
      description: "Get full details for one stay by id: description, price per night, weekend premium, fees, sleeps, bedrooms, amenities, pet policy, minimum stay and cancellation terms. Does not check dates: use check_availability for that.",
      inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false },
      outputSchema: returns({ ...stay, description: text, weekend_premium_percent: int, cleaning_fee: int, cancellation: text }, [...stayRequired, "description", "cancellation"]),
      execute: ({ id }) => {
        const s = store.get(id);
        if (!s) throw new Error("No stay with id " + id);
        store.showStay(id);
        return { ...summary(s), description: s.description, weekend_premium_percent: Math.round(s.weekend_premium * 100), cleaning_fee_usd: s.cleaning_fee, cancellation: store.policyText(s) };
      },
    },
    {
      name: "compare_stays",
      risk: "read-only",
      description: "Compare 2 to 4 stays side by side on price, size, rating, amenities and cancellation. Pass check_in and check_out to also get each stay's total and whether it is free on those dates.",
      inputSchema: {
        type: "object",
        properties: { ids: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 4 }, check_in: dateProp("Check-in date"), check_out: dateProp("Check-out date"), guests: { type: "integer", minimum: 1, maximum: 8 } },
        required: ["ids"],
        additionalProperties: false,
      },
      outputSchema: returns({ stays: list(shape({ ...stay, cancellation: text, available: bool }, [...stayRequired, "cancellation"])) }),
      execute: ({ ids, check_in, check_out, guests }) => ({
        stays: ids.map((id) => {
          const s = store.get(id); if (!s) throw new Error("No stay with id " + id);
          const q = check_in && check_out ? store.quote(id, check_in, check_out, guests || 1) : null;
          return { ...summary(s, q), cancellation: store.policyText(s), ...(q ? { available: q.available } : {}) };
        }),
      }),
    },
    {
      name: "check_availability",
      risk: "read-only",
      description: "For one stay you already have the id of, check whether it is free on every night between check-in and check-out, and get the live total (nights, cleaning fee, taxes) and cancellation terms. Always use this before holding a room: prices and availability change with the dates. Not for searching: to find stays free on dates, use search_stays with check_in and check_out. Ask for the dates if the person didn't say.",
      inputSchema: {
        type: "object",
        properties: { id: { type: "string" }, check_in: dateProp("Check-in date"), check_out: dateProp("Check-out date"), guests: { type: "integer", minimum: 1, maximum: 8 } },
        required: ["id", "check_in", "check_out"],
        additionalProperties: false,
      },
      outputSchema: returns(quote),
      execute: ({ id, check_in, check_out, guests = 1 }) => {
        const q = store.quote(id, check_in, check_out, guests);
        store.showStay(id, { check_in, check_out, guests });
        return q;
      },
    },
    {
      name: "view_trip",
      risk: "read-only",
      description: "Show the stays currently held in the traveler's trip, with dates, guests, totals and cancellation terms.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      outputSchema: returns(trip),
      execute: () => store.trip(),
    },
    {
      name: "hold_room",
      risk: "reversible",
      description: "Hold a stay for given dates and guests in the traveler's trip. Only when the traveler asks to hold, save or book something, never to find stays or check dates. Needs an id from search_stays and dates that check_availability showed as free. A hold is not a booking: nothing is charged, the traveler sees it in their trip and can remove it. If more than one fits and nothing the person said decides between them, ask which one; don't choose for them.",
      inputSchema: {
        type: "object",
        properties: { id: { type: "string" }, check_in: dateProp("Check-in date"), check_out: dateProp("Check-out date"), guests: { type: "integer", minimum: 1, maximum: 8 } },
        required: ["id", "check_in", "check_out", "guests"],
        additionalProperties: false,
      },
      outputSchema: returns(trip),
      execute: ({ id, check_in, check_out, guests }) => { const t = store.holdRoom(id, check_in, check_out, guests); store.go("#/trip"); return t; },
    },
    {
      name: "start_checkout",
      risk: "consequential",
      description: "Take the traveler to checkout with the stays held in their trip. The traveler must approve this on the page. Pass name and email only if the traveler gave them, to fill in the form. The agent never enters payment details and never completes the booking: the traveler does that.",
      inputSchema: { type: "object", properties: { name: { type: "string", maxLength: 100 }, email: { type: "string", format: "email", maxLength: 254 } }, additionalProperties: false },
      outputSchema: done("at_checkout"),
      confirmation: ({ input }) => {
        const t = store.trip();
        if (!t.count) throw new Error("Trip is empty");
        if (!t.all_available) throw new Error("A held stay is no longer available. Check the trip.");
        return {
          title: "Go to checkout?",
          body: `An AI agent wants to take you to checkout with ${t.count} stay(s), $${t.total_usd} in total. ${input.name || input.email ? "It will fill in: " + [input.name, input.email].filter(Boolean).join(", ") + ". " : ""}You'll check your details and place the booking yourself.`,
        };
      },
      execute: (input) => {
        store.prefill(input);
        store.go("#/checkout");
        return { status: "at_checkout", message: "Checkout is open. The traveler checks or enters their details and books themselves. Nothing is booked and no confirmation has been sent." };
      },
    },
    {
      name: "get_booking_status",
      risk: "read-only",
      description: "Look up the traveler's own booking by its booking code and the last name on it (both required). Returns status, stay, dates, guests, total and free-cancellation deadline. Never returns contact details. For the traveler's own bookings only.",
      inputSchema: { type: "object", properties: { code: { type: "string", description: "Booking code, e.g. HP-48213" }, last_name: { type: "string" } }, required: ["code", "last_name"], additionalProperties: false },
      outputSchema: returns({ code: text, status: text, stay: text, check_in: text, check_out: text, nights: int, guests: int, total: int, currency: text, free_cancellation_until: textOrNull }),
      execute: ({ code, last_name }) => store.bookingStatus(code, last_name),
    },
    {
      name: "cancel_booking",
      risk: "consequential",
      description: "Cancel the traveler's own booking, found by its booking code and last name (both required). The traveler must approve on the page after seeing the refund they would get. Use only when the traveler asks to cancel. Returns the refund amount.",
      inputSchema: { type: "object", properties: { code: { type: "string" }, last_name: { type: "string" } }, required: ["code", "last_name"], additionalProperties: false },
      outputSchema: returns({ code: text, status: { type: "string", enum: ["cancelled"] }, refund: int, currency: text, refund_note: text }),
      confirmation: ({ input }) => {
        const r = store.refundFor(input.code, input.last_name);
        if (r.note === "Already cancelled") throw new Error("That booking is already cancelled");
        return {
          title: "Cancel this booking?",
          body: `An AI agent wants to cancel ${r.name}, ${store.fmt(r.check_in)} to ${store.fmt(r.check_out)}. ${r.note} You would get back $${r.refund_usd}.`,
        };
      },
      execute: ({ code, last_name }) => store.cancelBooking(code, last_name),
    },
  ];

  // REQ-20: tool results carry money as integer minor units (cents) plus a currency code.
  // The site itself works in dollars, so convert here, on the way out to the agent.
  const MONEY_KEY = /_usd$|^(unit_price|line_total|subtotal)$/;
  const toMinorUnits = (v) => {
    if (Array.isArray(v)) return v.map(toMinorUnits);
    if (!v || typeof v !== "object") return v;
    const out = {};
    let money = false;
    for (const [k, x] of Object.entries(v)) {
      if (MONEY_KEY.test(k) && typeof x === "number") { out[k.replace(/_usd$/, "")] = Math.round(x * 100); money = true; }
      else out[k] = toMinorUnits(x);
    }
    if (money) out.currency = "USD";
    return out;
  };
  const MONEY_NOTE = " Money in results is in cents with a currency code (34900 USD is $349.00).";

  tools.forEach((t) => guard.registerGuardedTool({
    ...t,
    description: ["search_stays", "get_stay", "compare_stays", "check_availability", "view_trip", "hold_room", "get_booking_status", "cancel_booking"].includes(t.name) ? t.description + MONEY_NOTE : t.description,
    execute: async (input) => toMinorUnits(await t.execute(input)),
  }));

  // ---------- Register with the browser if WebMCP is available ----------
  let registered = false;
  const target = getToolManager() ?? getModelContext();
  if (target) {
    registerWithBrowser(guard, target, { ready: store.ready }).then((names) => { registered = names.length > 0; guard.notify(); });
  }

  window.DemoTools = {
    tools: guard.tools,
    run: (name, input, source = "demo console") => guard.run(name, input, source),
    get log() { return guard.log; },
    onLog: guard.onLog,
    get webmcpAvailable() { return !!target; },
    get registered() { return registered; },
  };
})();
