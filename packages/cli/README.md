# webmcp-check

Checks WebMCP tool definition files against the [rules](../../rules/RULES.md) that can be judged from the file alone. Zero dependencies, no server, no build step. Version 0.1.0 · not published to npm yet.

```sh
node packages/cli/bin/webmcp-check.js definitions/        # a folder (skips tasks/ and schemas)
node packages/cli/bin/webmcp-check.js my-tool.json --json # one file, machine-readable
node packages/cli/bin/webmcp-check.js definitions/ --strict # warnings fail too
```

Exit code: `0` pass, `1` problems found, `2` bad usage. Use it in CI.

## What it checks

| Rule | Check | Level |
| --- | --- | --- |
| REQ-2 | `risk` is `read-only`, `reversible` or `consequential` | error |
| REQ-3 | consequential tools have a `confirmation` title and message | error |
| REQ-4 | implementation doesn't POST to a checkout/order endpoint | error |
| REQ-10 | description is at least 40 characters, not counting outer spaces; `outputSchema` is an object schema whose `oneOf` allows `{error}`. Warns if it describes no properties | error / warn |
| REQ-20 | warns when an amount in `outputSchema` is not an integer | warn |
| REQ-11 | object schema, `additionalProperties: false`, typed inputs. Warns on unbounded text, numbers and arrays | error / warn |
| REQ-12 | warns when `limits.callsPerMinute` is missing or `maxResults` is over 20 | warn |
| REQ-15 | `specDraft` is a `YYYY-MM-DD` date | error |
| REQ-18 | no input named like a password, card or health field | error |
| REQ-19 | warns when the name suggests two actions in one tool | warn |
| REQ-22 | warns when a date-like input isn't `format: "date"` | warn |
| rules | `rules` is listed and holds valid IDs; warns if REQ-2, REQ-3 or REQ-11 are missing | error / warn |

## What it can't check

Rules about what a tool does when it runs (REQ-4 beyond the endpoint, REQ-7, 8, 9, 13, 17, 23) need the site or its tests. A pass here is not a pass against the rules. It catches the mistakes visible in the definition.

```sh
npm test --prefix packages/cli
```
