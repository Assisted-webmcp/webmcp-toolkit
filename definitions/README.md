# Tool definitions

Each JSON file defines one WebMCP tool for one platform. A definition says what the tool does, its input, its risk level, how it works on that platform, and which [rules](../rules/RULES.md) it follows. Code generators, the WordPress plugin and the scanner all read these files.

The format is in [`_schema/definition.schema.json`](_schema/definition.schema.json) (JSON Schema 2020-12).

## WooCommerce (v0.1.0 to v0.2.0, WebMCP draft 2026-11-23)

| Tool | Risk | What an agent can do | WooCommerce Store API |
| --- | --- | --- | --- |
| [`search_products`](woocommerce/search_products.json) | read-only | Search by keywords, category, price and stock | `GET /wc/store/v1/products` |
| [`get_product`](woocommerce/get_product.json) | read-only | Get full details, variations and rating | `GET /wc/store/v1/products/{id}` |
| [`check_stock`](woocommerce/check_stock.json) | read-only | Check stock for a product or a size/color | `GET /wc/store/v1/products/{id}` |
| [`view_cart`](woocommerce/view_cart.json) | read-only | See the cart and totals | `GET /wc/store/v1/cart` |
| [`get_order_status`](woocommerce/get_order_status.json) | read-only, own orders only | Status and tracking of the shopper's order | `GET /wc/store/v1/order/{id}` |
| [`add_to_cart`](woocommerce/add_to_cart.json) | reversible | Add an item to the shopper's cart | `POST /wc/store/v1/cart/add-item` |
| [`start_checkout`](woocommerce/start_checkout.json) | consequential, needs confirmation | Open checkout after the shopper approves | Page navigation only |

The tools run in the store's own pages with the shopper's own session, so they need no API keys (rule REQ-9). No tool takes payment or places an order (rule REQ-4).

**Before use:** Store API details vary between WooCommerce versions, especially the order endpoint's guest-verification parameters and whether `category` takes a slug or an ID. Check against the store's version.

## Tasks

Files in [`tasks/`](tasks/) describe something a person can do on a website, whatever the platform: how to recognize it, what looks similar but isn't, and a tool template to adapt to the site's real form (rule REQ-21). Format: [`_schema/task.schema.json`](_schema/task.schema.json).

| Task | Risk |
| --- | --- |
| [`subscribe_newsletter`](tasks/subscribe_newsletter.json) | consequential |
| [`contact_us`](tasks/contact_us.json) | consequential |

## Adding a definition

1. Copy an existing file and change it. Keep `name` in snake_case and describe what, when and what comes back (rule REQ-10).
2. Set `risk`. Consequential tools must include `confirmation`. Set `personalData` if the tool reads or changes account or personal data.
3. List the rule IDs the tool follows.
4. Validate it: `npx ajv-cli validate --spec=draft2020 -c ajv-formats -s definitions/_schema/definition.schema.json -d "definitions/**/*.json"` (skip the `_schema` folder).
