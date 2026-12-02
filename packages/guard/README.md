# guard

`registerGuardedTool()` wrapper that enforces the [WebMCP rules](../../rules/RULES.md) around every tool: risk levels, shopper confirmation, declined-stays-declined, input checks, rate limits and logging.

Version 0.1.0 · targets the WebMCP draft of 23 November 2026 · plain ES modules, no dependencies, no build step. Not published to npm yet.

## Use

```js
import { createGuard } from "./src/guard.js";
import { registerWithBrowser } from "./src/adapter.js";

const guard = createGuard({ maxCallsPerMinute: 30 });

guard.registerGuardedTool({
  name: "start_checkout",
  description: "Take the shopper to checkout. The shopper must approve first.",
  risk: "consequential",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  confirmation: () => ({ title: "Go to checkout?", body: "An AI agent wants to take you to checkout." }),
  execute: async () => ({ status: "at_checkout" }),
});

registerWithBrowser(guard);          // registers with navigator.modelContext if it exists
await guard.run("start_checkout");   // or call directly, e.g. from a demo console
```

## What it enforces

| Rule | What the guard does |
| --- | --- |
| R2 | `risk` is required: `read-only`, `reversible` or `consequential` |
| R3 | Consequential tools pause for confirmation. Uses the browser's `requestUserInteraction` if offered, otherwise the on-page dialog (`confirmUI`) |
| R5 | A decline returns `{status: "declined", message: "...Do not retry..."}` and `execute` never runs |
| R6 | Every call adds an entry to `guard.log` and fires `guard.onLog(fn)`, so the page can show what the agent did |
| R10 | A description is required |
| R11 | The schema must set `additionalProperties: false`. Inputs are checked for type, enum, min/max, required and unknown fields |
| R12 | `maxCallsPerMinute` per session (default 30, `0` for no limit) |
| R14 | Errors are short and specific. Through the browser adapter they come back as `{error}` |
| R17 | Log entries hold tool, rule, approval and outcome. Inputs pass through your `redact(input, toolName)` first |

Some clients send plain text instead of an object. JSON text is parsed. For other text, pass `coerceInput(toolName, text)` to `createGuard()` to build an input (for example `{query: text}`), or the call is rejected.

## What it can't enforce

These depend on what your tool's `execute()` does: R4 (agents never pay), R7 (only the person's own data), R8 (return the minimum), R9 (no secrets), R13 (live data only). R1 (launch read-only first) is up to you.

## Files

| File | What it is |
| --- | --- |
| `src/guard.js` | `createGuard()`, `registerGuardedTool()`, `run()`, log, rate limit |
| `src/validate.js` | Small input validator for the schema subset the rules use |
| `src/confirm.js` | Default on-page confirmation dialog (needs the site's `confirm-*` styles) |
| `src/adapter.js` | The only file that touches the WebMCP browser API. Edit here when the draft changes |
| `test/` | `npm test` (Node's built-in runner) |

## Not in 0.1

Approval tokens for `guard-server`. The token design will come with that package; for now the guard only runs the confirmation.
