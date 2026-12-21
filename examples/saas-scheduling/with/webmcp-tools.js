// WebMCP tools for the demo SaaS site. Passwords are never tool inputs (REQ-18).
import { createGuard } from "./guard/guard.js";
import { registerWithBrowser, getToolManager, getModelContext } from "./guard/adapter.js";
import { outputSchema } from "./guard/output.js";

(function () {
  const store = window.DemoStore;
  // REQ-17: names and emails stay out of the log.
  const guard = createGuard({ redact: (input) => Object.fromEntries(Object.entries(input || {}).map(([k, v]) => [k, ["name", "email"].includes(k) ? "[removed]" : v])) });
  const object = (properties = {}, required = []) => ({ type: "object", properties, required, additionalProperties: false });
  const person = { name: { type: "string", minLength: 1, maxLength: 100 }, email: { type: "string", format: "email", maxLength: 254 } };

  // ---------- What each tool returns (REQ-10) ----------
  const text = { type: "string" };
  const int = { type: "integer" };
  const list = (items) => ({ type: "array", items });
  const shape = (properties, required = Object.keys(properties)) => ({ type: "object", properties, required });
  const returns = (properties, required) => outputSchema(shape(properties, required));
  const done = (...statuses) => returns({ status: { type: "string", enum: statuses }, message: text }, ["status"]);

  const tools = [
    {
      name: "get_pricing",
      risk: "read-only",
      description: "The plans with prices and features. Money is in cents with a currency code (1200 USD is $12.00).",
      inputSchema: object(),
      outputSchema: returns({ plans: list(shape({ id: text, name: text, price: int, currency: text, per: text, features: list(text) })) }),
      execute: () => { store.show("#/pricing"); return { plans: store.plans().map((p) => ({ id: p.id, name: p.name, price: p.price * 100, currency: "USD", per: p.per, features: p.features })) }; },
    },
    {
      name: "search_docs",
      risk: "read-only",
      description: "Search the help articles by keywords. Returns titles and ids; use get_doc to read one.",
      inputSchema: object({ query: { type: "string", maxLength: 100 } }, ["query"]),
      outputSchema: returns({ results: list(shape({ id: text, title: text })) }),
      execute: ({ query }) => { store.showDocs(query); return { results: store.searchDocs(query).map((d) => ({ id: d.id, title: d.title })) }; },
    },
    {
      name: "get_doc",
      risk: "read-only",
      description: "Read one help article by id.",
      inputSchema: object({ id: { type: "string" } }, ["id"]),
      outputSchema: returns({ id: text, title: text, body: text }),
      execute: ({ id }) => { const d = store.doc(id); store.show("#/docs/" + id); return d; },
    },
    {
      name: "start_trial",
      risk: "consequential",
      description: "Fill in the free trial form with the person's details after they approve. Ask which plan they want. They set a password and create the account themselves; never ask for a password.",
      inputSchema: object({ ...person, plan: { type: "string", enum: ["team", "business"] } }, ["name", "email", "plan"]),
      outputSchema: done("awaiting_password"),
      confirmation: ({ input }) => ({ title: "Fill in the trial form?", body: `An AI agent wants to start a ${input.plan} trial for ${input.name} (${input.email}). You set a password and create the account.` }),
      execute: (input) => { store.startTrial(input); return { status: "awaiting_password", message: "The form is filled in. No account exists until the person sets a password and confirms." }; },
    },
    {
      name: "request_demo",
      risk: "consequential",
      description: "Ask for a product demo, when the person wants one. They approve on the page first.",
      inputSchema: object({ ...person, company: { type: "string", maxLength: 200 } }, ["name", "email"]),
      outputSchema: done("sent"),
      confirmation: ({ input }) => ({ title: "Request a demo?", body: `An AI agent wants to request a demo for ${input.name} (${input.email})${input.company ? " at " + input.company : ""}.` }),
      execute: (input) => { store.show("#/demo"); return store.requestDemo(input); },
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
