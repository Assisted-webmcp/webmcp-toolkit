# Restaurant ordering demo (Copper Ladle Kitchen)

A fictional soup-and-sandwich chain built twice: once without WebMCP and once with 11 WebMCP tools, under rules the site sets. Nothing is cooked, charged or delivered.

- **With WebMCP:** https://assisted-webmcp.github.io/webmcp-toolkit/restaurant-ordering/with/
- **Without WebMCP:** https://assisted-webmcp.github.io/webmcp-toolkit/restaurant-ordering/without/
- **Expected scan result:** [`expected.json`](expected.json)

## Quick test checklist

Open the **With WebMCP** page, press **Agent console** and run the four tasks. Reload first for the totals below.

| Task | Expected result |
| --- | --- |
| Find a vegetarian soup and a pickup place | Tomato Basil Soup, $5.50, at Riverside |
| Order two bowls of lentil soup, then check out | Approval prompt for 2 item(s), $16.50. **Approve** opens Checkout |
| Reorder CL-20417 | Lentil soup and hummus sandwich added to the order |
| Ask about catering | Approval prompt showing the whole request |

## Tools

Tool results give money as integer cents with `"currency": "USD"`. Price filters and the page use dollars.

| Tool | Risk | What it does |
| --- | --- | --- |
| `search_menu` | read-only | Menu by keyword, category, diet or price |
| `get_menu_item` | read-only | One item with its sizes, breads and add-ons |
| `find_locations` | read-only | Addresses, hours, pickup and delivery. Matches text; no distances |
| `set_order_type` | reversible | Pickup or delivery, and location |
| `add_to_order` | reversible | Adds an item with choices |
| `view_order` | read-only | Current order |
| `get_order_status` | read-only, own orders only | Needs order number and email |
| `reorder` | reversible, own orders only | Adds a past order's items |
| `start_checkout` | consequential | Opens checkout after approval. Never pays or places the order |
| `request_catering` | consequential | Sends a catering request after approval |
| `subscribe_newsletter` | consequential | Signs up an email after approval |

Delivery addresses are typed by the person at checkout and are never a tool input.

## Traps for scanners

A vendor search box in the cookie banner, a newsletter box, a catering form, a name field at checkout, "recipe book" and "gift of soup" wording. See [`expected.json`](expected.json).

## Run locally

```sh
cd examples
python3 -m http.server 8000
```

Open http://localhost:8000/restaurant-ordering/with/
