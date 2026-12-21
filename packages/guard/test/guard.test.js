import { test } from "node:test";
import assert from "node:assert/strict";
import { createGuard } from "../src/guard.js";
import { validate } from "../src/validate.js";
import { outputSchema } from "../src/output.js";

const schema = (props = {}, extra = {}) => ({ type: "object", properties: props, additionalProperties: false, ...extra });
const base = (over = {}) => ({ name: "t", description: "d", risk: "read-only", inputSchema: schema(), outputSchema: outputSchema({ type: "object", required: ["ok"] }), execute: () => ({ ok: true }), ...over });
const checkout = (over = {}) => base({ name: "go", risk: "consequential", confirmation: () => ({ title: "Go?", body: "Really?" }), ...over });

test("registration requires risk, description, strict schema (REQ-2, REQ-10, REQ-11)", () => {
  const g = createGuard();
  assert.throws(() => g.registerGuardedTool(base({ risk: undefined })), /risk must be one of/);
  assert.throws(() => g.registerGuardedTool(base({ description: "" })), /description/);
  assert.throws(() => g.registerGuardedTool(base({ inputSchema: { type: "object", properties: {} } })), /additionalProperties: false/);
});

test("registration requires an outputSchema that allows {error} (REQ-10)", () => {
  const g = createGuard();
  assert.throws(() => g.registerGuardedTool(base({ outputSchema: undefined })), /outputSchema must be an object schema/);
  assert.throws(() => g.registerGuardedTool(base({ outputSchema: { type: "object", required: ["ok"] } })), /must allow the \{error\}/);
});

test("consequential tools need a confirmation function (REQ-3)", () => {
  const g = createGuard();
  assert.throws(() => g.registerGuardedTool(base({ risk: "consequential" })), /confirmation/);
});

test("duplicate names are rejected", () => {
  const g = createGuard();
  g.registerGuardedTool(base());
  assert.throws(() => g.registerGuardedTool(base()), /already registered/);
});

test("read-only and reversible tools run without a prompt", async () => {
  let asked = 0;
  const g = createGuard({ confirmUI: async () => { asked++; return true; } });
  g.registerGuardedTool(base());
  g.registerGuardedTool(base({ name: "r", risk: "reversible" }));
  assert.deepEqual(await g.run("t", {}), { ok: true });
  assert.deepEqual(await g.run("r", {}), { ok: true });
  assert.equal(asked, 0);
});

test("consequential tool runs only after approval", async () => {
  let ran = 0;
  const g = createGuard({ confirmUI: async (m) => { assert.equal(m.title, "Go?"); return true; } });
  g.registerGuardedTool(checkout({ execute: () => { ran++; return { status: "at_checkout" }; } }));
  assert.deepEqual(await g.run("go", {}), { status: "at_checkout" });
  assert.equal(ran, 1);
  assert.equal(g.log[0].approval, "approved");
});

test("declined action never runs and says do not retry (REQ-5)", async () => {
  let ran = 0;
  const g = createGuard({ confirmUI: async () => false });
  g.registerGuardedTool(checkout({ execute: () => { ran++; return {}; } }));
  const r = await g.run("go", {});
  assert.equal(r.status, "declined");
  assert.match(r.message, /Do not retry/);
  assert.equal(ran, 0);
  assert.equal(g.log[0].outcome, "declined");
});

test("uses the browser's requestUserInteraction when offered (REQ-3)", async () => {
  let used = false;
  const g = createGuard({ confirmUI: async () => true });
  g.registerGuardedTool(checkout());
  await g.run("go", {}, "browser agent", { requestUserInteraction: async (fn) => { used = true; return fn(); } });
  assert.equal(used, true);
});

test("no confirmation prompt available means the action does not run", async () => {
  const g = createGuard({ confirmUI: null });
  let ran = 0;
  g.registerGuardedTool(checkout({ execute: () => { ran++; return {}; } }));
  await assert.rejects(() => g.run("go", {}), /No confirmation prompt/);
  assert.equal(ran, 0);
});

test("inputs are validated with short messages (REQ-11, REQ-14)", async () => {
  const g = createGuard();
  g.registerGuardedTool(base({ inputSchema: schema({ size: { type: "string", enum: ["S", "M"] }, qty: { type: "integer", minimum: 1, maximum: 3 } }, { required: ["size"] }) }));
  await assert.rejects(() => g.run("t", { size: "XL" }), /input.size must be one of: S, M/);
  await assert.rejects(() => g.run("t", {}), /input.size is required/);
  await assert.rejects(() => g.run("t", { size: "S", qty: 9 }), /at most 3/);
  await assert.rejects(() => g.run("t", { size: "S", extra: 1 }), /not a known field/);
});

test("JSON text input is accepted; bad text is a clear error", async () => {
  const g = createGuard();
  g.registerGuardedTool(base({ inputSchema: schema({ a: { type: "number" } }) }));
  assert.deepEqual(await g.run("t", '{"a":1}'), { ok: true });
  await assert.rejects(() => g.run("t", "nope"), /needs a JSON object/);
});

test("errors are shaped, not thrown, for the browser (REQ-14)", async () => {
  const g = createGuard();
  g.registerGuardedTool(base({ execute: () => { throw new Error("Cart is empty"); } }));
  assert.deepEqual(await g.run("t", {}, "browser agent", undefined, { shapeErrors: true }), { error: "Cart is empty" });
  assert.deepEqual(await g.run("nope", {}, "x", undefined, { shapeErrors: true }), { error: "Unknown tool nope. Available: t" });
});

test("rate limit applies per minute (REQ-12)", async () => {
  let t = 0;
  const g = createGuard({ maxCallsPerMinute: 2, now: () => t });
  g.registerGuardedTool(base());
  await g.run("t", {}); await g.run("t", {});
  await assert.rejects(() => g.run("t", {}), /Too many calls/);
  t = 61_000;
  assert.deepEqual(await g.run("t", {}), { ok: true });
});

test("log records tool, rule, outcome and redacted input (REQ-6, REQ-17)", async () => {
  const g = createGuard({ redact: (i) => ({ ...i, email: "[removed]" }) });
  g.registerGuardedTool(base({ inputSchema: schema({ email: { type: "string" } }) }));
  const seen = [];
  g.onLog((l) => seen.push(l.length));
  await g.run("t", { email: "a@b.co" }, "demo console");
  const e = g.log[0];
  assert.equal(e.tool, "t");
  assert.equal(e.source, "demo console");
  assert.equal(e.rule, "Read-only: allowed");
  assert.equal(e.outcome, "ok");
  assert.deepEqual(e.input, { email: "[removed]" });
  assert.ok(seen.length >= 1);
});

test("validate handles arrays and nested types", () => {
  const s = { type: "array", items: { type: "string" }, minItems: 2, maxItems: 3 };
  assert.deepEqual(validate(s, ["a"]), ["input needs at least 2 items"]);
  assert.deepEqual(validate(s, ["a", 1]), ["input[1] must be text"]);
  assert.deepEqual(validate(s, ["a", "b"]), []);
});

test("coerceInput can turn plain text into an input object", async () => {
  const g = createGuard({ coerceInput: (tool, text) => (tool === "t" ? { q: text } : undefined) });
  g.registerGuardedTool(base({ inputSchema: schema({ q: { type: "string" } }), execute: (i) => i }));
  g.registerGuardedTool(base({ name: "u" }));
  assert.deepEqual(await g.run("t", "tents"), { q: "tents" });
  await assert.rejects(() => g.run("u", "tents"), /needs a JSON object/);
});

test("text length, pattern and format are enforced (REQ-11)", () => {
  assert.deepEqual(validate({ type: "string", maxLength: 3 }, "abcd"), ["input allows at most 3 characters"]);
  assert.deepEqual(validate({ type: "string", maxLength: 2 }, "\u{1F3D5}\u{1F3D5}"), []);
  assert.deepEqual(validate({ type: "string", minLength: 2 }, "a"), ["input needs at least 2 characters"]);
  assert.deepEqual(validate({ type: "string", pattern: "^HP-\\d+$" }, "XX-1"), ["input is not in the expected format"]);
  assert.deepEqual(validate({ type: "string", pattern: "^HP-\\d+$" }, "HP-1"), []);
  assert.deepEqual(validate({ type: "string", format: "email" }, "nope"), ["input must be an email address"]);
  assert.deepEqual(validate({ type: "string", format: "email" }, "a@example.com"), []);
  assert.deepEqual(validate({ type: "string", format: "date" }, "2026-02-30"), ["input must be a date like 2026-01-31"]);
  assert.deepEqual(validate({ type: "string", format: "date" }, "2026-02-28"), []);
});
