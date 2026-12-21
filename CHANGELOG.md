# Changelog

The standard is the rules, definitions and schemas in this repo, released together as `standard-vX.Y.Z`.

- **MAJOR:** a rule removed, or changed so that sites that passed may now fail. **MINOR:** a new rule, task or industry. **PATCH:** wording only.
- Before 1.0, a minor release may include breaking changes, marked `breaking: true`.
- Tags are never moved or deleted.
- Changes merged since the last release are listed under **Unreleased** until `VERSION` is raised.
- Each release has upgrade notes (`UPGRADE.md`) comparing it with the one before. To compare any two, or preview the next: `node scripts/upgrade-notes.mjs standard-v0.3.0 [ref]`.

## 0.5.0

Score impact is compared with 0.4.0. Sites whose tools declare no `outputSchema` now fail REQ-10. The guard now requires `outputSchema` on every tool.

| Change | What | Score impact |
| --- | --- | --- |
| added | `webmcp-check` CLI (`packages/cli`) and `guard-server` reference (`packages/guard-server`) | none |
| changed | Targets the WebMCP draft of 14 December 2026. The guard registers through `window.toolManager`, with the description and schemas under `naturalLanguageProperties`; `document.modelContext` is the fallback | none |
| changed | REQ-10: every tool declares an `outputSchema` that allows its failures. All 38 definitions have one, with new versions; the guard and `webmcp-check` require it | may lower scores |
| changed | breaking: true. The definition file's `output` field is replaced by `outputSchema`, and task files require `tool.outputSchema` | none |
| changed | REQ-2 and REQ-24: set hints explicitly; a missing hint is "not set" | none |
| added | `webmcp-check`: blank descriptions are an error; warns on output without `properties` and on returned amounts that are not integers | none |

## 0.4.0

Score impact is compared with 0.3.0. The guard's `registerWithBrowser` now returns a promise.

| Change | What | Score impact |
| --- | --- | --- |
| added | REQ-23, ask don't guess | may lower scores |
| changed | REQ-18: contact details the person gave may fill a form for them to submit; `book_appointment` 0.2.0 accepts name and phone | none |
| changed | Restaurant and outdoor store checkouts accept contact details to prefill | none |
| changed | `add_to_cart` definition 0.3.0; `add_to_cart` and `order_food` tasks 0.2.0 follow REQ-23 | may lower scores |
| changed | Outdoor store example gains store extras; its `expected.json` now requires them | may lower scores |
| added | `book_appointment`, `reschedule_booking`, `get_pricing` tasks; `cancel_booking` 0.2.0 covers local businesses | may lower scores |
| added | Hair salon example; traps `shop_shelf_not_store`, `phone_only_not_contact_form` | none |
| added | Ice cream shop example; trap `delivery_app_mention_not_ordering`; `request_catering` 0.2.0 covers local businesses | may lower scores |
| added | `start_trial` and `search_docs` tasks | may lower scores |
| added | SaaS scheduling example; traps `product_copy_not_booking`, `plan_renewal_not_subscribe_and_save`, `signin_not_contact` | none |
| added | False-positive trap site; traps `history_order_word_not_ordering`, `member_price_not_store_checkout`; `expected.json` may omit the `with` version | none |
| changed | Guard follows the 4 December draft: awaits registration, sets `consequentialHint`, honors cancellation, checks tool names. `registerWithBrowser` now returns a promise | none |
| changed | `expected.json`: `tools.fit` lists only `mustFind` tasks (travel stays) | none |
| added | REQ-24, mark untrusted content; rules 0.4 target the 4 December draft; outdoor store `get_reviews` tool | may lower scores |
| changed | REQ-3: set `consequentialHint`, handle cancellation, server still checks; no longer refers to a browser hook (`breaking: true`) | may lower scores |
| changed | REQ-2 scan note covers `consequentialHint` | none |
| changed | REQ-3, REQ-23 and REQ-24 scan notes say what a scan can see; demo descriptions say to ask for required choices | none |
| added | `browse_menu` task | may lower scores |
| added | Traps `catering_form_not_contact`, `gift_wording_not_gift_card` | none |
| added | Restaurant ordering example with `expected.json` | none |

## 0.3.0

First bundled release. Score impact is compared with rules v0.1.

| Change | What | Score impact |
| --- | --- | --- |
| added | REQ-18 to REQ-22 | may lower scores |
| changed | REQ-2: newsletter sign-up and rescheduling are consequential (`breaking: true`) | may lower scores |
| changed | Definitions `search_products`, `get_product`, `view_cart`, `add_to_cart`, `get_order_status` 0.2.0: money in minor units (`breaking: true`) | may lower scores |
| added | `personalData` flag on definitions | none |
| added | 25 task definitions | may lower scores |
| added | Industry ids and trap list | none |
| added | `expected.json` for the outdoor store and travel demos | none |
| added | `standard.json`, with severity, area and scan status for each rule | none |
