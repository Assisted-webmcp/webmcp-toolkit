# WebMCP examples

Static demo sites published to GitHub Pages from this folder by `.github/workflows/pages.yml`.

| Example | What it shows |
| --- | --- |
| `outdoor-store/` | A fictional outdoor-gear store in two versions: `without/` (no tools) and `with/` (7 WebMCP tools, rules, confirmation prompt, log) |

## Adding an example

1. Create `examples/<name>/` with its own `index.html`.
2. Keep it static (HTML, CSS, JS, JSON). No build step, no secrets, fictional data only.
3. Add a card for it in `examples/index.html`.

## Outdoor store: how it's built

- `data/products.json`: 30 fictional products with specs, sizes and stock at 3 pickup stores.
- `shared/store.js`: the store UI and a small store API that both the UI and the tools use.
- `with/webmcp-tools.js`: tool definitions, rules (read-only, reversible, consequential), the on-page confirmation prompt, the log, and registration with the browser. API details that depend on the WebMCP draft are in its "Spec adapter" section.
- `with/agent-console.js`: a demo console that runs scripted agent tasks with the same tools, so the demo works in any browser.

## WebMCP in the browser

The WebMCP API is a draft and isn't on by default in stable browsers yet. To let a real browser agent use the tools on the published site, register the Pages domain for the Chrome and Edge WebMCP origin trials and paste the tokens into the `<meta http-equiv="origin-trial">` tags in `outdoor-store/with/index.html`. The trials currently end on 30 March 2027. Locally, use a browser build with WebMCP switched on. The demo console works everywhere.
