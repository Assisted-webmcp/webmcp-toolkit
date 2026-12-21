// WebMCP tools for the demo ice cream shop. There is deliberately no ordering tool: the shop doesn't sell online.
import { createGuard } from "./guard/guard.js";
import { registerWithBrowser, getToolManager, getModelContext } from "./guard/adapter.js";
import { outputSchema } from "./guard/output.js";

(function () {
  const store = window.DemoStore;
  // REQ-17: names, emails and messages stay out of the log.
  const guard = createGuard({ redact: (input) => Object.fromEntries(Object.entries(input || {}).map(([k, v]) => [k, ["name", "email", "message"].includes(k) ? "[removed]" : v])) });
  const object = (properties = {}, required = []) => ({ type: "object", properties, required, additionalProperties: false });
  const contact = { name: { type: "string", minLength: 1, maxLength: 100 }, email: { type: "string", format: "email", maxLength: 254 }, message: { type: "string", minLength: 1, maxLength: 2000 } };

  // ---------- What each tool returns (REQ-10) ----------
  const text = { type: "string" };
  const int = { type: "integer" };
  const list = (items) => ({ type: "array", items });
  const shape = (properties, required = Object.keys(properties)) => ({ type: "object", properties, required });
  const returns = (properties, required) => outputSchema(shape(properties, required));
  const done = (...statuses) => returns({ status: { type: "string", enum: statuses }, message: text }, ["status"]);

  const tools = [
    {
      name: "list_flavours",
      risk: "read-only",
      description: "Today's ice cream flavours, by diet or shop, with counter prices. Browsing only: the shop does not take orders online. Money is in cents with a currency code (450 USD is $4.50).",
      inputSchema: object({ diet: { type: "string", enum: ["vegan", "gluten-free"] }, location_id: { type: "string", enum: ["harbor", "oldtown"] } }),
      outputSchema: returns({ flavours: list(shape({ name: text, tags: list(text), shops: list(text) })), counter_prices: list(shape({ name: text, price: int, currency: text })), ordering: text }),
      execute: (input) => {
        const flavours = store.flavours(input); store.show("#/", input);
        return { flavours: flavours.map((f) => ({ name: f.name, tags: f.tags, shops: f.at })), counter_prices: store.prices().map((p) => ({ name: p.name, price: Math.round(p.price * 100), currency: "USD" })), ordering: "In person only." };
      },
    },
    {
      name: "find_shops",
      risk: "read-only",
      description: "The shops' addresses, opening hours and phone numbers.",
      inputSchema: object(),
      outputSchema: returns({ shops: list(shape({ id: text, name: text, address: text, hours: text, phone: text })) }),
      execute: () => { store.show("#/visit"); return { shops: store.locations() }; },
    },
    {
      name: "send_message",
      risk: "consequential",
      description: "Send the person's message to the shop through its contact form, when they ask. They approve on the page first.",
      inputSchema: object(contact, ["name", "email", "message"]),
      outputSchema: done("sent"),
      confirmation: ({ input }) => ({ title: "Send this message?", body: `An AI agent wants to send this from ${input.name} (${input.email}): ${input.message}` }),
      execute: (input) => { store.show("#/contact"); return store.message(input); },
    },
    {
      name: "request_catering",
      risk: "consequential",
      description: "Ask about a scoop cart for an event. The person approves on the page first. Not for buying ice cream.",
      inputSchema: object({ ...contact, event_date: { type: "string", format: "date" }, guests: { type: "integer", minimum: 20, maximum: 500 } }, ["name", "email", "message"]),
      outputSchema: done("sent"),
      confirmation: ({ input }) => ({ title: "Send this catering request?", body: `An AI agent wants to send a catering request from ${input.name} (${input.email})${input.event_date ? " for " + input.event_date : ""}${input.guests ? ", " + input.guests + " guests" : ""}: ${input.message}` }),
      execute: (input) => { store.show("#/catering"); return store.catering(input); },
    },
  ];
  tools.forEach((t) => guard.registerGuardedTool(t));

  let registered = false;
  const target = getToolManager() ?? getModelContext();
  if (target) registerWithBrowser(guard, target, { ready: store.ready }).then((names) => { registered = names.length > 0; guard.notify(); });

  window.DemoTools = {
    tools: guard.tools,
    run: (n, input, source = "demo console") => guard.run(n, input, source),
    get log() { return guard.log; },
    onLog: guard.onLog,
    get webmcpAvailable() { return !!target; },
    get registered() { return registered; },
  };
})();
