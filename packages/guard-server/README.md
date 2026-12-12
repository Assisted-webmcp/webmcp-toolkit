# guard-server

Reference server that refuses consequential cart changes without a valid approval token. Zero dependencies, Node 18+. Version 0.1.0 · not published to npm yet. Fictional demo cart, in memory.

You don't need to host anything for the toolkit. The server belongs next to **your** store, because it sits in front of your cart. Either run it, or copy [`src/approvals.js`](src/approvals.js) into your own backend (a WordPress plugin, an Express app).

## Why

[`packages/guard`](../guard/) asks the shopper to confirm on the page. That prompt can be skipped by anything that calls your API directly. The server makes the API check too: no valid approval, no change.

```
shopper approves on page → page POST /approvals {tool, input} → token
page calls POST /cart/checkout with X-Approval-Token → server checks → at_checkout
```

A token is signed (HMAC-SHA256) and:

- is bound to the **tool**, a hash of the **input** and the **session**. Approving one cart doesn't cover another
- expires after 2 minutes (`ttlMs`)
- works **once**

## Run it

```sh
GUARD_SECRET=$(openssl rand -hex 32) PORT=8787 node packages/guard-server/src/start.js
```

Without `GUARD_SECRET` a random secret is used and tokens reset on restart. Set `ALLOW_ORIGIN` to let a demo page on another origin call it.

| Route | Needs token | |
| --- | --- | --- |
| `POST /session` | no | returns `{session}`; send it as `X-Session` |
| `POST /approvals` | no | body `{tool, input}`; returns `{token, expiresAt}` |
| `GET /cart` | no | |
| `POST /cart/items`, `DELETE /cart/items/:sku` | no | reversible (REQ-2) |
| `POST /cart/checkout` | **yes**, `X-Approval-Token` | consequential; opens checkout only, never places the order (REQ-4) |

## Limits

- The page asks for the token after the shopper clicks approve. Script running in the page could ask without a click, so the token proves the page asked, not that a person clicked (REQ-3 says the same). Keep consequential tools to opening checkout and let the shopper place the order.
- Not production-ready as it stands: sessions are anonymous ids, state is in memory, no TLS, no rate limit (REQ-12). Use your real session and storage.

```sh
npm test --prefix packages/guard-server
```
