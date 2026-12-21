# WebMCP Toolkit

Open-source definitions, rules and examples for making websites work with AI agents through [WebMCP](https://webmachinelearning.github.io/webmcp/), the draft web standard that lets a page offer tools to the AI agent in a person's browser.

From [Assisted WebMCP](https://github.com/Assisted-webmcp).

**Try it:** [live demos](https://assisted-webmcp.github.io/webmcp-toolkit/) of a shop, a travel site, a restaurant, a salon, an ice cream shop and a software product, each built with and without WebMCP.

## What's here

| Folder | What it is |
| --- | --- |
| [`examples/`](examples/) | Live demos, each built with and without WebMCP: an [outdoor store](https://assisted-webmcp.github.io/webmcp-toolkit/outdoor-store/) (shopping), a [boutique stays site](https://assisted-webmcp.github.io/webmcp-toolkit/travel-stays/) (travel), a [restaurant](https://assisted-webmcp.github.io/webmcp-toolkit/restaurant-ordering/) (food ordering), a [hair salon](https://assisted-webmcp.github.io/webmcp-toolkit/hair-salon/) (appointments), an [ice cream shop](https://assisted-webmcp.github.io/webmcp-toolkit/ice-cream-shop/) (local business) and a [SaaS product](https://assisted-webmcp.github.io/webmcp-toolkit/saas-scheduling/) (software). [All examples](https://assisted-webmcp.github.io/webmcp-toolkit/) |
| [`definitions/`](definitions/) | Ready-made tool definitions, starting with WooCommerce: search, product details, stock, cart, order status and checkout. [`tasks/`](definitions/tasks/) describes common tasks independent of platform |
| [`rules/RULES.md`](rules/RULES.md) | 23 rules for safe, useful tools: read-only first, confirmation for risky actions, agents never pay, only the person's own data |
| [`packages/guard/`](packages/guard/) | A small JavaScript wrapper that enforces the rules around each tool: risk levels, on-page confirmation, input checks, rate limits and a log. Not on npm yet. |
| [`packages/cli/`](packages/cli/) | `webmcp-check`: checks tool definition files against the rules that can be verified from the file. Runs locally or in CI, no server |
| [`packages/guard-server/`](packages/guard-server/) | A small reference server that refuses consequential cart changes without a valid, single-use approval token. Run it beside your store or copy its token module |

## Releases

The rules and definitions are released together as `standard-vX.Y.Z`. **Pin a release, not `main`:** `main` can be ahead of the latest release while still showing its version number.

Each [release](https://github.com/Assisted-webmcp/webmcp-toolkit/releases) has `standard.json` (the machine-readable list, with the commit), a `.tar.gz` with the rules, definitions and schemas, and `SHA256SUMS`:

```sh
mkdir webmcp-standard && cd webmcp-standard
gh release download standard-v0.5.0 -R Assisted-webmcp/webmcp-toolkit
shasum -a 256 -c SHA256SUMS
tar -xzf webmcp-standard-0.5.0.tar.gz
```

To publish a release, raise `VERSION`, update [CHANGELOG.md](CHANGELOG.md), run `node scripts/build-standard.mjs`, and merge to `main`.

## How it works

1. A site registers tools: small functions with a name, a description and an input schema.
2. A person asks their browser's agent to do something, such as "find a 2-person tent I can pick up Saturday."
3. The agent calls the site's tools instead of clicking through pages. Read-only tools answer straight away. Risky actions, like checkout, pause for the person to approve on the page.

## Status

WebMCP is a W3C Community Group draft, and browsers are testing it in origin trials (Chrome and Edge, through 30 March 2027). Every definition records the draft it targets (`specDraft`), and will be updated as the spec changes.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Apache-2.0. See [LICENSE](LICENSE).
