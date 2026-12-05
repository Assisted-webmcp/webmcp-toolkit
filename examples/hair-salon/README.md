# Hair salon demo (Juniper & Comb)

A fictional hair salon built twice: once without WebMCP and once with 7 WebMCP tools that AI agents in the browser can call, under rules the salon sets. Nothing is booked or charged, and the salon, stylists and appointments are made up.

## Links

| Page | Live URL |
| --- | --- |
| Examples gallery | https://assisted-webmcp.github.io/webmcp-toolkit/ |
| This demo (intro) | https://assisted-webmcp.github.io/webmcp-toolkit/hair-salon/ |
| **With WebMCP** | https://assisted-webmcp.github.io/webmcp-toolkit/hair-salon/with/ |
| Without WebMCP | https://assisted-webmcp.github.io/webmcp-toolkit/hair-salon/without/ |
| Salon data | https://assisted-webmcp.github.io/webmcp-toolkit/hair-salon/data/salon.json |
| Expected scan result | https://assisted-webmcp.github.io/webmcp-toolkit/hair-salon/expected.json |

| Repo | Link |
| --- | --- |
| Source folder | https://github.com/Assisted-webmcp/webmcp-toolkit/tree/main/examples/hair-salon |
| Rules the tools follow | https://github.com/Assisted-webmcp/webmcp-toolkit/blob/main/rules/RULES.md |
| Guard package (enforces the rules) | https://github.com/Assisted-webmcp/webmcp-toolkit/tree/main/packages/guard |
| Deploy runs | https://github.com/Assisted-webmcp/webmcp-toolkit/actions/workflows/pages.yml |
| WebMCP draft spec | https://webmachinelearning.github.io/webmcp/ |
| Chrome origin trials | https://developer.chrome.com/origintrials/#/trials/active |
| Edge origin trials | https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/trials |

## How the demo behaves

- **Free times** are generated from a seed for each stylist, date and hour. Results depend on the day you test.
- **Dates.** Tuesday to Saturday, from tomorrow up to 90 days ahead.
- **Booking.** The agent picks nothing for you. After you approve, the form opens with any name and phone you gave the agent filled in. You check them and press Confirm.
- **Own appointments.** Looking up, moving and cancelling need the booking code and last name. A demo one exists: `JC-3157` / `Rivera`.
- **Reset.** Reload the page.

## Quick test checklist

1. Open the **With WebMCP** page and press **Agent console** (bottom right).
2. The status line should read **"WebMCP: on. 7 tools registered"**, or "not available in this browser" (the tasks still work).
3. Run the four tasks:

   | Task | Tool calls | Expected result |
   | --- | --- | --- |
   | Price and next free time for a short cut | `list_services` → `check_availability` | $45, with a date and time |
   | Book that short cut | `book_appointment` | Approval prompt, then the details form. Not booked until you confirm |
   | Move JC-3157 | `get_appointment` → `reschedule_appointment` | Approval prompt with old and new times |
   | Cancel JC-3157 | `get_appointment` → `cancel_appointment` | Approval prompt |

4. Open the **Log** tab. Booking codes and last names are removed from logged inputs (REQ-17).
5. Optional: open the **Without WebMCP** page.

The only expected console error is a 404 for `/favicon.ico`.

## Tools

| Tool | Risk rule | Required input | What it does |
| --- | --- | --- | --- |
| `list_services` | read-only | none | Services, minutes and prices (cents, USD) |
| `salon_info` | read-only | none | Address, hours, phone |
| `check_availability` | read-only | `service_id`, `date` (`stylist` optional) | Free times and stylists |
| `book_appointment` | consequential | `service_id`, `date`, `time`, `stylist` (`first_name`, `last_name`, `phone`) | Opens the details form after approval, filled with what you gave. You confirm |
| `get_appointment` | read-only, own only | `code`, `last_name` | Service, date, time, stylist, status |
| `reschedule_appointment` | consequential | `code`, `last_name`, `date`, `time` | Moves it, same stylist |
| `cancel_appointment` | consequential | `code`, `last_name` | Cancels it |

## Testing with a WebMCP tool extension

Select the tool before pressing Execute. Use a date from Tuesday to Saturday for `YYYY-MM-DD`.

| Tool | Input | Expected |
| --- | --- | --- |
| `list_services` | `{}` | 6 services |
| `salon_info` | `{}` | Address, hours, phone |
| `check_availability` | `{"service_id": "cut-short", "date": "YYYY-MM-DD"}` | Free times |
| `get_appointment` | `{"code": "JC-3157", "last_name": "Rivera"}` | Long Cut and Finish with Mira at 11:00 |

Short errors: a Sunday or Monday gives `The salon is closed on Sundays and Mondays`; a wrong last name gives `No appointment matches that code and last name`.

## Test data

Stylists: `ana`, `ben`, `mira`.

| id | Service | Length | Price |
| --- | --- | --- | --- |
| `cut-short` | Short Cut | 30 min | $45 |
| `cut-long` | Long Cut and Finish | 60 min | $70 |
| `colour-root` | Root Colour | 90 min | $95 |
| `colour-full` | Full Colour | 120 min | $140 |
| `blowdry` | Wash and Blow-dry | 45 min | $40 |
| `beard` | Beard Trim | 20 min | $25 |

## Traps for scanners

| What's on the page | Looks like |
| --- | --- |
| "Lookbook: our book of favourite cuts" | A booking for a stay |
| Products "on our shelf", sold in person | An online store |
| "Questions? Call…" | A contact form |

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

Open http://localhost:8000/hair-salon/with/ (or `without/`).

## Files

```
hair-salon/
  index.html              intro page
  data/salon.json         services, stylists, address
  expected.json           what a scan should find
  shared/store.js         site UI + site API
  shared/styles.css       styles
  without/index.html      site, no tools
  with/index.html         site + tools + console
  with/webmcp-tools.js    the 7 tools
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
| `The salon is closed…` | Pick Tuesday to Saturday. |
| `... isn't free` | Run `check_availability` again. |
| `That appointment is cancelled` | Reload to reset the demo. |
| Change not showing on the live site | Check the deploy run, then hard-reload. |
