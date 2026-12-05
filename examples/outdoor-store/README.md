# Outdoor store demo (Ridgeline Demo Outfitters)

A fictional outdoor-gear store built twice: once without WebMCP and once with 16 WebMCP tools that AI agents in the browser can call, under rules the store sets. Nothing is for sale, no payment is taken, and all products, brands and stores are made up.

## Links

| Page | Live URL |
| --- | --- |
| Examples gallery | https://assisted-webmcp.github.io/webmcp-toolkit/ |
| This demo (intro) | https://assisted-webmcp.github.io/webmcp-toolkit/outdoor-store/ |
| **With WebMCP** | https://assisted-webmcp.github.io/webmcp-toolkit/outdoor-store/with/ |
| Without WebMCP | https://assisted-webmcp.github.io/webmcp-toolkit/outdoor-store/without/ |
| Product data | https://assisted-webmcp.github.io/webmcp-toolkit/outdoor-store/data/products.json |

| Repo | Link |
| --- | --- |
| Source folder | https://github.com/Assisted-webmcp/webmcp-toolkit/tree/main/examples/outdoor-store |
| Deploy runs | https://github.com/Assisted-webmcp/webmcp-toolkit/actions/workflows/pages.yml |
| Pages settings | https://github.com/Assisted-webmcp/webmcp-toolkit/settings/pages |
| WebMCP draft spec | https://webmachinelearning.github.io/webmcp/ |
| Chrome origin trials | https://developer.chrome.com/origintrials/#/trials/active |
| Edge origin trials | https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/trials |

## Quick test checklist

1. Open the **With WebMCP** page and press **Agent console** (bottom right).
2. Read the status line:
   - **"WebMCP: on. 16 tools registered"**: the browser exposes WebMCP, and browser agents and extensions can call the tools.
   - **"not available in this browser"**: WebMCP is off. The console tasks still work. See [WebMCP in Chrome](#webmcp-in-chrome).
3. On the **Tasks** tab, run all five tasks and check the results:

   | Task | Tool calls | Expected result |
   | --- | --- | --- |
   | Find a 2-person backpacking tent under 2 kg I can pick up in Seattle | `search_products` → `check_store_stock` | Alder 2 Backpacking Tent, 1.59 kg, $349, ready in 2 hours |
   | Add the lightest 20°F sleeping bag, size Regular, to my cart | `search_products` → `add_to_cart` | Ridge 20 Down Quilt (640 g) in the cart |
   | Check out for me | `view_cart` → `start_checkout` | Confirmation prompt appears. **Approve** opens Checkout, **Decline** stops. |
   | Help me pick a light tent with the quiz and save it | `take_quiz` → `manage_wishlist` | A tent is suggested and saved to the wishlist |
   | Get a $50 gift card for a friend | `buy_gift_card` | Approval prompt. **Approve** opens Gift cards with $50 chosen. Nothing is paid |

4. Open the **Log** tab. Each call shows its time, source (`demo console` or `browser agent`), rule and outcome. The checkout entry shows "Shopper approved" or "Shopper declined".
5. Optional: open the **Without WebMCP** page. It's the same store with no agent console and no tools.

The only expected console error is a 404 for `/favicon.ico`.

## Tools

Tool results give money as integer cents with `"currency": "USD"` (`34900` is $349.00), following rule REQ-20. Price filters you pass in, and everything shown on the page, are in dollars.

| Tool | Risk rule | Required input | What it does |
| --- | --- | --- | --- |
| `search_products` | read-only: runs straight away | none | Finds products by plain English or filters, and shows the results on the page |
| `get_product` | read-only | `id` | Full details for one product, and opens its page |
| `get_reviews` | read-only, untrusted content | `id` | Shoppers' reviews. Marked with `untrustedContentHint` (REQ-24). Written reviews exist for `tent-alder-2`, `jacket-squall` and `shoe-trail` |
| `compare_products` | read-only | `ids` (2 to 4) | Side-by-side summary |
| `check_store_stock` | read-only | `id` (`location` optional) | Stock by size at each pickup store, and when it's ready. Not for searching. |
| `add_to_cart` | reversible: runs, shown on page | `id` (`size`, `qty` 1 to 3) | Adds to the cart. If the product has several sizes and none is given, returns them so the agent can ask (REQ-23). |
| `view_cart` | read-only | none | Cart lines, subtotal and pickup store |
| `start_checkout` | consequential: shopper must approve | none (`name`) | Asks the shopper on the page, then opens checkout with the pickup name filled in if given. Never pays or places the order. |
| `manage_wishlist` | reversible | `id`, `action` | Saves or removes a product |
| `take_quiz` | read-only | none (`answers`) | Next question, or three recommendations |
| `list_supplies` | read-only | none | Supplies available on repeat |
| `subscribe_and_save` | consequential | `id`, `frequency` | Sets up a repeat delivery after approval. Nothing is paid |
| `buy_gift_card` | consequential | `amount` (2500, 5000 or 10000), `currency` | Chooses a gift card after approval. Never pays |
| `redeem_gift_card` | consequential | none | Opens the code field. The shopper types the code; it is never a tool input |
| `switch_region` | reversible | `region` (`us`, `ca`) | Changes the ship-to country. Prices stay in USD |
| `subscribe_newsletter` | consequential | `email` | Signs up after approval |

The tools are defined in `with/webmcp-tools.js`. The code that depends on the WebMCP draft API is in the "Spec adapter" section at the bottom of that file.

## Testing with a WebMCP tool extension

Inspector-style extensions usually show a **tool dropdown**, an **input box** and an **Execute** button.

- The input goes **straight to the tool you selected**. No model reads it, so pick the right tool first.
- The dropdown may be sorted alphabetically, which puts **`add_to_cart` first**. If you press Execute without changing it, you'll get an `add_to_cart` error.
- If the extension has a separate prompt or model mode, that's where an agent chooses the tool for you.

Inputs to paste:

| Tool | Input | Expected |
| --- | --- | --- |
| `search_products` | `find tent in denver` | 3 tents: Alder 1 Solo, Stormline 2, Trail 3 |
| `search_products` | `Search the store's outdoor gear in denver` | 25 items in stock in Denver |
| `search_products` | `{"category": "tents", "in_stock_at": "denver"}` | Same 3 tents |
| `search_products` | `{"query": "2-person tents in seattle under 2 kg"}` | Alder 2 Backpacking Tent |
| `search_products` | `{"query": "lightest 20°F sleeping bag"}` | Ridge 20 Down Quilt first |
| `search_products` | `{"query": "rain jacket under $200"}` | Squall Rain Jacket |
| `get_product` | `{"id": "tent-trail-3"}` | Trail 3 details, and the page opens it |
| `get_reviews` | `{"id": "tent-alder-2"}` | Two shopper reviews, and the page opens the tent |
| `compare_products` | `{"ids": ["tent-alder-1", "tent-trail-3"]}` | Both side by side |
| `check_store_stock` | `{"id": "tent-trail-3", "location": "denver"}` | 3 in Denver, ready tomorrow |
| `add_to_cart` | `{"id": "jacket-squall", "size": "M"}` | Cart count goes up |
| `view_cart` | `{}` | Cart contents and subtotal |
| `start_checkout` | `{}` | Confirmation prompt on the page (cart must not be empty) |

`search_products` reads plain English for:

- **Store:** seattle, denver, portland
- **Category:** tent, sleeping bag or quilt, pad, backpack or pack, jacket, boots or shoes, stove
- **Limits:** price ("under $300"), weight ("under 2 kg", "under 900 g"), capacity ("2-person"), temperature ("20°F")
- **Sorting:** "lightest", "cheapest", "best rated"

Leftover words become keywords, and the result's `filters_applied` shows how the text was read. Other tools need a JSON object and return an error that shows the input they expect.

## Test data

Three pickup stores: `seattle` (ready in 2 hours), `denver` (ready tomorrow), `portland` (ready in 2 hours). The numbers below are total stock across sizes.

| id | Name | Category | Price | Weight | Sizes | Seattle | Denver | Portland |
|---|---|---|---|---|---|---|---|---|
| `tent-alder-2` | Alder 2 Backpacking Tent | tents | $349 | 1590 g | One size | 4 | 0 | 2 |
| `tent-alder-1` | Alder 1 Solo Tent | tents | $279 | 1050 g | One size | 8 | 3 | 0 |
| `tent-cirrus-2` | Cirrus UL2 Ultralight Tent | tents | $459 | 1020 g | One size | 0 | 0 | 0 |
| `tent-basecamp-4` | Basecamp 4 Family Tent | tents | $299 | 5400 g | One size | 0 | 0 | 0 |
| `tent-storm-2` | Stormline 2 Mountaineering Tent | tents | $629 | 2650 g | One size | 8 | 3 | 0 |
| `tent-trail-3` | Trail 3 Backpacking Tent | tents | $319 | 2050 g | One size | 5 | 3 | 0 |
| `bag-ember-20` | Ember 20 Down Sleeping Bag | sleeping-bags | $299 | 880 g | Regular, Long | 0 | 3 | 8 |
| `bag-ember-0` | Ember 0 Down Sleeping Bag | sleeping-bags | $429 | 1250 g | Regular, Long | 3 | 4 | 11 |
| `bag-drift-35` | Drift 35 Synthetic Bag | sleeping-bags | $119 | 1150 g | Regular | 3 | 3 | 5 |
| `quilt-ridge-20` | Ridge 20 Down Quilt | sleeping-bags | $329 | 640 g | Regular, Long | 8 | 3 | 3 |
| `bag-camp-40` | Campfire 40 Rectangular Bag | sleeping-bags | $79 | 1700 g | Regular | 3 | 2 | 8 |
| `pack-switch-55` | Switchback 55 Backpack | backpacks | $239 | 1580 g | S/M, M/L | 3 | 1 | 8 |
| `pack-switch-65` | Switchback 65 Backpack | backpacks | $269 | 1820 g | S/M, M/L | 3 | 4 | 3 |
| `pack-flyer-40` | Flyer 40 Ultralight Pack | backpacks | $199 | 860 g | S, M, L | 3 | 5 | 9 |
| `pack-day-22` | Daytrip 22 Daypack | backpacks | $89 | 620 g | One size | 0 | 5 | 0 |
| `pack-kid-30` | Junior Trail 30 Kids' Pack | backpacks | $99 | 1050 g | Kids | 8 | 8 | 1 |
| `jacket-squall` | Squall Rain Jacket | jackets | $169 | 310 g | XS, S, M, L, XL | 18 | 11 | 15 |
| `jacket-puff` | Pine Down Jacket | jackets | $229 | 370 g | XS, S, M, L, XL | 19 | 13 | 6 |
| `jacket-fleece` | Basin Fleece Jacket | jackets | $79 | 420 g | S, M, L, XL | 14 | 12 | 4 |
| `jacket-alpine` | Alpine Hardshell Jacket | jackets | $399 | 480 g | S, M, L, XL | 18 | 11 | 8 |
| `boot-crest` | Crest Mid Waterproof Hiking Boot | footwear | $189 | 1120 g | 8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12 | 18 | 14 | 35 |
| `shoe-trail` | Tempo Trail Runner | footwear | $149 | 580 g | 7, 8, 9, 10, 10.5, 11, 12 | 42 | 15 | 2 |
| `boot-winter` | Frostline Winter Boot | footwear | $219 | 1500 g | 8, 9, 10, 11, 12 | 6 | 4 | 13 |
| `sandal-river` | River Sandal | footwear | $89 | 520 g | 7, 8, 9, 10, 11, 12 | 14 | 9 | 12 |
| `stove-spark` | Spark Canister Stove | cooking | $59 | 85 g | One size | 0 | 3 | 0 |
| `stove-system` | Jetstream Cooking System | cooking | $139 | 410 g | One size | 1 | 0 | 5 |
| `stove-camp` | Two-Burner Camp Stove | cooking | $119 | 4500 g | One size | 8 | 3 | 1 |
| `pad-loft` | Loft Insulated Sleeping Pad | sleeping-pads | $179 | 450 g | Regular, Long | 5 | 9 | 4 |
| `pad-foam` | Accordion Foam Pad | sleeping-pads | $49 | 410 g | Regular | 8 | 0 | 3 |
| `pad-winter` | Polar Winter Sleeping Pad | sleeping-pads | $229 | 680 g | Regular, Long | 6 | 3 | 16 |

Handy edge cases:

- `tent-cirrus-2` and `tent-basecamp-4` are out of stock everywhere.
- `tent-alder-2` has 0 in Denver.
- `stove-spark` is only in stock in Denver.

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

Then open:

- http://localhost:8000/outdoor-store/with/
- http://localhost:8000/outdoor-store/without/

There's no build step. Edit the files and reload.

## Files

```
outdoor-store/
  index.html              intro page linking both versions
  data/products.json      30 products, 3 pickup stores, categories
  shared/extras.js        newsletter, gift cards, quiz, supplies, wishlist, ship-to
  shared/store.js         store UI + store API (search with plain-English parsing, cart, stock)
  shared/styles.css       styles for both versions
  without/index.html      store, no tools
  with/index.html         store + tools + console (origin trial tokens go here)
  with/webmcp-tools.js    tool definitions, rules, confirmation prompt, log, browser registration
  with/agent-console.js   demo console: scripted tasks, manual tool calls, log
  with/agent-console.css  console styles
```

## Deploying

Every push to `main` that changes `examples/**` runs the **Deploy examples to GitHub Pages** workflow, and the site updates within about a minute. To redeploy by hand:

```sh
gh workflow run pages.yml -R Assisted-webmcp/webmcp-toolkit --ref main
gh run list -R Assisted-webmcp/webmcp-toolkit --workflow pages.yml --limit 3
```

If a deploy fails with "No artifacts named github-pages" or "Multiple artifacts named github-pages", start a new run with the command above. Don't use **Re-run jobs**, because a re-run adds a duplicate artifact to the same run.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Extension always runs `add_to_cart` | The dropdown defaults to the first tool alphabetically. Select the tool you want. |
| `add_to_cart needs a JSON object` | You sent text to a tool that needs JSON. Use the inputs above. |
| `Size must be one of: …` | Use a size from the test data table, e.g. `"One size"` for tents. |
| `Cart is empty` from `start_checkout` | Add something first, or run the "Check out for me" task, which adds a tent if the cart is empty. |
| Console says WebMCP "not available" | See [WebMCP in Chrome](#webmcp-in-chrome). The console tasks still work. |
| Change not showing on the live site | Check the deploy run, then hard-reload (Cmd+Shift+R). |
