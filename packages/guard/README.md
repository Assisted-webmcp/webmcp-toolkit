# guard

`registerGuardedTool()` wrapper that enforces the [WebMCP rules](../../rules/RULES.md) around every tool: risk levels, shopper confirmation, declined-stays-declined, input checks, rate limits and logging.

Version 0.1.0 · targets the WebMCP draft of 14 December 2026 · plain ES modules, no dependencies, no build step. Not published to npm yet.

## Use

```js
import { createGuard } from "./src/guard.js";
import { registerWithBrowser } from "./src/adapter.js";
import { outputSchema } from "./src/output.js";

const guard = createGuard({ maxCallsPerMinute: 30 });

guard.registerGuardedTool({
  name: "start_checkout",
  description: "Take the shopper to checkout. The shopper must approve first.",
  risk: "consequential",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  outputSchema: outputSchema({ type: "object", properties: { status: { type: "string", enum: ["at_checkout"] } }, required: ["status"] }),
  confirmation: () => ({ title: "Go to checkout?", body: "An AI agent wants to take you to checkout." }),
  execute: async () => ({ status: "at_checkout" }),
});

await registerWithBrowser(guard);    // registers with window.toolManager, or document.modelContext in older browsers; resolves to the accepted names
await guard.run("start_checkout");   // or call directly, e.g. from a demo console
```

## What it enforces

| Rule | What the guard does |
| --- | --- |
| REQ-2 | `risk` is required: `read-only`, `reversible` or `consequential` |
| REQ-3 | Consequential tools pause for confirmation. Uses the browser's `requestUserInteraction` if offered, otherwise the on-page dialog (`confirmUI`) |
| REQ-5 | A decline returns `{status: "declined", message: "...Do not retry..."}` and `execute` never runs |
| REQ-6 | Every call adds an entry to `guard.log` and fires `guard.onLog(fn)`, so the page can show what the agent did |
| REQ-10 | A description and an `outputSchema` that allows `{error}` are required. Build it with `outputSchema()` |
| REQ-11 | The schema must set `additionalProperties: false`. Inputs are checked for type, enum, min/max, text length, pattern, `email` and `date` formats, required and unknown fields |
| REQ-12 | `maxCallsPerMinute` per session (default 30, `0` for no limit) |
| REQ-24 | A tool with `untrusted: true` is registered with `untrustedContentHint` |
| REQ-14 | Errors are short and specific. Through the browser adapter they come back as `{error}` |
| REQ-17 | Log entries hold tool, rule, approval and outcome. Inputs pass through your `redact(input, toolName)` first |

Some clients send plain text instead of an object. JSON text is parsed. For other text, pass `coerceInput(toolName, text)` to `createGuard()` to build an input (for example `{query: text}`), or the call is rejected.

## What it can't enforce

These depend on what your tool's `execute()` does: REQ-4 (agents never pay), REQ-7 (only the person's own data), REQ-8 (return the minimum), REQ-9 (no secrets), REQ-13 (live data only). REQ-1 (launch read-only first) is up to you.

## Files

| File | What it is |
| --- | --- |
| `src/guard.js` | `createGuard()`, `registerGuardedTool()`, `run()`, log, rate limit |
| `src/validate.js` | Small validator for the schema subset the rules use |
| `src/output.js` | The failure results (`{error}`, declined, cancelled) and `outputSchema()` |
| `src/confirm.js` | Default on-page confirmation dialog (needs the site's `confirm-*` styles) |
| `src/adapter.js` | The only file that touches the WebMCP browser API. Edit here when the draft changes |
| `test/` | `npm test` (Node's built-in runner) |

## Not in 0.1

Approval tokens for `guard-server`. The token design will come with that package; for now the guard only runs the confirmation.
