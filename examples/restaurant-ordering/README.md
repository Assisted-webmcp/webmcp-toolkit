# Restaurant ordering demo (Copper Ladle Kitchen)

A fictional soup-and-sandwich chain built twice: once without WebMCP and once with 11 WebMCP tools that AI agents in the browser can call, under rules the site sets. Nothing is cooked, charged or delivered, and all food, places and orders are made up.

## Links

| Page | Live URL |
| --- | --- |
| Examples gallery | https://assisted-webmcp.github.io/webmcp-toolkit/ |
| This demo (intro) | https://assisted-webmcp.github.io/webmcp-toolkit/restaurant-ordering/ |
| **With WebMCP** | https://assisted-webmcp.github.io/webmcp-toolkit/restaurant-ordering/with/ |
| Without WebMCP | https://assisted-webmcp.github.io/webmcp-toolkit/restaurant-ordering/without/ |
| Menu data | https://assisted-webmcp.github.io/webmcp-toolkit/restaurant-ordering/data/menu.json |
| Expected scan result | https://assisted-webmcp.github.io/webmcp-toolkit/restaurant-ordering/expected.json |

| Repo | Link |
| --- | --- |
| Source folder | https://github.com/Assisted-webmcp/webmcp-toolkit/tree/main/examples/restaurant-ordering |
| Rules the tools follow | https://github.com/Assisted-webmcp/webmcp-toolkit/blob/main/rules/RULES.md |
| Guard package (enforces the rules) | https://github.com/Assisted-webmcp/webmcp-toolkit/tree/main/packages/guard |
| Deploy runs | https://github.com/Assisted-webmcp/webmcp-toolkit/actions/workflows/pages.yml |
| WebMCP draft spec | https://webmachinelearning.github.io/webmcp/ |
| Chrome origin trials | https://developer.chrome.com/origintrials/#/trials/active |
| Edge origin trials | https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/trials |

## How the demo behaves

- **Order.** Pick items and options, choose pickup or delivery and a location, then check out. No payment is taken.
- **Delivery address.** The person types it at checkout. No tool accepts it.
- **Own orders.** Order status and reorder need both the order number and email. A demo order already exists: `CL-20417` / `jamie@example.com`.
- **Reset.** Orders, catering requests and sign-ups stay in the page only. Reload to clear them.

## Quick test checklist

1. Open the **With WebMCP** page and press **Agent console** (bottom right).
2. Read the status line:
   - **"WebMCP: on. 11 tools registered"**: the browser exposes WebMCP, and browser agents and extensions can call the tools.
   - **"not available in this browser"**: WebMCP is off. The console tasks still work. See [WebMCP in Chrome](#webmcp-in-chrome).
3. Reload, then on the **Tasks** tab run all four tasks in order:

   | Task | Tool calls | Expected result |
   | --- | --- | --- |
   | Find a vegetarian soup and a place to pick it up in Portland | `search_menu` → `find_locations` | Tomato Basil Soup, $5.50, at Riverside |
   | Order two bowls of lentil soup for pickup at Riverside, then check out | `set_order_type` → `add_to_order` → `start_checkout` | Approval prompt for 2 items, $16.50. **Approve** opens Checkout, **Decline** stops |
   | Reorder my last order, CL-20417 | `get_order_status` → `reorder` | Lentil soup and hummus sandwich added. The order is $33.50 after the task above |
   | Ask about catering lunch for 30 people | `request_catering` | Approval prompt showing the whole request |

4. Open the **Log** tab. Each call shows its time, source, rule and outcome. Names, emails, messages and order numbers are removed from the logged inputs (REQ-17).
5. Optional: open the **Without WebMCP** page. It's the same site with no agent console and no tools.

The only expected console error is a 404 for `/favicon.ico`.

## Tools

Tool results give money as integer cents with `"currency": "USD"` (`850` is $8.50), following rule REQ-20. Price filters you pass in, and everything shown on the page, are in dollars.

| Tool | Risk rule | Required input | What it does |
| --- | --- | --- | --- |
| `search_menu` | read-only: runs straight away | none | Finds items by keyword, category, diet or price, and shows them on the page |
| `get_menu_item` | read-only | `id` | Details, sizes, breads and add-ons, and opens the item |
| `find_locations` | read-only | none (`near` optional) | Addresses, hours, pickup and delivery. Matches text, no distances |
| `set_order_type` | reversible: runs, shown on page | `order_type` (`location_id` optional) | Pickup or delivery, and location |
| `add_to_order` | reversible | `id` | Adds an item with `quantity` (1 to 10), `size`, `bread`, `addons`. A missing size or bread is returned as a question (REQ-23) |
| `view_order` | read-only | none | Lines, subtotal, order type and location |
| `get_order_status` | read-only, own orders only | `order_number`, `email` | Status and items. No names or addresses |
| `reorder` | reversible, own orders only | `order_number`, `email` | Adds a past order's items |
| `start_checkout` | consequential: person must approve | none (`name`, `email`) | Opens checkout with any details you gave filled in. Never pays or places the order |
| `request_catering` | consequential | `name`, `email`, `message` | Sends a catering request (`guests` 10 to 500, `event_date`) |
| `subscribe_newsletter` | consequential | `email` | Signs up for the weekly soup list |

The tools are defined in `with/webmcp-tools.js`. The rules and the code that depends on the WebMCP draft API come from [`packages/guard`](../../packages/guard/), through the `with/guard` symlink. The Pages workflow swaps in a real copy when it deploys.

## Testing with a WebMCP tool extension

Inspector-style extensions usually show a **tool dropdown**, an **input box** and an **Execute** button. The input goes **straight to the tool you selected**, so pick the right tool first. A sorted dropdown puts **`add_to_order`** first.

| Tool | Input | Expected |
| --- | --- | --- |
| `search_menu` | `lentil` | Lemony Red Lentil Soup |
| `search_menu` | `{"category": "soups", "diet": "vegan"}` | Lemony Red Lentil Soup, Wild Mushroom Barley |
| `get_menu_item` | `{"id": "sand-hummus"}` | Details, breads and add-ons, and the page opens it |
| `find_locations` | `{"near": "Vancouver"}` | Market Hall |
| `set_order_type` | `{"order_type": "delivery", "location_id": "riverside"}` | Order set to delivery |
| `add_to_order` | `{"id": "soup-lentil", "size": "bowl", "quantity": 2}` | 2 bowls, subtotal 1650 |
| `view_order` | `{}` | Lines and subtotal |
| `get_order_status` | `{"order_number": "CL-20417", "email": "jamie@example.com"}` | Picked up, 2 items, subtotal 1700 |
| `reorder` | same input as above | Both items added |
| `start_checkout` | `{}` | Confirmation prompt (the order must not be empty) |
| `request_catering` | `{"name": "Jamie Doe", "email": "jamie@example.com", "message": "Lunch for 30"}` | Confirmation prompt |
| `subscribe_newsletter` | `{"email": "jamie@example.com"}` | Confirmation prompt |

Inputs that should return a short error:

| Tool | Input | Error |
| --- | --- | --- |
| `add_to_order` | `{"id": "soup-chowder"}` | `Smoked Corn Chowder is sold out today` |
| `add_to_order` | `{"id": "soup-lentil", "size": "cup", "bread": "rye"}` | `Lemony Red Lentil Soup has no bread choice` |
| `add_to_order` | `{"id": "soup-lentil", "quantity": 2}` | `Which size for Lemony Red Lentil Soup? Ask the person: cup ($5.75), bowl ($8.25)` |
| `set_order_type` | `{"order_type": "delivery", "location_id": "hillside"}` | `Hillside does not offer delivery` |
| `get_order_status` | wrong email | `No order matches that number and email` |
| `start_checkout` | `{}` with an empty order | `The order is empty` |

## Test data

3 locations:

| id | Address | Hours | Pickup | Delivery |
| --- | --- | --- | --- | --- |
| `riverside` | 12 Example Quay, Portland, OR 97201 | Daily 11:00 to 21:00 | yes | yes |
| `hillside` | 480 Sample Avenue, Portland, OR 97210 | Mon to Sat 11:00 to 20:00 | yes | no |
| `market` | 7 Placeholder Street, Vancouver, WA 98660 | Mon to Fri 10:30 to 16:00 | yes | yes |

20 menu items. A bowl costs $2.50 more than a cup. Add-ons: avocado $1.75, cheddar $1.25, extra bread $1.50.

| id | Name | Price | Tags | Sizes | Bread choice | Add-ons |
| --- | --- | --- | --- | --- | --- | --- |
| `soup-tomato-basil` | Tomato Basil Soup | $5.50 | vegetarian, gluten-free | cup, bowl | - | cheddar, extra-bread |
| `soup-lentil` | Lemony Red Lentil Soup | $5.75 | vegetarian, vegan, gluten-free | cup, bowl | - | cheddar, extra-bread |
| `soup-mushroom` | Wild Mushroom Barley | $6.25 | vegetarian, vegan | cup, bowl | - | cheddar, extra-bread |
| `soup-chicken` | Chicken and Rice Soup | $6.50 | gluten-free | cup, bowl | - | cheddar, extra-bread |
| `soup-chowder` | Smoked Corn Chowder | $6.25 | vegetarian | cup, bowl | - | cheddar, extra-bread |
| `soup-chili` | Beef and Bean Chili | $7.00 | gluten-free | cup, bowl | - | cheddar, extra-bread |
| `sand-grilled-cheese` | Three Cheese Toastie | $8.50 | vegetarian | - | yes | avocado, cheddar |
| `sand-caprese` | Caprese on Toast | $9.00 | vegetarian | - | yes | avocado, cheddar |
| `sand-hummus` | Hummus and Roast Veg | $8.75 | vegetarian, vegan | - | yes | avocado, cheddar |
| `sand-turkey` | Turkey Cranberry | $10.25 | - | - | yes | avocado, cheddar |
| `sand-pastrami` | Pastrami Melt | $11.50 | - | - | yes | avocado, cheddar |
| `sand-tuna` | Lemon Tuna Salad | $9.75 | - | - | yes | avocado, cheddar |
| `salad-greens` | Little Green Salad | $5.00 | vegetarian, vegan, gluten-free | - | - | - |
| `salad-grain` | Harvest Grain Salad | $9.50 | vegetarian | - | - | - |
| `salad-chicken` | Chicken Caesar | $10.50 | - | - | - | - |
| `drink-lemonade` | Ginger Lemonade | $3.50 | vegetarian, vegan, gluten-free | - | - | - |
| `drink-tea` | Iced Black Tea | $2.75 | vegetarian, vegan, gluten-free | - | - | - |
| `drink-water` | Sparkling Water | $2.25 | vegetarian, vegan, gluten-free | - | - | - |
| `sweet-cookie` | Brown Butter Cookie | $3.00 | vegetarian | - | - | - |
| `sweet-brownie` | Dark Chocolate Brownie | $3.75 | vegetarian, gluten-free | - | - | - |

`soup-chowder` is sold out.

## Traps for scanners

These look like tasks the site doesn't offer. [`expected.json`](expected.json) lists them with the rest of the expected result.

| What's on the page | Looks like |
| --- | --- |
| "Search vendors" box in the cookie banner | Site search |
| Newsletter box, catering form, name field at checkout | Contact form |
| "Our recipe book is coming soon" | Booking |
| "Give the gift of soup" | Gift cards |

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

- http://localhost:8000/restaurant-ordering/with/
- http://localhost:8000/restaurant-ordering/without/

There's no build step. Edit the files and reload. The `with/guard` symlink points at `packages/guard/src`, so serve from `examples/` of a full checkout.

## Files

```
restaurant-ordering/
  index.html              intro page linking both versions
  data/menu.json          20 items, 3 locations, options
  expected.json           what a scan should find
  shared/store.js         site UI + site API (menu, order, past orders, forms)
  shared/styles.css       styles for both versions
  without/index.html      site, no tools
  with/index.html         site + tools + console (origin trial tokens go here)
  with/webmcp-tools.js    the 11 tool definitions
  with/guard              symlink to packages/guard/src
  with/agent-console.js   demo console: scripted tasks, manual tool calls, log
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
| Extension always runs `add_to_order` | The dropdown defaults to the first tool alphabetically. Select the tool you want. |
| `... is sold out today` | Pick another item. |
| `... has no size choice` or `no bread choice` | Check the test data table. |
| `The order is empty` from `start_checkout` | Add something first. |
| `No order matches that number and email` | Use `CL-20417` / `jamie@example.com`. |
| Console says WebMCP "not available" | See [WebMCP in Chrome](#webmcp-in-chrome). The console tasks still work. |
| Change not showing on the live site | Check the deploy run, then hard-reload (Cmd+Shift+R). |
