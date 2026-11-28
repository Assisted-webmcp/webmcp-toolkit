// WebMCP tools for the demo store.
//
// The WebMCP spec is a Community Group draft and still changes often. Everything that
// depends on its exact API shape is in the "Spec adapter" section below, so a spec change
// means editing one place. Check https://webmachinelearning.github.io/webmcp/ before demos.
(function () {
  const store = window.DemoStore;
  const log = [];
  const listeners = [];

  // ---------- Rules ----------
  // Risk decides what happens when a tool is called:
  //   read-only     -> runs straight away
  //   reversible    -> runs, and the page shows the change
  //   consequential -> pauses for the shopper to approve on the page
  const RULES = {
    "read-only": "Read-only: allowed",
    reversible: "Reversible: allowed, shown on page",
    consequential: "Consequential: shopper must confirm",
  };
  const MAX_RESULTS = 8;

  // ---------- Tool definitions ----------
  const summary = (p) => ({ id: p.id, name: p.name, brand: p.brand, category: p.category, price_usd: p.price, member_price_usd: p.member_price, weight_g: p.weight_g, rating: p.rating, specs: p.specs, sizes: p.sizes });

  const tools = [
    {
      name: "search_products",
      risk: "read-only",
      description: "Find or browse the store's outdoor gear, e.g. 'find a tent in Denver'. Start here: other tools need a product id from this. You can pass plain English in query ('2-person tents in denver under $400') and it is turned into filters, or set the filters directly: category, price, weight, tent capacity, sleeping-bag temperature rating and in-stock at a pickup store (seattle, denver, portland). Returns up to 8 matches with key specs and the filters it applied. Also updates the store page to show the same results.",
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
      description: "Add a product in a given size to the shopper's cart. Only when the shopper asks to add or buy something, never to find products or check stock. Needs an id from search_products. The shopper sees the cart update and can remove it.",
      inputSchema: { type: "object", properties: { id: { type: "string" }, size: { type: "string" }, qty: { type: "integer", minimum: 1, maximum: 3 } }, required: ["id", "size"], additionalProperties: false },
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
      execute: async (_input, ctx) => {
        const c = store.cart();
        if (!c.items) throw new Error("Cart is empty");
        const ok = await ctx.confirm({
          title: "Go to checkout?",
          body: `An AI agent wants to take you to checkout with ${c.items} item(s), $${c.subtotal}, for pickup. You'll place the order yourself.`,
        });
        if (!ok) return { status: "declined", message: "The shopper declined. Do not retry unless they ask." };
        store.go("#/checkout");
        return { status: "at_checkout", message: "Checkout is open. The shopper will place the order themselves." };
      },
    },
  ];

  // ---------- Confirmation prompt (shown on the page) ----------
  function confirmOnPage({ title, body }) {
    return new Promise((resolve) => {
      const wrap = document.createElement("div");
      wrap.className = "confirm-backdrop";
      wrap.innerHTML = `<div class="confirm" role="dialog" aria-modal="true" aria-labelledby="cTitle">
        <div class="who">Request from an AI agent</div><h2 id="cTitle"></h2><p id="cBody"></p>
        <div class="actions"><button class="btn secondary" id="cNo">Decline</button><button class="btn" id="cYes">Approve</button></div></div>`;
      wrap.querySelector("#cTitle").textContent = title;
      wrap.querySelector("#cBody").textContent = body;
      document.body.appendChild(wrap);
      const done = (v) => { wrap.remove(); resolve(v); };
      wrap.querySelector("#cYes").onclick = () => done(true);
      wrap.querySelector("#cNo").onclick = () => done(false);
      wrap.querySelector("#cYes").focus();
    });
  }

  // ---------- Run a tool: rules + log, shared by the browser agent and the demo console ----------
  async function run(name, input = {}, source = "demo console", client) {
    const tool = tools.find((t) => t.name === name);
    if (!tool) throw new Error("Unknown tool " + name);
    // Some clients send plain text instead of a JSON object. Accept JSON text, and for search treat other text as the query.
    if (typeof input === "string") {
      try { input = JSON.parse(input); } catch { if (name === "search_products") input = { query: input }; else throw new Error(`${name} needs a JSON object, e.g. ${JSON.stringify(Object.fromEntries((tool.inputSchema.required || []).map((k) => [k, "…"])))}`); }
    }
    if (input == null) input = {};
    const entry = { time: new Date().toLocaleTimeString(), tool: name, input, source, rule: RULES[tool.risk], outcome: "running" };
    log.unshift(entry); notify();
    const ctx = {
      confirm: async (msg) => {
        entry.outcome = "waiting for shopper"; notify();
        // If the browser offers a way to hand control to the user, use it (name per the WebMCP explainer).
        const ask = () => confirmOnPage(msg);
        const ok = client && typeof client.requestUserInteraction === "function" ? await client.requestUserInteraction(ask) : await ask();
        entry.approval = ok ? "approved" : "declined"; notify();
        return ok;
      },
    };
    try {
      const result = await tool.execute(input, ctx);
      entry.outcome = result && result.status === "declined" ? "declined" : "ok";
      entry.result = result; notify();
      return result;
    } catch (e) {
      entry.outcome = "error"; entry.result = { error: e.message }; notify();
      throw e;
    }
  }
  function notify() { listeners.forEach((fn) => fn(log)); }

  // ---------- Spec adapter: register with the browser if WebMCP is available ----------
  const modelContext = navigator.modelContext || document.modelContext || null;
  const asToolResult = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj) }] });
  let registered = false;
  if (modelContext && typeof modelContext.registerTool === "function") {
    store.ready.then(() => {
      for (const t of tools) {
        try {
          modelContext.registerTool({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
            annotations: { readOnlyHint: t.risk === "read-only" },
            execute: async (input, client) => {
              try { return asToolResult(await run(t.name, input, "browser agent", client)); }
              catch (e) { return asToolResult({ error: e.message }); }
            },
          });
        } catch (e) { console.warn("WebMCP registerTool failed for", t.name, e); }
      }
      registered = true; notify();
    });
  }

  window.DemoTools = {
    tools,
    run,
    get log() { return log; },
    onLog: (fn) => listeners.push(fn),
    get webmcpAvailable() { return !!modelContext; },
    get registered() { return registered; },
  };
})();
