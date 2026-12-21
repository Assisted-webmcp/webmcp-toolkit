// Runs every demo tool against its site and checks the real result against the tool's outputSchema.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { validate } from "../src/validate.js";

const examples = fileURLToPath(new URL("../../../examples", import.meta.url));
const demos = readdirSync(examples).filter((d) => existsSync(`${examples}/${d}/with/webmcp-tools.js`));

// Just enough of a browser for the demo sites to load and render.
async function load(demo) {
  const element = () => ({ classList: { add() {}, remove() {} }, focus() {}, value: "" });
  const location = { hash: "" };
  const window = { addEventListener() {} };
  let scriptUrl;
  Object.assign(globalThis, {
    window, location,
    document: { get currentScript() { return { src: scriptUrl }; }, querySelector: element, querySelectorAll: () => [] },
    fetch: async (url) => ({ json: async () => JSON.parse(readFileSync(url, "utf8")) }),
  });
  for (const name of ["extras.js", "store.js"]) {
    const path = `${examples}/${demo}/shared/${name}`;
    if (!existsSync(path)) continue;
    scriptUrl = pathToFileURL(path).href;
    new Function(readFileSync(path, "utf8"))();
  }
  await window.DemoStore.ready;
  // Created without a document, the guard doesn't try to draw its confirm dialog. The tools
  // are run directly, so no dialog is needed.
  const { document } = globalThis;
  delete globalThis.document;
  await import(pathToFileURL(`${examples}/${demo}/with/webmcp-tools.js`).href);
  globalThis.document = document;
  return window;
}

const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const person = { name: "Sam Lee", email: "sam@example.com" };
const message = { ...person, message: "Hello" };
const own = { code: "JC-3157", last_name: "Rivera" };
const order = { order_number: "CL-20417", email: "jamie@example.com" };
const booking = { code: "HP-48213", last_name: "Rivera" };

// One call per tool, in an order where each has what it needs. A function sees the demo's store.
const freeSlot = (s) => { for (let n = 2; n < 60; n++) { try { const t = s.availability("cut-long", day(n), "mira").times[0]; if (t) return { date: day(n), time: t.time }; } catch { /* closed that day */ } } };
const freeStay = (s) => { for (let n = 2; n < 300; n++) { const check_in = day(n), check_out = day(n + 2); const hit = s.search({ check_in, check_out, guests: 2 })[0]; if (hit) return { id: hit.id, check_in, check_out, guests: 2 }; } };
const CALLS = {
  "hair-salon": [["list_services"], ["salon_info"], ["check_availability", (s) => ({ service_id: "cut-short", date: s.nextOpen(3) })], ["book_appointment", (s) => ({ service_id: "cut-long", ...freeSlot(s), stylist: "mira" })], ["get_appointment", own], ["reschedule_appointment", (s) => ({ ...own, ...freeSlot(s) })], ["cancel_appointment", own]],
  "ice-cream-shop": [["list_flavours"], ["find_shops"], ["send_message", message], ["request_catering", message]],
  "saas-scheduling": [["get_pricing"], ["search_docs", { query: "calendar" }], ["get_doc", (s) => ({ id: s.data.docs[0].id })], ["start_trial", { ...person, plan: "team" }], ["request_demo", person]],
  "restaurant-ordering": [["search_menu"], ["get_menu_item", { id: "soup-lentil" }], ["find_locations"], ["set_order_type", { order_type: "pickup" }], ["add_to_order", { id: "soup-lentil", size: "bowl" }], ["view_order"], ["get_order_status", order], ["reorder", order], ["start_checkout", {}], ["request_catering", message], ["subscribe_newsletter", { email: person.email }]],
  "outdoor-store": [["search_products", { query: "tent" }], ["get_product", (s) => ({ id: s.data.products[0].id })], ["get_reviews", (s) => ({ id: s.data.products.find((p) => p.customer_reviews).id })], ["compare_products", (s) => ({ ids: s.data.products.slice(0, 2).map((p) => p.id) })], ["check_store_stock", (s) => ({ id: s.data.products[0].id })], ["add_to_cart", (s) => ({ id: s.data.products[0].id, size: s.data.products[0].sizes[0] })], ["view_cart"], ["start_checkout", {}], ["manage_wishlist", (s) => ({ id: s.data.products[0].id, action: "add" })], ["take_quiz"], ["take_quiz", { answers: ["tents", "low price"] }], ["list_supplies"], ["subscribe_and_save", { id: "supply-fuel", frequency: "monthly" }], ["buy_gift_card", { amount: 2500, currency: "USD" }], ["redeem_gift_card"], ["switch_region", { region: "ca" }], ["subscribe_newsletter", { email: person.email }]],
  "travel-stays": [["search_stays", (s) => { const f = freeStay(s); return { check_in: f.check_in, check_out: f.check_out }; }], ["get_stay", (s) => ({ id: s.data.stays[0].id })], ["compare_stays", (s) => ({ ids: s.data.stays.slice(0, 2).map((x) => x.id) })], ["check_availability", freeStay], ["hold_room", freeStay], ["view_trip"], ["start_checkout", {}], ["get_booking_status", booking], ["cancel_booking", booking]],
};

for (const demo of demos) {
  test(`${demo}: every tool's result matches its outputSchema`, async () => {
    const { DemoStore: store, DemoTools } = await load(demo);
    assert.deepEqual([...new Set(CALLS[demo].map(([n]) => n))].sort(), DemoTools.tools.map((t) => t.name).sort());
    for (const [name, args = {}] of CALLS[demo]) {
      const tool = DemoTools.tools.find((t) => t.name === name);
      const result = await tool.execute(typeof args === "function" ? args(store) : args);
      assert.deepEqual(validate(tool.outputSchema, JSON.parse(JSON.stringify(result))), [], name);
    }
  });
}
