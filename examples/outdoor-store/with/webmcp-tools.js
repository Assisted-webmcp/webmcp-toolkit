// WebMCP tools for the demo store.
//
// The rules (risk levels, confirmation, declined-stays-declined, input checks, rate limit, log)
// come from packages/guard. This file only defines the tools. The WebMCP browser API shape
// lives in guard/adapter.js, so a spec change means editing one place there.
// Check https://webmachinelearning.github.io/webmcp/ before demos.
import { createGuard } from "./guard/guard.js";
import { registerWithBrowser, getModelContext } from "./guard/adapter.js";

(function () {
  const store = window.DemoStore;
  const guard = createGuard({
    // Some clients send plain text instead of an object. For search, treat it as the query.
    coerceInput: (tool, text) => (tool === "search_products" ? { query: text } : undefined),
  });

  const MAX_RESULTS = 8;

  // ---------- Tool definitions ----------
  const summary = (p) => ({ id: p.id, name: p.name, brand: p.brand, category: p.category, price_usd: p.price, member_price_usd: p.member_price, weight_g: p.weight_g, rating: p.rating, specs: p.specs, sizes: p.sizes });

  const tools = [
    {
      name: "search_products",
      risk: "read-only",
      description: "Find or browse the store's outdoor gear, e.g. 'find a tent in Denver'. Start here: other tools need a product id from this. You can pass plain English in query ('2-person tents in denver under $400') and it is turned into filters, or set the filters directly: category, price, weight, tent capacity, sleeping-bag temperature rating and in-stock at a pickup store (seattle, denver, portland). Returns up to 8 matches with key specs and the filters it applied. Also updates the store page to show the same results. If more than one fits and nothing the person said decides between them, ask which one; don't choose for them.",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "Plain English or keywords, e.g. 'tents in denver', 'rain jacket under $200', 'lightest 20°F sleeping bag'" },
          category: { type: "string", enum: ["tents", "sleeping-bags", "sleeping-pads", "backpacks", "jackets", "footwear", "cooking"] },
          max_price: { type: "number", description: "Maximum regular price in USD" },
          max_weight_g: { type: "number", description: "Maximum weight in grams" },
          capacity: { type: "integer", description: "Exact tent capacity (people)" },
          max_temp_rating_f: { type: "number", description: "Sleeping bags rated to this temperature (°F) or colder" },
          in_stock_at: { type: "string", enum: ["seattle", "denver", "portland"], description: "Only items in stock at this pickup store" },
          sort: { type: "string", enum: ["price", "weight", "rating"] },
        },
        additionalProperties: false,
      },
      execute: (input) => {
        const applied = store.interpret(input);
        const list = store.search(applied);
        store.showResults(applied);
        const filters_applied = Object.fromEntries(Object.entries(applied).filter(([, v]) => v != null));
        return { count: list.length, filters_applied, results: list.slice(0, MAX_RESULTS).map(summary) };
      },
    },
    {
      name: "get_product",
      risk: "read-only",
      description: "Get full details for one product by id: price, member price, weight, specs, sizes, rating and description.",
      inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false },
      execute: ({ id }) => {
        const p = store.get(id);
        if (!p) throw new Error("No product with id " + id);
        store.go("#/p/" + id);
        return { ...summary(p), description: p.description };
      },
    },
    {
      name: "compare_products",
      risk: "read-only",
      description: "Compare 2 to 4 products side by side on price, weight, rating and specs.",
      inputSchema: { type: "object", properties: { ids: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 4 } }, required: ["ids"], additionalProperties: false },
      execute: ({ ids }) => ({ products: ids.map((id) => { const p = store.get(id); if (!p) throw new Error("No product with id " + id); return summary(p); }) }),
    },
    {
      name: "check_store_stock",
      risk: "read-only",
      description: "For one product you already have the id of, show stock by size at each pickup store (seattle, denver, portland) and how soon it's ready. Not for searching: to find products in stock at a store, use search_products with in_stock_at.",
      inputSchema: { type: "object", properties: { id: { type: "string" }, location: { type: "string", enum: ["seattle", "denver", "portland"] } }, required: ["id"], additionalProperties: false },
      execute: ({ id, location }) => { const s = store.stockAt(id, location); if (!s) throw new Error("No product with id " + id); return { id, stores: s }; },
    },
    {
      name: "add_to_cart",
      risk: "reversible",
      description: "Add a product in a given size to the shopper's cart. Only when the shopper asks to add or buy something, never to find products or check stock. Needs an id from search_products. The shopper sees the cart update and can remove it. If more than one fits and nothing the person said decides between them, ask which one; don't choose for them.",
      inputSchema: { type: "object", properties: { id: { type: "string" }, size: { type: "string" }, qty: { type: "integer", minimum: 1, maximum: 3 } }, required: ["id"], additionalProperties: false },
      execute: ({ id, size, qty = 1 }) => store.addToCart(id, size, qty),
    },
    {
      name: "view_cart",
      risk: "read-only",
      description: "Show what's in the shopper's cart, the subtotal and the pickup store.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => store.cart(),
    },
    {
      name: "start_checkout",
      risk: "consequential",
      description: "Take the shopper to checkout with their cart. The shopper must approve this on the page. The agent never enters payment or places the order: the shopper does that.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      confirmation: () => {
        const c = store.cart();
        if (!c.items) throw new Error("Cart is empty");
        return {
          title: "Go to checkout?",
          body: `An AI agent wants to take you to checkout with ${c.items} item(s), $${c.subtotal}, for pickup. You'll place the order yourself.`,
        };
      },
      execute: () => {
        store.go("#/checkout");
        return { status: "at_checkout", message: "Checkout is open. The shopper will place the order themselves. No order or confirmation has been sent." };
      },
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
    description: ["search_products", "get_product", "compare_products", "add_to_cart", "view_cart"].includes(t.name) ? t.description + MONEY_NOTE : t.description,
    execute: async (input) => toMinorUnits(await t.execute(input)),
  }));

  // ---------- Register with the browser if WebMCP is available ----------
  let registered = false;
  const modelContext = getModelContext();
  if (modelContext) {
    store.ready.then(() => { registered = registerWithBrowser(guard, modelContext).length > 0; guard.notify(); });
  }

  window.DemoTools = {
    tools: guard.tools,
    run: (name, input, source = "demo console") => guard.run(name, input, source),
    get log() { return guard.log; },
    onLog: guard.onLog,
    get webmcpAvailable() { return !!modelContext; },
    get registered() { return registered; },
  };
})();
