import { test } from "node:test";
import assert from "node:assert/strict";
import { createApprovals, hashInput } from "../src/approvals.js";

const secret = "x".repeat(40);
const mk = (o = {}) => { let t = 1_000_000; const clock = { advance: (ms) => (t += ms) }; return { a: createApprovals({ secret, now: () => t, ...o }), clock }; };
const ctx = { tool: "start_checkout", input: { cart: { a: 1 } }, session: "s1" };

test("a fresh token works once", () => {
  const { a } = mk(); const { token } = a.issue(ctx);
  assert.deepEqual(a.consume(token, ctx), { ok: true });
  assert.match(a.consume(token, ctx).reason, /already used/);
});
test("missing and tampered tokens fail", () => {
  const { a } = mk(); const { token } = a.issue(ctx);
  assert.match(a.consume(undefined, ctx).reason, /missing/);
  assert.match(a.consume(token.slice(0, -2) + "xx", ctx).reason, /invalid/);
  assert.match(a.consume("garbage.garbage", ctx).reason, /invalid/);
});
test("expired tokens fail", () => {
  const { a, clock } = mk({ ttlMs: 1000 }); const { token } = a.issue(ctx); clock.advance(1001);
  assert.match(a.consume(token, ctx).reason, /expired/);
});
test("token is bound to tool, input and session", () => {
  const { a } = mk(); const { token } = a.issue(ctx);
  assert.match(a.consume(token, { ...ctx, tool: "cancel_order" }).reason, /different action/);
  assert.match(a.consume(token, { ...ctx, session: "s2" }).reason, /different session/);
  assert.match(a.consume(token, { ...ctx, input: { cart: { a: 2 } } }).reason, /does not match/);
});
test("a token signed with another secret fails", () => {
  const { token } = createApprovals({ secret: "y".repeat(40) }).issue(ctx);
  assert.match(mk().a.consume(token, ctx).reason, /invalid/);
});
test("input key order does not matter", () => assert.equal(hashInput({ a: 1, b: { c: 2, d: 3 } }), hashInput({ b: { d: 3, c: 2 }, a: 1 })));
test("short secrets are refused", () => assert.throws(() => createApprovals({ secret: "short" }), /32 bytes/));
