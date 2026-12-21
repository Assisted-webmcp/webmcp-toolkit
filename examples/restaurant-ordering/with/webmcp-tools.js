// WebMCP tools for the demo restaurant.
//
// The rules (risk levels, confirmation, declined-stays-declined, input checks, rate limit, log)
// come from packages/guard. This file only defines the tools. The WebMCP browser API shape
// lives in guard/adapter.js, so a spec change means editing one place there.
import { createGuard } from "./guard/guard.js";
import { registerWithBrowser, getToolManager, getModelContext } from "./guard/adapter.js";
import { outputSchema } from "./guard/output.js";

(function () {
  const store = window.DemoStore;
  const PERSONAL = ["name", "email", "message", "order_number"];
  const guard = createGuard({
    // Some clients send plain text instead of an object. For search, treat it as the query.
    coerceInput: (tool, text) => (tool === "search_menu" ? { query: text } : undefined),
    // REQ-17: keep personal data out of the log.
    redact: (input) => Object.fromEntries(Object.entries(input || {}).map(([k, v]) => [k, PERSONAL.includes(k) ? "[removed]" : v])),
  });

  const CATEGORIES = ["soups", "sandwiches", "salads", "drinks", "sweets"];
  const LOCATIONS = ["riverside", "hillside", "market"];
  const object = (properties = {}, required = []) => ({ type: "object", properties, required, additionalProperties: false });
  const email = { type: "string", format: "email", maxLength: 254 };
  const orderRef = { order_number: { type: "string", maxLength: 20, description: "Order number, e.g. CL-20417" }, email: { ...email, description: "Email used on that order" } };
  const summary = (i) => ({ id: i.id, name: i.name, category: i.category, price_usd: i.price, tags: i.tags, sold_out: i.sold_out });

  // ---------- What each tool returns (REQ-10) ----------
  const text = { type: "string" };
  const int = { type: "integer" };
  const bool = { type: "boolean" };
  const list = (items) => ({ type: "array", items });
  const shape = (properties, required = Object.keys(properties)) => ({ type: "object", properties, required });
  const returns = (properties, required) => outputSchema(shape(properties, required));
  const done = (...statuses) => returns({ status: { type: "string", enum: statuses }, message: text }, ["status"]);
  const item = { id: text, name: text, category: text, price: int, currency: text, tags: list(text), sold_out: bool };
  const itemRequired = ["id", "name", "category", "price", "currency", "tags"];
  const extra = { extra: int, currency: text };
  const line = shape({ id: text, name: text, quantity: int, size: text, bread: text, addons: list(text), unit_price: int, line_total: int, currency: text }, ["id", "name", "quantity", "unit_price", "line_total", "currency"]);
  const order = { lines: list(line), items: int, subtotal: int, currency: text, order_type: text, location_id: text, location: text };

  // ---------- Tool definitions ----------
  const tools = [
    {
      name: "search_menu",
      risk: "read-only",
      description: "Find or browse menu items, e.g. 'vegetarian soup'. Start here: other tools need an item id from this. Filter by category, diet or maximum price. Returns up to 20 items and shows them on the page. If more than one fits and nothing the person said decides between them, ask which one; don't choose for them.",
      inputSchema: object({ query: { type: "string", maxLength: 100, description: "Keywords, e.g. 'lentil'" }, category: { type: "string", enum: CATEGORIES }, diet: { type: "string", enum: ["vegetarian", "vegan", "gluten-free"] }, max_price: { type: "number", description: "Maximum price in dollars" } }),
      outputSchema: returns({ count: int, results: list(shape(item, itemRequired)) }),
      execute: (input) => { const list = store.search(input); store.showResults(input); return { count: list.length, results: list.slice(0, 20).map(summary) }; },
    },
    {
      name: "get_menu_item",
      risk: "read-only",
      description: "Get one menu item by id: description, price, and the sizes, breads and add-ons it offers. Use before adding an item with choices.",
      inputSchema: object({ id: { type: "string" } }, ["id"]),
      outputSchema: returns({ ...item, description: text, sizes: list(shape({ id: text, ...extra })), breads: list(text), addons: list(shape({ id: text, ...extra })) }, [...itemRequired, "description", "sizes", "breads", "addons"]),
      execute: ({ id }) => {
        const i = store.item(id); store.go("#/item/" + id);
        return { ...summary(i), description: i.description, sizes: (i.sizes || []).map((s) => ({ id: s.id, extra_usd: s.add })), breads: i.breads || [], addons: (i.addons || []).map((a) => ({ id: a, extra_usd: store.data.addons.find((x) => x.id === a).add })) };
      },
    },
    {
      name: "find_locations",
      risk: "read-only",
      description: "Find the restaurant's locations by city, street, name or postal code, with address, hours and whether each offers pickup or delivery. It does not measure distance; if nothing matches, all locations are returned.",
      inputSchema: object({ near: { type: "string", maxLength: 100 } }),
      outputSchema: returns({ matched: bool, locations: list(shape({ id: text, name: text, address: text, postal_code: text, hours: text, pickup: bool, delivery: bool })) }),
      execute: ({ near }) => store.locations(near),
    },
    {
      name: "set_order_type",
      risk: "reversible",
      description: "Set the order to pickup or delivery at a location, when the person says. The delivery address is typed by the person at checkout, never given here. Shows the choice on the page. Ask pickup or delivery if the person didn't say.",
      inputSchema: object({ order_type: { type: "string", enum: ["pickup", "delivery"] }, location_id: { type: "string", enum: LOCATIONS } }, ["order_type"]),
      outputSchema: returns(order),
      execute: ({ order_type, location_id }) => { const o = store.setOrderType(order_type, location_id); store.go("#/order"); return o; },
    },
    {
      name: "add_to_order",
      risk: "reversible",
      description: "Add a menu item to the person's order, with its choices. Only when they ask to add or order something. Needs an id from search_menu. It never pays or places the order. If more than one fits and nothing the person said decides between them, ask which one; don't choose for them.",
      inputSchema: object({ id: { type: "string" }, quantity: { type: "integer", minimum: 1, maximum: 10 }, size: { type: "string", enum: ["cup", "bowl"] }, bread: { type: "string", enum: ["sourdough", "rye", "gluten-free"] }, addons: { type: "array", items: { type: "string", enum: ["avocado", "cheddar", "extra-bread"] }, maxItems: 3 } }, ["id"]),
      outputSchema: returns(order),
      execute: ({ id, ...choices }) => { const o = store.addItem(id, choices); store.go("#/order"); return o; },
    },
    {
      name: "view_order",
      risk: "read-only",
      description: "Show the current order: items, subtotal, pickup or delivery, and location.",
      inputSchema: object(),
      outputSchema: returns(order),
      execute: () => store.order(),
    },
    {
      name: "get_order_status",
      risk: "read-only",
      description: "Look up the person's own past order by order number and the email used (both required). Returns status and items, never names or addresses.",
      inputSchema: object(orderRef, ["order_number", "email"]),
      outputSchema: returns({ number: text, status: text, order_type: text, location: text, items: list(shape({ name: text, quantity: int })), subtotal: int, currency: text }),
      execute: ({ order_number, email }) => store.orderStatus(order_number, email),
    },
    {
      name: "reorder",
      risk: "reversible",
      description: "Add the items from the person's own past order to the current order, when they ask. Needs the order number and email (both required). It never pays or places the order.",
      inputSchema: object(orderRef, ["order_number", "email"]),
      outputSchema: returns({ ...order, added: list(text), skipped: list(text) }),
      execute: ({ order_number, email }) => { const o = store.reorder(order_number, email); store.go("#/order"); return o; },
    },
    {
      name: "start_checkout",
      risk: "consequential",
      description: "Take the person to checkout with their order. They must approve on the page. Pass name and email only if they gave them, to fill in the form. The agent never enters payment or an address, and never places the order.",
      inputSchema: object({ name: { type: "string", maxLength: 100 }, email }),
      outputSchema: done("at_checkout"),
      confirmation: ({ input }) => {
        const o = store.order();
        if (!o.items) throw new Error("The order is empty");
        return { title: "Go to checkout?", body: `An AI agent wants to take you to checkout with ${o.items} item(s), $${o.subtotal.toFixed(2)}, for ${o.order_type} at ${o.location}. ${input.name || input.email ? "It will fill in: " + [input.name, input.email].filter(Boolean).join(", ") + ". " : ""}You'll check your details and place the order yourself.` };
      },
      execute: (input) => { store.prefill(input); store.go("#/checkout"); return { status: "at_checkout", message: "Checkout is open. The person checks or enters their details and places the order. No order or confirmation has been sent." }; },
    },
    {
      name: "request_catering",
      risk: "consequential",
      description: "Send a catering request for a larger event. The person must approve on the page first. Not for ordinary food orders.",
      inputSchema: object({ name: { type: "string", minLength: 1, maxLength: 100 }, email, event_date: { type: "string", format: "date" }, guests: { type: "integer", minimum: 10, maximum: 500 }, message: { type: "string", minLength: 1, maxLength: 2000 } }, ["name", "email", "message"]),
      outputSchema: done("sent"),
      confirmation: ({ input }) => ({ title: "Send this catering request?", body: `An AI agent wants to send a catering request from ${input.name} (${input.email})${input.event_date ? " for " + input.event_date : ""}${input.guests ? ", " + input.guests + " guests" : ""}: ${input.message}` }),
      execute: (input) => { const r = store.sendCatering(input); store.go("#/catering"); return r; },
    },
    {
      name: "subscribe_newsletter",
      risk: "consequential",
      description: "Sign the person's email up for the weekly soup list, when they ask. They must approve on the page first.",
      inputSchema: object({ email }, ["email"]),
      outputSchema: done("sent"),
      confirmation: ({ input }) => ({ title: "Subscribe to the newsletter?", body: `An AI agent wants to sign up ${input.email} for the weekly soup list.` }),
      execute: ({ email }) => store.subscribe(email),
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
  const MONEY_NOTE = " Money in results is in cents with a currency code (850 USD is $8.50).";

  tools.forEach((t) => guard.registerGuardedTool({
    ...t,
    description: ["search_menu", "get_menu_item", "set_order_type", "add_to_order", "view_order", "get_order_status", "reorder"].includes(t.name) ? t.description + MONEY_NOTE : t.description,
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
