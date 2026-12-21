# Tool definitions

Each JSON file defines one WebMCP tool for one platform. A definition says what the tool does, its input, its risk level, how it works on that platform, and which [rules](../rules/RULES.md) it follows. Code generators, the WordPress plugin and the scanner all read these files.

The format is in [`_schema/definition.schema.json`](_schema/definition.schema.json) (JSON Schema 2020-12).

## WooCommerce (WebMCP draft 2026-12-14)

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

Files in [`tasks/`](tasks/) describe something a person can do on a website, whatever the platform: how to recognize it, what looks similar but isn't, and a tool template to adapt to the site's real form (rule REQ-21). Confirmation messages may use `{placeholders}` for inputs or for values the site works out, such as a total. Format: [`_schema/task.schema.json`](_schema/task.schema.json).

| Task | Risk | Personal data |
| --- | --- | --- |
| [`browse_menu`](tasks/browse_menu.json) | read-only |  |
| [`book_appointment`](tasks/book_appointment.json) | consequential |  |
| [`get_pricing`](tasks/get_pricing.json) | read-only |  |
| [`reschedule_booking`](tasks/reschedule_booking.json) | consequential | yes |
| [`search_docs`](tasks/search_docs.json) | read-only |  |
| [`start_trial`](tasks/start_trial.json) | consequential | yes |
| [`check_availability`](tasks/check_availability.json) | read-only |  |
| [`find_locations`](tasks/find_locations.json) | read-only |  |
| [`search_products`](tasks/search_products.json) | read-only |  |
| [`search_stays`](tasks/search_stays.json) | read-only |  |
| [`sort_and_filter_products`](tasks/sort_and_filter_products.json) | read-only |  |
| [`take_quiz`](tasks/take_quiz.json) | read-only |  |
| [`track_order`](tasks/track_order.json) | read-only | yes |
| [`add_to_cart`](tasks/add_to_cart.json) | reversible |  |
| [`choose_pickup_or_delivery`](tasks/choose_pickup_or_delivery.json) | reversible |  |
| [`manage_wishlist`](tasks/manage_wishlist.json) | reversible | yes |
| [`order_food`](tasks/order_food.json) | reversible |  |
| [`reorder`](tasks/reorder.json) | reversible | yes |
| [`switch_region_or_currency`](tasks/switch_region_or_currency.json) | reversible |  |
| [`book_stay`](tasks/book_stay.json) | consequential |  |
| [`buy_gift_card`](tasks/buy_gift_card.json) | consequential |  |
| [`cancel_booking`](tasks/cancel_booking.json) | consequential | yes |
| [`contact_us`](tasks/contact_us.json) | consequential | yes |
| [`donate`](tasks/donate.json) | consequential |  |
| [`redeem_gift_card`](tasks/redeem_gift_card.json) | consequential | yes |
| [`request_catering`](tasks/request_catering.json) | consequential | yes |
| [`request_demo`](tasks/request_demo.json) | consequential | yes |
| [`request_quote`](tasks/request_quote.json) | consequential | yes |
| [`start_checkout`](tasks/start_checkout.json) | consequential |  |
| [`subscribe_and_save`](tasks/subscribe_and_save.json) | consequential | yes |
| [`subscribe_newsletter`](tasks/subscribe_newsletter.json) | consequential | yes |

## Adding a definition

1. Copy an existing file and change it. Keep `name` in snake_case and describe what, when and what comes back, with an `outputSchema` that allows the failure shapes in [`output.js`](../packages/guard/src/output.js) (rule REQ-10).
2. Set `risk`. Consequential tools must include `confirmation`. Set `personalData` if the tool reads or changes account or personal data.
3. List the rule IDs the tool follows.
4. Validate it: `npx ajv-cli validate --spec=draft2020 -c ajv-formats -s definitions/_schema/definition.schema.json -d "definitions/**/*.json"` (skip the `_schema` folder).
