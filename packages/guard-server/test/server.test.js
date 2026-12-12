import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createGuardServer } from "../src/server.js";

let server, base, session;
const call = async (method, path, { body, headers = {} } = {}) => {
  const r = await fetch(base + path, { method, headers: { "content-type": "application/json", "x-session": session, ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json() };
};
const approve = async (input) => (await call("POST", "/approvals", { body: { tool: "start_checkout", input } })).json.token;

before(async () => {
  server = createGuardServer({ secret: "z".repeat(40) });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  session = (await (await fetch(base + "/session", { method: "POST" })).json()).session;
});
after(() => server.close());

test("requests without a session are refused", async () => {
  assert.equal((await fetch(base + "/cart")).status, 401);
});
test("adding to the cart needs no token", async () => {
  const r = await call("POST", "/cart/items", { body: { sku: "camp-mug", quantity: 2 } });
  assert.equal(r.status, 200); assert.equal(r.json.total, 2800);
});
test("bad cart input gets a clear error", async () => {
  assert.match((await call("POST", "/cart/items", { body: { sku: "nope" } })).json.error, /sku must be one of/);
  assert.match((await call("POST", "/cart/items", { body: { sku: "camp-mug", quantity: 9 } })).json.error, /1 to 5/);
});
test("checkout without a token is refused", async () => {
  const r = await call("POST", "/cart/checkout", { body: {} });
  assert.equal(r.status, 403); assert.equal(r.json.status, "approval_required");
});
test("checkout with a matching token opens checkout, once", async () => {
  const cart = (await call("GET", "/cart")).json;
  const token = await approve({ cart: Object.fromEntries(cart.items.map((i) => [i.sku, i.quantity])) });
  const ok = await call("POST", "/cart/checkout", { body: {}, headers: { "x-approval-token": token } });
  assert.equal(ok.status, 200); assert.equal(ok.json.status, "at_checkout");
  const again = await call("POST", "/cart/checkout", { body: {}, headers: { "x-approval-token": token } });
  assert.equal(again.status, 403); assert.match(again.json.error, /already used/);
});
test("approval for one cart does not cover a changed cart", async () => {
  const token = await approve({ cart: { "camp-mug": 2 } });
  await call("POST", "/cart/items", { body: { sku: "trail-socks" } });
  const r = await call("POST", "/cart/checkout", { body: {}, headers: { "x-approval-token": token } });
  assert.equal(r.status, 403); assert.match(r.json.error, /does not match/);
});
test("a token from another session is refused", async () => {
  const other = (await (await fetch(base + "/session", { method: "POST" })).json()).session;
  await fetch(base + "/cart/items", { method: "POST", headers: { "x-session": other, "content-type": "application/json" }, body: JSON.stringify({ sku: "camp-mug" }) });
  const token = await approve({ cart: { "camp-mug": 1 } });
  const r = await fetch(base + "/cart/checkout", { method: "POST", headers: { "x-session": other, "x-approval-token": token, "content-type": "application/json" }, body: "{}" });
  assert.equal(r.status, 403);
});
test("empty cart and oversized bodies", async () => {
  const fresh = (await (await fetch(base + "/session", { method: "POST" })).json()).session;
  const r = await fetch(base + "/cart/checkout", { method: "POST", headers: { "x-session": fresh, "content-type": "application/json" }, body: "{}" });
  assert.equal(r.status, 409);
  const big = await fetch(base + "/cart/items", { method: "POST", headers: { "x-session": fresh, "content-type": "application/json" }, body: JSON.stringify({ sku: "x".repeat(20_000) }) });
  assert.equal(big.status, 413);
});
