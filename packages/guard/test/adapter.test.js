import { test } from "node:test";
import assert from "node:assert/strict";
import { createGuard } from "../src/guard.js";
import { registerWithBrowser } from "../src/adapter.js";

const schema = { type: "object", properties: {}, additionalProperties: false };
const make = (options = {}) => {
  const guard = createGuard(options);
  const ran = [];
  const add = (name, risk) => guard.registerGuardedTool({ name, risk, description: "d", inputSchema: schema, confirmation: () => ({ title: "t", body: "b" }), execute: () => { ran.push(name); return { ok: true }; } });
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
  guard.registerGuardedTool({ name: "reviews", risk: "read-only", untrusted: true, description: "d", inputSchema: schema, execute: () => ({}) });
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
