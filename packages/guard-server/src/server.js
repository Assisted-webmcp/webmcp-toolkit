// Reference server: a tiny demo cart that only lets consequential changes through with an approval token.
// Fictional data. In-memory. Not for production as it stands: add real sessions, storage and TLS.
//
//   POST /session            -> {session}            (sets the id the tokens are bound to)
//   POST /approvals          -> {token, expiresAt}   body {tool, input}; the page calls this after the shopper approves
//   GET  /cart               -> the cart
//   POST /cart/items         -> add an item          (reversible: no token)
//   DELETE /cart/items/:sku  -> remove an item       (reversible: no token)
//   POST /cart/checkout      -> body {}              (consequential: needs header X-Approval-Token)

import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { createApprovals } from "./approvals.js";

const CATALOGUE = { "trail-socks": { name: "Trail socks", price: 1800 }, "camp-mug": { name: "Camp mug", price: 1400 } };
const MAX_BODY = 10_000;

export function createGuardServer({ secret, ttlMs, now, allowOrigin } = {}) {
  const approvals = createApprovals({ secret, ttlMs, now });
  const carts = new Map(); // session -> {items: {sku: qty}, placed: boolean}
  const cartOf = (s) => carts.get(s);

  const summary = (cart) => {
    const items = Object.entries(cart.items).map(([sku, quantity]) => ({ sku, name: CATALOGUE[sku].name, quantity, line_total: CATALOGUE[sku].price * quantity }));
    return { items, items_count: items.reduce((n, i) => n + i.quantity, 0), total: items.reduce((n, i) => n + i.line_total, 0), currency: "USD" };
  };

  async function handle(req, res) {
    const send = (status, body) => {
      res.writeHead(status, { "content-type": "application/json", ...(allowOrigin ? { "access-control-allow-origin": allowOrigin, "access-control-allow-headers": "content-type, x-session, x-approval-token", "access-control-allow-methods": "GET, POST, DELETE, OPTIONS" } : {}) });
      res.end(JSON.stringify(body));
    };
    if (req.method === "OPTIONS") return send(204, {});
    const url = new URL(req.url, "http://localhost");

    let body = {};
    if (req.method === "POST") {
      let raw = "";
      for await (const chunk of req) { raw += chunk; if (raw.length > MAX_BODY) return send(413, { error: "Request too large" }); }
      try { body = raw ? JSON.parse(raw) : {}; } catch { return send(400, { error: "Body must be JSON" }); }
    }

    if (req.method === "POST" && url.pathname === "/session") {
      const session = randomBytes(16).toString("base64url");
      carts.set(session, { items: {}, placed: false });
      return send(201, { session });
    }

    const session = req.headers["x-session"];
    const cart = typeof session === "string" ? cartOf(session) : undefined;
    if (!cart) return send(401, { error: "Missing or unknown X-Session. POST /session first." });

    if (req.method === "POST" && url.pathname === "/approvals") {
      if (typeof body.tool !== "string" || !body.tool) return send(400, { error: "tool is required" });
      return send(201, approvals.issue({ tool: body.tool, input: body.input ?? {}, session }));
    }
    if (req.method === "GET" && url.pathname === "/cart") return send(200, summary(cart));

    if (req.method === "POST" && url.pathname === "/cart/items") {
      const { sku, quantity = 1 } = body;
      if (!CATALOGUE[sku]) return send(400, { error: `sku must be one of: ${Object.keys(CATALOGUE).join(", ")}` });
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 5) return send(400, { error: "quantity must be a whole number from 1 to 5" });
      cart.items[sku] = Math.min(5, (cart.items[sku] || 0) + quantity);
      return send(200, summary(cart));
    }
    if (req.method === "DELETE" && url.pathname.startsWith("/cart/items/")) {
      delete cart.items[decodeURIComponent(url.pathname.slice("/cart/items/".length))];
      return send(200, summary(cart));
    }

    if (req.method === "POST" && url.pathname === "/cart/checkout") {
      if (Object.keys(cart.items).length === 0) return send(409, { status: "empty_cart", error: "The cart is empty." });
      // The approval must match this exact cart.
      const verdict = approvals.consume(req.headers["x-approval-token"], { tool: "start_checkout", input: { cart: cart.items }, session });
      if (!verdict.ok) return send(403, { status: "approval_required", error: verdict.reason });
      // Opens checkout only. The shopper places the order and pays themselves (REQ-4).
      return send(200, { status: "at_checkout", cart: summary(cart) });
    }
    return send(404, { error: "Not found" });
  }

  const server = createServer((req, res) => handle(req, res).catch(() => { res.writeHead(500, { "content-type": "application/json" }); res.end(JSON.stringify({ error: "Server error" })); }));
  return server;
}
