import { test } from "node:test";
import assert from "node:assert/strict";
import { createGuard } from "../src/guard.js";
import { registerWithBrowser, getToolManager, getModelContext, NL_KEY } from "../src/adapter.js";
import { outputSchema, errorResult, DECLINED, CANCELLED } from "../src/output.js";
import { validate } from "../src/validate.js";

const schema = { type: "object", properties: {}, additionalProperties: false };
const out = outputSchema({ type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] });
// Makes `api` the page's window.toolManager for one test.
const asToolManager = (t, api) => {
  const saved = globalThis.window;
  t.after(() => { globalThis.window = saved; });
  globalThis.window = { toolManager: api };
  return api;
};
const make = (options = {}) => {
  const guard = createGuard(options);
  const ran = [];
  const add = (name, risk) => guard.registerGuardedTool({ name, risk, description: "d", inputSchema: schema, outputSchema: out, confirmation: () => ({ title: "t", body: "b" }), execute: () => { ran.push(name); return { ok: true }; } });
  return { guard, ran, add };
};

test("reports only the tools the browser accepted, with hints", async () => {
  const { guard, add } = make();
  add("look", "read-only"); add("buy", "consequential");
  const seen = {};
  const mc = { registerTool: async (t) => { seen[t.name] = t.annotations; if (t.name === "look") throw new Error("no"); } };
  const warn = console.warn; console.warn = () => {};
  try { assert.deepEqual(await registerWithBrowser(guard, mc), ["buy"]); } finally { console.warn = warn; }
  assert.deepEqual(seen.buy, { readOnlyHint: false, consequentialHint: true, untrustedContentHint: false });
  assert.deepEqual(seen.look, { readOnlyHint: true, consequentialHint: false, untrustedContentHint: false });
});

test("marks tools that return other people's text", async () => {
  const { guard } = make();
  guard.registerGuardedTool({ name: "reviews", risk: "read-only", untrusted: true, description: "d", inputSchema: schema, outputSchema: out, execute: () => ({}) });
  let hints;
  await registerWithBrowser(guard, { registerTool: async (t) => (hints = t.annotations) });
  assert.equal(hints.untrustedContentHint, true);
});

test("waits for ready and tells the browser", async () => {
  const { guard, add } = make();
  add("look", "read-only");
  let release, waited, count = 0;
  const ready = new Promise((r) => (release = r));
  const done = registerWithBrowser(guard, { registerTool: async () => { count++; }, waitForToolsUntil: (p) => (waited = p) }, { ready });
  assert.equal(waited, done);
  assert.equal(count, 0);
  release();
  assert.deepEqual(await done, ["look"]);
});

test("a call cancelled during the prompt never runs", async () => {
  const controller = new AbortController();
  const { guard, ran, add } = make({ confirmUI: () => new Promise(() => {}) });
  add("buy", "consequential");
  const p = guard.run("buy", {}, "t", { signal: controller.signal });
  controller.abort();
  assert.equal((await p).status, "cancelled");
  assert.deepEqual(ran, []);
});

test("an already cancelled call never runs", async () => {
  const { guard, ran, add } = make();
  add("look", "read-only");
  assert.equal((await guard.run("look", {}, "t", { signal: AbortSignal.abort() })).status, "cancelled");
  assert.deepEqual(ran, []);
});

test("rejects names the draft does not allow", () => {
  const { add } = make();
  assert.throws(() => add("add to cart", "read-only"), /name must be/);
});

const registered = async (target) => {
  const { guard, add } = make({ confirmUI: async () => false });
  add("look", "read-only"); add("buy", "consequential");
  const seen = {};
  target.registerTool = async (t) => { seen[t.name] = t; };
  await registerWithBrowser(guard, target);
  return seen;
};

test("toolManager: nested shape with outputSchema, and no content wrapper", async (t) => {
  const seen = await registered(asToolManager(t, {}));
  assert.deepEqual(Object.keys(seen.look), ["name", "execute", NL_KEY]);
  assert.deepEqual(Object.keys(seen.look[NL_KEY]), ["description", "inputSchema", "outputSchema", "annotations"]);
  assert.equal(seen.look[NL_KEY].annotations.readOnlyHint, true);
  assert.deepEqual(await seen.look.execute({}, {}), { ok: true });
});

test("modelContext fallback: flat shape and wrapped result", async () => {
  const seen = await registered({});
  assert.deepEqual(Object.keys(seen.look), ["name", "description", "inputSchema", "outputSchema", "annotations", "execute"]);
  assert.deepEqual(await seen.look.execute({}, {}), { content: [{ type: "text", text: '{"ok":true}' }] });
});

test("failures the browser gets are allowed by outputSchema, each by one shape", async (t) => {
  const seen = await registered(asToolManager(t, {}));
  const failures = [await seen.look.execute({ extra: 1 }, {}), await seen.buy.execute({}, {}), await seen.look.execute({}, { signal: AbortSignal.abort() })];
  assert.deepEqual(failures.slice(1), [DECLINED, CANCELLED]);
  assert.ok(failures[0].error);
  for (const result of [...failures, errorResult("x"), { ok: true }]) assert.deepEqual(validate(out, result), []);
  assert.notDeepEqual(validate(out, { nonsense: 1 }), []);
});

test("waitForToolsUntil goes to the target that was used", async (t) => {
  const calls = [];
  const api = (name) => ({ registerTool: async () => {}, waitForToolsUntil: () => calls.push(name) });
  const saved = globalThis.document;
  t.after(() => { globalThis.document = saved; });
  globalThis.document = { modelContext: api("modelContext") };
  const toolManager = asToolManager(t, api("toolManager"));
  const { guard } = make();
  await registerWithBrowser(guard, undefined, { ready: Promise.resolve() });
  globalThis.window = {};
  await registerWithBrowser(guard, undefined, { ready: Promise.resolve() });
  assert.deepEqual(calls, ["toolManager", "modelContext"]);
  assert.equal(getToolManager(), null);
  assert.equal(getModelContext().registerTool, document.modelContext.registerTool);
  assert.ok(toolManager);
});
