// WebMCP tools for the demo salon. Rules, confirmation, log and browser registration come from packages/guard.
import { createGuard } from "./guard/guard.js";
import { registerWithBrowser, getToolManager, getModelContext } from "./guard/adapter.js";
import { outputSchema } from "./guard/output.js";

(function () {
  const store = window.DemoStore;
  // REQ-17: booking codes and last names stay out of the log.
  const guard = createGuard({ redact: (input) => Object.fromEntries(Object.entries(input || {}).map(([k, v]) => [k, ["code", "first_name", "last_name", "phone"].includes(k) ? "[removed]" : v])) });

  const SERVICES = ["cut-short", "cut-long", "colour-root", "colour-full", "blowdry", "beard"];
  const STYLISTS = ["any", "ana", "ben", "mira"];
  const object = (properties = {}, required = []) => ({ type: "object", properties, required, additionalProperties: false });
  const service = { type: "string", enum: SERVICES };
  const date = { type: "string", format: "date", description: "YYYY-MM-DD" };
  const time = { type: "string", pattern: "^\\d{2}:00$", description: "Start time, e.g. 14:00" };
  const ref = { code: { type: "string", maxLength: 20, description: "Booking code, e.g. JC-3157" }, last_name: { type: "string", maxLength: 100 } };
  const name = (id) => store.services().find((s) => s.id === id).name;

  // ---------- What each tool returns (REQ-10) ----------
  const text = { type: "string" };
  const int = { type: "integer" };
  const list = (items) => ({ type: "array", items });
  const shape = (properties, required = Object.keys(properties)) => ({ type: "object", properties, required });
  const returns = (properties, required) => outputSchema(shape(properties, required));
  const done = (...statuses) => returns({ status: { type: "string", enum: statuses }, message: text }, ["status"]);

  const tools = [
    {
      name: "list_services",
      risk: "read-only",
      description: "List the salon's services with prices and how long they take. If more than one fits what the person asked for, ask which one. Money is in cents with a currency code (4500 USD is $45.00).",
      inputSchema: object(),
      outputSchema: returns({ services: list(shape({ id: text, name: text, minutes: int, price: int, currency: text })) }),
      execute: () => ({ services: store.services().map((s) => ({ id: s.id, name: s.name, minutes: s.minutes, price: s.price * 100, currency: "USD" })) }),
    },
    {
      name: "salon_info",
      risk: "read-only",
      description: "The salon's address, opening hours and phone number.",
      inputSchema: object(),
      outputSchema: returns({ address: text, hours: text, phone: text }),
      execute: () => { const { address, hours, phone } = store.salon(); return { address, hours, phone }; },
    },
    {
      name: "check_availability",
      risk: "read-only",
      description: "Free start times for one service on one date, and which stylists are free at each. Books and holds nothing. Closed Sundays and Mondays. Ask which service and date if the person didn't say.",
      inputSchema: object({ service_id: service, date, stylist: { type: "string", enum: STYLISTS } }, ["service_id", "date"]),
      outputSchema: returns({ service: text, date: text, times: list(shape({ time: text, stylists: list(text) })) }),
      execute: ({ service_id, date, stylist }) => { const r = store.availability(service_id, date, stylist); store.show("#/book"); return r; },
    },
    {
      name: "book_appointment",
      risk: "consequential",
      description: "Start booking a time the person chose. After they approve, the details form opens; pass first_name, last_name and phone only if they gave them, never invented. They check the form and confirm. Ask which time and stylist they want ('any' only if they don't mind).",
      inputSchema: object({ service_id: service, date, time, stylist: { type: "string", enum: STYLISTS }, first_name: { type: "string", maxLength: 100 }, last_name: { type: "string", maxLength: 100 }, phone: { type: "string", maxLength: 30 } }, ["service_id", "date", "time", "stylist"]),
      outputSchema: done("awaiting_confirmation"),
      confirmation: ({ input }) => ({ title: "Start this booking?", body: `An AI agent wants to start booking ${name(input.service_id)} on ${input.date} at ${input.time}${input.stylist === "any" ? "" : " with " + input.stylist}.${[input.first_name, input.last_name, input.phone].some(Boolean) ? " It will fill in: " + [input.first_name, input.last_name, input.phone].filter(Boolean).join(", ") + "." : ""} You check your details and confirm.` }),
      execute: ({ service_id, date, time, stylist, ...details }) => { store.draft(service_id, date, time, stylist, details); return { status: "awaiting_confirmation", message: "Not booked yet. The person must check or complete their details on the page and confirm." }; },
    },
    {
      name: "get_appointment",
      risk: "read-only",
      description: "Look up the person's own appointment by booking code and last name (both required).",
      inputSchema: object(ref, ["code", "last_name"]),
      outputSchema: returns({ code: text, status: text, service: text, date: text, time: text, stylist: text }),
      execute: ({ code, last_name }) => store.appointment(code, last_name),
    },
    {
      name: "reschedule_appointment",
      risk: "consequential",
      description: "Move the person's own appointment to a new date and time they chose, with the same stylist. They approve on the page first. Use check_availability to find free times. Ask which new date and time if the person didn't say.",
      inputSchema: object({ ...ref, date, time }, ["code", "last_name", "date", "time"]),
      outputSchema: returns({ code: text, status: text, service: text, date: text, time: text, stylist: text }),
      confirmation: ({ input }) => { const m = store.checkMove(input.code, input.last_name, input.date, input.time); return { title: "Move this appointment?", body: `An AI agent wants to move your ${m.from.service} from ${m.from.date} at ${m.from.time} to ${m.to.date} at ${m.to.time}.` }; },
      execute: ({ code, last_name, date, time }) => { const r = store.reschedule(code, last_name, date, time); store.showAppointment(code, last_name); return r; },
    },
    {
      name: "cancel_appointment",
      risk: "consequential",
      description: "Cancel the person's own appointment, only when they ask. They approve on the page first.",
      inputSchema: object(ref, ["code", "last_name"]),
      outputSchema: returns({ code: text, status: text, service: text, date: text, time: text, stylist: text }),
      confirmation: ({ input }) => { const a = store.checkCancel(input.code, input.last_name); return { title: "Cancel this appointment?", body: `An AI agent wants to cancel your ${a.service} with ${a.stylist} on ${a.date} at ${a.time}.` }; },
      execute: ({ code, last_name }) => { const r = store.cancel(code, last_name); store.showAppointment(code, last_name); return r; },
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
