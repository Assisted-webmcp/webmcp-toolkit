# WebMCP examples

Static demo sites published to GitHub Pages from this folder by `.github/workflows/pages.yml`.

| Example | What it shows |
| --- | --- |
| `outdoor-store/` | A fictional outdoor-gear store in two versions: `without/` (no tools) and `with/` (16 WebMCP tools including store extras, rules, confirmation prompt, log) |
| `travel-stays/` | A fictional boutique-stays site in two versions: `without/` (no tools) and `with/` (9 WebMCP tools: dates and live availability, holds, an approved checkout, and approved cancellations of the traveler's own booking) |
| `restaurant-ordering/` | A fictional soup-and-sandwich chain in two versions: `without/` (no tools) and `with/` (11 WebMCP tools: menu, locations, pickup or delivery, ordering and reordering, and approved checkout, catering request and newsletter sign-up) |
| `hair-salon/` | A fictional salon in two versions: `without/` and `with/` (7 WebMCP tools: services, free times, and approved booking, rescheduling and cancellation) |
| `ice-cream-shop/` | A fictional local shop with no online ordering, in two versions: `without/` and `with/` (4 WebMCP tools: flavours, shops, approved contact and catering) |
| `saas-scheduling/` | A fictional scheduling product site in two versions: `without/` and `with/` (5 WebMCP tools: pricing, help docs, approved trial and demo request) |
| `trap-site/` | A fictional brochure site with only a `without/` version, for testing that scanners don't report tasks that aren't there |

## Adding an example

1. Create `examples/<name>/` with its own `index.html`.
2. Keep it static (HTML, CSS, JS, JSON). No build step, no secrets, fictional data only.
3. Add a card for it in `examples/index.html`.

## Outdoor store: how it's built

- `data/products.json`: 30 fictional products with specs, sizes and stock at 3 pickup stores.
- `shared/store.js`: the store UI and a small store API that both the UI and the tools use.
- `with/webmcp-tools.js`: the 16 tool definitions. Rules, the confirmation prompt, the log and browser registration come from [`packages/guard`](../packages/guard/), reached through the `with/guard` symlink (the Pages workflow swaps in a real copy). API details that depend on the WebMCP draft are in `guard/adapter.js`.
- `with/agent-console.js`: a demo console that runs scripted agent tasks with the same tools, so the demo works in any browser.

## WebMCP in the browser

The WebMCP API is a draft and isn't on by default in stable browsers yet. To let a real browser agent use the tools on the published site, register the Pages domain for the Chrome and Edge WebMCP origin trials and paste the tokens into the `<meta http-equiv="origin-trial">` tags in `outdoor-store/with/index.html`. The trials currently end on 30 March 2027. Locally, use a browser build with WebMCP switched on. The demo console works everywhere.

## Expected results

Each demo has an `expected.json` saying what a scan of it should report, so a scanner can be scored against known answers. Format: [`expected.schema.json`](../definitions/_schema/expected.schema.json).

| Field | Meaning |
| --- | --- |
| `industry` | The industry a scan should report |
| `mustFind`, `mayFind`, `mustNotFind` | Task ids from [`definitions/tasks/`](../definitions/tasks/). Every task is in exactly one list; `mayFind` is neither rewarded nor penalized |
| `tools.fit`, `tools.doNotFit` | Entries by task id and risk (with the demo's tool name where it has one) that suit the site, or should not be suggested. Tools with no matching task appear only in `versions` |
| `traps` | Things that look like a task but aren't: what, where and why, each with an id from [`traps.json`](../definitions/traps.json) |
| `versions` | The path of the `with` and `without` pages, and the tools each already exposes |

The first three lists and the traps apply to both versions.
