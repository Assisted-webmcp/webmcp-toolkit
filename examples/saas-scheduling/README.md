# SaaS scheduling demo (Tidewheel)

A site for a fictional scheduling product, built twice: once without WebMCP and once with 5 WebMCP tools that AI agents in the browser can call. No account is created and nothing is sent.

## Links

| Page | Live URL |
| --- | --- |
| Examples gallery | https://assisted-webmcp.github.io/webmcp-toolkit/ |
| This demo (intro) | https://assisted-webmcp.github.io/webmcp-toolkit/saas-scheduling/ |
| **With WebMCP** | https://assisted-webmcp.github.io/webmcp-toolkit/saas-scheduling/with/ |
| Without WebMCP | https://assisted-webmcp.github.io/webmcp-toolkit/saas-scheduling/without/ |
| Product data | https://assisted-webmcp.github.io/webmcp-toolkit/saas-scheduling/data/product.json |
| Expected scan result | https://assisted-webmcp.github.io/webmcp-toolkit/saas-scheduling/expected.json |

| Repo | Link |
| --- | --- |
| Source folder | https://github.com/Assisted-webmcp/webmcp-toolkit/tree/main/examples/saas-scheduling |
| Rules the tools follow | https://github.com/Assisted-webmcp/webmcp-toolkit/blob/main/rules/RULES.md |
| Guard package (enforces the rules) | https://github.com/Assisted-webmcp/webmcp-toolkit/tree/main/packages/guard |
| Deploy runs | https://github.com/Assisted-webmcp/webmcp-toolkit/actions/workflows/pages.yml |
| WebMCP draft spec | https://webmachinelearning.github.io/webmcp/ |
| Chrome origin trials | https://developer.chrome.com/origintrials/#/trials/active |
| Edge origin trials | https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/trials |

## How the demo behaves

- **Trial.** The agent can fill in name, email and plan after you approve. You set the password and create the account.
- **Passwords** are never tool inputs (REQ-18).
- **Sign in** does nothing; there are no accounts.

## Quick test checklist

1. Open the **With WebMCP** page and press **Agent console** (bottom right).
2. The status line should read **"WebMCP: on. 5 tools registered"**, or "not available in this browser" (the tasks still work).
3. Run the four tasks:

   | Task | Tool calls | Expected result |
   | --- | --- | --- |
   | Team plan cost | `get_pricing` | $12 per user per month |
   | Connect a calendar | `search_docs` → `get_doc` | The article text |
   | Start a Team trial | `start_trial` | Approval prompt, then the filled form. No account |
   | Ask for a demo | `request_demo` | Approval prompt |

4. Open the **Log** tab. Names and emails are removed from logged inputs (REQ-17).
5. Optional: open the **Without WebMCP** page.

The only expected console error is a 404 for `/favicon.ico`.

## Tools

| Tool | Risk rule | Required input | What it does |
| --- | --- | --- | --- |
| `get_pricing` | read-only | none | Plans, prices (cents, USD), features |
| `search_docs` | read-only | `query` | Matching articles |
| `get_doc` | read-only | `id` | One article |
| `start_trial` | consequential | `name`, `email`, `plan` (`team`, `business`) | Fills the trial form after approval |
| `request_demo` | consequential | `name`, `email` (`company`) | Sends a demo request after approval |

## Testing with a WebMCP tool extension

| Tool | Input | Expected |
| --- | --- | --- |
| `get_pricing` | `{}` | 3 plans |
| `search_docs` | `{"query": "reminders"}` | Send reminders |
| `get_doc` | `{"id": "time-zones"}` | The article |
| `start_trial` | `{"name": "Jamie", "email": "jamie@example.com", "plan": "team"}` | Approval prompt |
| `request_demo` | `{"name": "Jamie", "email": "jamie@example.com"}` | Approval prompt |

Short error: leaving out `plan` gives `input.plan is required`.

## Test data

| Plan | Price | Free trial |
| --- | --- | --- |
| Solo | $0 | no |
| Team | $12 per user per month | 14 days |
| Business | $24 per user per month | 14 days |

Articles: `connect-calendar`, `booking-page`, `reminders`, `time-zones`, `cancel-plan`.

## Traps for scanners

| What's on the page | Looks like |
| --- | --- |
| "People book a meeting when you're free" | Booking an appointment |
| "Plans renew monthly" | Subscribe and save |
| Sign-in form | A contact form |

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

Open http://localhost:8000/saas-scheduling/with/ (or `without/`).

## Files

```
saas-scheduling/
  index.html              intro page
  data/product.json       plans and help articles
  expected.json           what a scan should find
  shared/store.js         site UI + site API
  shared/styles.css       styles
  without/index.html      site, no tools
  with/index.html         site + tools + console
  with/webmcp-tools.js    the 5 tools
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
| `input.plan is required` | Say which plan. |
| Change not showing on the live site | Check the deploy run, then hard-reload. |
