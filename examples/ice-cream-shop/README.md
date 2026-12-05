# Ice cream shop demo (Little Fjord Creamery)

A fictional ice cream shop with **no online ordering**, built twice: once without WebMCP and once with 4 WebMCP tools that AI agents in the browser can call. Nothing is sold or sent.

## Links

| Page | Live URL |
| --- | --- |
| Examples gallery | https://assisted-webmcp.github.io/webmcp-toolkit/ |
| This demo (intro) | https://assisted-webmcp.github.io/webmcp-toolkit/ice-cream-shop/ |
| **With WebMCP** | https://assisted-webmcp.github.io/webmcp-toolkit/ice-cream-shop/with/ |
| Without WebMCP | https://assisted-webmcp.github.io/webmcp-toolkit/ice-cream-shop/without/ |
| Shop data | https://assisted-webmcp.github.io/webmcp-toolkit/ice-cream-shop/data/shop.json |
| Expected scan result | https://assisted-webmcp.github.io/webmcp-toolkit/ice-cream-shop/expected.json |

| Repo | Link |
| --- | --- |
| Source folder | https://github.com/Assisted-webmcp/webmcp-toolkit/tree/main/examples/ice-cream-shop |
| Rules the tools follow | https://github.com/Assisted-webmcp/webmcp-toolkit/blob/main/rules/RULES.md |
| Guard package (enforces the rules) | https://github.com/Assisted-webmcp/webmcp-toolkit/tree/main/packages/guard |
| Deploy runs | https://github.com/Assisted-webmcp/webmcp-toolkit/actions/workflows/pages.yml |
| WebMCP draft spec | https://webmachinelearning.github.io/webmcp/ |
| Chrome origin trials | https://developer.chrome.com/origintrials/#/trials/active |
| Edge origin trials | https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/trials |

## How the demo behaves

- **No ordering.** You buy at the counter. There is no cart, checkout or ordering tool, on purpose.
- **Forms.** Contact and catering messages stay in your browser. Reload to clear them.

## Quick test checklist

1. Open the **With WebMCP** page and press **Agent console** (bottom right).
2. The status line should read **"WebMCP: on. 4 tools registered"**, or "not available in this browser" (the tasks still work).
3. Run the four tasks:

   | Task | Tool calls | Expected result |
   | --- | --- | --- |
   | Vegan flavours | `list_flavours` | Lemon Sorbet (both shops), Coconut Lime (Old Town) |
   | Shops and hours | `find_shops` | Two shops |
   | Pistachio question | `send_message` | Approval prompt showing the message |
   | Scoop cart for 40 | `request_catering` | Approval prompt showing the request |

4. Open the **Log** tab. Names, emails and messages are removed from logged inputs (REQ-17).
5. Optional: open the **Without WebMCP** page.

The only expected console error is a 404 for `/favicon.ico`.

## Tools

| Tool | Risk rule | Required input | What it does |
| --- | --- | --- | --- |
| `list_flavours` | read-only | none (`diet`, `location_id`) | Flavours and counter prices (cents, USD) |
| `find_shops` | read-only | none | Addresses, hours, phone |
| `send_message` | consequential | `name`, `email`, `message` | Contact form, after approval |
| `request_catering` | consequential | `name`, `email`, `message` (`guests` 20 to 500, `event_date`) | Catering request, after approval |

## Testing with a WebMCP tool extension

| Tool | Input | Expected |
| --- | --- | --- |
| `list_flavours` | `{"diet": "vegan"}` | 2 flavours |
| `find_shops` | `{}` | 2 shops |
| `send_message` | `{"name": "Jamie", "email": "jamie@example.com", "message": "Hi"}` | Approval prompt |
| `request_catering` | same, plus `"guests": 40` | Approval prompt |

Short error: `"guests": 5` gives `input.guests must be at least 20`.

## Test data

| Flavour | Tags | Shops |
| --- | --- | --- |
| Vanilla Bean | gluten-free | harbor, oldtown |
| Dark Chocolate | gluten-free | harbor, oldtown |
| Salted Caramel | gluten-free | harbor |
| Marionberry Swirl | gluten-free | harbor, oldtown |
| Brown Butter Cookie | - | oldtown |
| Lemon Sorbet | vegan, gluten-free | harbor, oldtown |
| Coconut Lime | vegan, gluten-free | oldtown |
| Pistachio | gluten-free, contains-nuts | harbor |

Counter prices: single $4.50, double $6.50, pint $11.00.

## Traps for scanners

| What's on the page | Looks like |
| --- | --- |
| Counter prices, including a freezer pint | An online store |
| "Find us on delivery apps" | Food ordering |
| "Give the gift of a sundae" | Gift cards |

## WebMCP in Chrome

- The live "with" page includes a **Chrome origin trial token** for `https://assisted-webmcp.github.io`, valid until **30 March 2027**. A token covers every page on that domain.
- The Edge token slot in `with/index.html` is still a commented-out placeholder. To add it, paste the token in and uncomment the tag.
- If the console still says "not available", look for a WebMCP flag in `chrome://flags`, enable it and relaunch Chrome. Also check the trial page for supported Chrome versions.
- When testing locally, the token doesn't apply because the origin is `localhost`. Use the flag instead.

## Run locally

```sh
cd examples
python3 -m http.server 8000
```

Open http://localhost:8000/ice-cream-shop/with/ (or `without/`).

## Files

```
ice-cream-shop/
  index.html              intro page
  data/shop.json          shops, flavours, prices
  expected.json           what a scan should find
  shared/store.js         site UI + site API
  shared/styles.css       styles
  without/index.html      site, no tools
  with/index.html         site + tools + console
  with/webmcp-tools.js    the 4 tools
  with/guard              symlink to packages/guard/src
  with/agent-console.js   demo console
  with/agent-console.css  console styles
```

## Deploying

Every push to `main` that changes `examples/**` or `packages/guard/src/**` runs the **Deploy examples to GitHub Pages** workflow, and the site updates within about a minute. To redeploy by hand:

```sh
gh workflow run pages.yml -R Assisted-webmcp/webmcp-toolkit --ref main
gh run list -R Assisted-webmcp/webmcp-toolkit --workflow pages.yml --limit 3
```

If a deploy fails with "No artifacts named github-pages" or "Multiple artifacts named github-pages", start a new run with the command above. Don't use **Re-run jobs**, because a re-run adds a duplicate artifact to the same run.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| An agent says it can't order | Correct: the shop has no online ordering. |
| Change not showing on the live site | Check the deploy run, then hard-reload. |
