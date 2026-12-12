// Approval tokens. Copy this file into your own backend if you don't want to run the reference server.
//
// A token says: "the shopper approved THIS tool with THIS input, recently, once."
//   - signed with a secret only the server knows (HMAC-SHA256)
//   - bound to the tool name and a hash of the input, so approving one cart can't pay for another
//   - bound to a session id, so one shopper's token is no use in another session
//   - expires quickly (default 2 minutes) and works once
//
// Limit: the page asks for the token after the shopper clicks "approve". A script running in the
// page could ask without a click. The token proves the page asked, not that a person clicked.
// Keep consequential tools to opening checkout, and let the shopper place the order themselves (REQ-4).

import { createHmac, createHash, randomBytes, timingSafeEqual } from "node:crypto";

const b64 = (buf) => Buffer.from(buf).toString("base64url");

// Stable JSON: same input in any key order gives the same hash.
function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
  return JSON.stringify(v === undefined ? null : v);
}
export const hashInput = (input) => createHash("sha256").update(canonical(input ?? {})).digest("base64url");

/**
 * @param {object} options
 * @param {string|Buffer} options.secret  At least 32 characters. Keep it on the server.
 * @param {number} [options.ttlMs=120000]
 * @param {() => number} [options.now]
 */
export function createApprovals({ secret, ttlMs = 120_000, now = () => Date.now() }) {
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error("secret must be at least 32 bytes");
  const used = new Map(); // token id -> expiry, so a token works once

  const sign = (payload) => b64(createHmac("sha256", secret).update(payload).digest());

  function issue({ tool, input, session }) {
    if (!tool || typeof tool !== "string") throw new Error("tool is required");
    if (!session || typeof session !== "string") throw new Error("session is required");
    const claims = { id: b64(randomBytes(12)), tool, inputHash: hashInput(input), session, exp: now() + ttlMs };
    const payload = b64(JSON.stringify(claims));
    return { token: `${payload}.${sign(payload)}`, expiresAt: new Date(claims.exp).toISOString() };
  }

  /** Checks and spends a token. Returns {ok:true} or {ok:false, reason}. */
  function consume(token, { tool, input, session }) {
    if (typeof token !== "string" || !token.includes(".")) return { ok: false, reason: "missing approval token" };
    const [payload, sig] = token.split(".");
    const expected = Buffer.from(sign(payload)), given = Buffer.from(sig || "");
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: "invalid approval token" };
    let claims;
    try { claims = JSON.parse(Buffer.from(payload, "base64url").toString()); } catch { return { ok: false, reason: "invalid approval token" }; }
    const t = now();
    for (const [id, exp] of used) if (exp < t) used.delete(id);
    if (claims.exp < t) return { ok: false, reason: "approval expired; ask the shopper again" };
    if (claims.tool !== tool) return { ok: false, reason: "approval is for a different action" };
    if (claims.session !== session) return { ok: false, reason: "approval is for a different session" };
    if (claims.inputHash !== hashInput(input)) return { ok: false, reason: "approval does not match what is being done" };
    if (used.has(claims.id)) return { ok: false, reason: "approval already used" };
    used.set(claims.id, claims.exp);
    return { ok: true };
  }

  return { issue, consume };
}
