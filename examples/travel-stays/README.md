# Travel stays demo (Harbor & Pine Stays)

A fictional boutique-stays site (cabins, cottages, hotels and B&Bs) built twice: once without WebMCP and once with 9 WebMCP tools that AI agents in the browser can call, under rules the site sets. Nothing can be booked, no payment is taken, and all stays, places and bookings are made up.

## Links

| Page | Live URL |
| --- | --- |
| Examples gallery | https://assisted-webmcp.github.io/webmcp-toolkit/ |
| This demo (intro) | https://assisted-webmcp.github.io/webmcp-toolkit/travel-stays/ |
| **With WebMCP** | https://assisted-webmcp.github.io/webmcp-toolkit/travel-stays/with/ |
| Without WebMCP | https://assisted-webmcp.github.io/webmcp-toolkit/travel-stays/without/ |
| Stay data | https://assisted-webmcp.github.io/webmcp-toolkit/travel-stays/data/stays.json |

| Repo | Link |
| --- | --- |
| Source folder | https://github.com/Assisted-webmcp/webmcp-toolkit/tree/main/examples/travel-stays |
| Rules the tools follow | https://github.com/Assisted-webmcp/webmcp-toolkit/blob/main/rules/RULES.md |
| Guard package (enforces the rules) | https://github.com/Assisted-webmcp/webmcp-toolkit/tree/main/packages/guard |
| Deploy runs | https://github.com/Assisted-webmcp/webmcp-toolkit/actions/workflows/pages.yml |
| WebMCP draft spec | https://webmachinelearning.github.io/webmcp/ |
| Chrome origin trials | https://developer.chrome.com/origintrials/#/trials/active |
| Edge origin trials | https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/trials |

## How the demo behaves

- **Dates.** Search by check-in, check-out and guests. Dates are relative to today, so the demo never goes stale. Stays are limited to 14 nights and 365 days ahead, and cabins and cottages need at least 2 nights.
- **Availability is generated, not real.** Each night is free or not based on a fixed seed for the property and date, so results are stable for a given date. They change from day to day, so **results that depend on dates are different every time you test**. Fridays and Saturdays are busier and cost 10 to 15% more.
- **Live price.** Every quote adds up the nights, the cleaning fee and taxes at the moment it's asked for.
- **Trip, booking, My bookings.** Hold up to 3 stays in a trip, check out (no payment is taken), then look up or cancel a booking with its code plus last name. A demo booking already exists: `HP-48213` / `Rivera`, check-in 21 days from today.
- **Cancellation.** Free cancellation gives a full refund before the deadline and loses the first night after it. Some stays are non-refundable.

## Quick test checklist

1. Open the **With WebMCP** page and press **Agent console** (bottom right).
2. Read the status line:
   - **"WebMCP: on. 9 tools registered"**: the browser exposes WebMCP, and browser agents and extensions can call the tools.
   - **"not available in this browser"**: WebMCP is off. The console tasks still work. See [WebMCP in Chrome](#webmcp-in-chrome).
3. On the **Tasks** tab, run all four tasks and check the results. The first weekend with space is picked for you, so dates and prices differ from day to day.

   | Task | Tool calls | Expected result |
   | --- | --- | --- |
   | Find a pet-friendly cabin on the Oregon coast for 2 people on an upcoming weekend, under $250 a night | `search_stays` → `check_availability` | Driftwood Cabin or Spruce Hollow Cabin (the only pet-friendly coast cabins under $250 for 2), with Fri to Sun dates, a total with fees and taxes, and its cancellation terms |
   | Hold a Lake Tahoe stay with a hot tub for 4 people on an upcoming weekend | `search_stays` → `hold_room` | Pinecrest Ski Cabin or Snowline Cabin held. The Trip count in the header goes to 1. Nothing is booked. |
   | Check out for me | `view_trip` → `start_checkout` | Confirmation prompt appears with the trip total. **Approve** opens Checkout, **Decline** stops. If the trip is empty, the task holds the cheapest free stay for 2 first. |
   | Cancel my booking HP-48213 (last name Rivera) | `get_booking_status` → `cancel_booking` | Prompt shows the stay, its dates and the refund (a full refund, about $530 to $595 depending on the dates). **Approve** cancels it, **Decline** leaves it as it is. Once cancelled, running it again says it's already cancelled until you reload the page. |

4. Open the **Log** tab. Each call shows its time, source (`demo console` or `browser agent`), rule and outcome. Checkout and cancel entries show "Traveler approved" or "Traveler declined". Booking codes and last names are removed from the logged inputs (REQ-17).
5. Optional: open the **Without WebMCP** page. It's the same site with no agent console and no tools.

The only expected console error is a 404 for `/favicon.ico`.

## Tools

Tool results give money as integer cents with `"currency": "USD"` (`34900` is $349.00), following rule REQ-20. Price filters you pass in, and everything shown on the page, are in dollars.

| Tool | Risk rule | Required input | What it does |
| --- | --- | --- | --- |
| `search_stays` | read-only: runs straight away | none | Finds stays by plain English or filters. With dates, returns only stays free on every night, with totals. Shows the results on the page. |
| `get_stay` | read-only | `id` | Full details, fees and cancellation terms, and opens the stay's page |
| `compare_stays` | read-only | `ids` (2 to 4) | Side-by-side summary. Add `check_in` and `check_out` to include totals and availability. |
| `check_availability` | read-only | `id`, `check_in`, `check_out` (`guests` optional) | Live availability, total (nights, cleaning fee, taxes) and cancellation terms. Not for searching. |
| `view_trip` | read-only | none | Held stays, dates, totals |
| `get_booking_status` | read-only, own bookings only | `code`, `last_name` | Status, stay, dates, guests, total and free-cancellation deadline. No contact details (REQ-7, REQ-8). |
| `hold_room` | reversible: runs, shown on page | `id`, `check_in`, `check_out`, `guests` | Holds a stay in the trip. Nothing is charged. Needs dates that were free. |
| `start_checkout` | consequential: traveler must approve | none (`name`, `email`) | Asks the traveler on the page, then opens checkout with any details they gave filled in. Never pays or books (REQ-4). |
| `cancel_booking` | consequential: traveler must approve | `code`, `last_name` | Asks the traveler on the page, showing the refund, then cancels their own booking. |

The tools are defined in `with/webmcp-tools.js`. The rules (risk levels, confirmation, declined-stays-declined, input checks, rate limit, log) and the code that depends on the WebMCP draft API come from [`packages/guard`](../../packages/guard/), through the `with/guard` symlink. The Pages workflow swaps in a real copy when it deploys.

## Testing with a WebMCP tool extension

Inspector-style extensions usually show a **tool dropdown**, an **input box** and an **Execute** button.

- The input goes **straight to the tool you selected**. No model reads it, so pick the right tool first.
- The dropdown may be sorted alphabetically, which puts **`cancel_booking` first**. If you press Execute without changing it, you'll get a `cancel_booking` error (or, with valid input, its approval prompt).
- If the extension has a separate prompt or model mode, that's where an agent chooses the tool for you.

Inputs to paste. Results that don't depend on dates are the same every day:

| Tool | Input | Expected |
| --- | --- | --- |
| `search_stays` | `{"destination": "tahoe", "type": "hotel"}` | 3 hotels: Emerald Bay Lodge, Stateline Studio Hotel, Sierra Pine Motor Lodge |
| `search_stays` | `pet-friendly cabin` | 7 cabins that take pets |
| `search_stays` | `{"query": "hot tub near tahoe for 4 people"}` | Pinecrest Ski Cabin, Snowline Cabin |
| `search_stays` | `{"query": "cheapest B&B in the hudson valley"}` | The Maple & Mill B&B |
| `search_stays` | `{"query": "under $120 a night"}` | Seastack Studio, Sierra Pine Motor Lodge, Kingston Corner Inn |
| `search_stays` | `{"query": "waterfront free cancellation"}` | 6 stays: Driftwood Cabin, Haystack Cottage, Lighthouse Row Rental, Emerald Bay Lodge, Meeks Bay Boathouse, Willow Ferry Cottage |
| `search_stays` | `{"query": "pet-friendly cabin on the coast for 2 people next weekend under $250 a night"}` | Depends on the date: Driftwood or Spruce Hollow if free, otherwise 0 results |
| `get_stay` | `{"id": "tahoe-meeks-bay-boathouse"}` | Meeks Bay Boathouse, $340 a night, sleeps 5, and the page opens it |
| `compare_stays` | `{"ids": ["coast-seastack-studio", "tahoe-meeks-bay-boathouse"]}` | Both side by side: $119 non-refundable and $340 with free cancellation |
| `check_availability` | `{"id": "coast-driftwood-cabin", "check_in": "YYYY-MM-DD", "check_out": "YYYY-MM-DD", "guests": 2}` | Use two dates 2 to 4 weeks ahead. Gives `available` true or false, and the total if free. |
| `hold_room` | same input as above, with a date range where `available` was true | Trip count goes to 1 and the page opens the trip |
| `view_trip` | `{}` | Held stays and totals |
| `start_checkout` | `{}` | Confirmation prompt on the page (the trip must not be empty) |
| `get_booking_status` | `{"code": "HP-48213", "last_name": "Rivera"}` | Confirmed, Driftwood Cabin at Short Sands, 2 nights, 3 guests, check-in 21 days from today |
| `cancel_booking` | `{"code": "HP-48213", "last_name": "Rivera"}` | Prompt with the refund. Approve to cancel. |

Inputs that should return a short error:

| Tool | Input | Error |
| --- | --- | --- |
| `search_stays` | `{"colour": "red"}` | `input.colour is not a known field` |
| `search_stays` | `{"destination": "mars"}` | `input.destination must be one of: coast, tahoe, hudson` |
| `check_availability` | `{"id": "coast-tidepool-inn", "check_in": "…", "check_out": "…", "guests": 4}` | `Tidepool Inn sleeps up to 3 guests` |
| `check_availability` | any stay with `"check_in": "2020-01-01", "check_out": "2020-01-03"` | `Check-in can't be in the past` |
| `check_availability` | `coast-driftwood-cabin` with a 1-night stay | `Driftwood Cabin at Short Sands needs at least 2 nights` |
| `get_booking_status` | `{"code": "HP-48213", "last_name": "Smith"}` | `No booking matches that code and last name` |
| `cancel_booking` | wrong last name | Same error, and **no prompt** appears |
| `start_checkout` | `{}` with an empty trip | `Trip is empty` |

`search_stays` reads plain English for:

- **Destination:** coast (oregon coast, cannon beach), tahoe, hudson (hudson valley, catskills)
- **Type:** cabin or lodge, cottage or farmhouse, hotel or inn, B&B
- **Guests:** "2 guests", "for 4", "family of 5", "couple", "solo"
- **Price:** "under $200 a night"
- **Dates:** "this weekend", "next weekend", "Dec 12-14", "from Jan 5" with "3 nights"
- **Other filters:** "pet-friendly", "free cancellation", amenities (hot tub, fireplace, kitchen, wifi, parking, EV charger, waterfront, breakfast)
- **Sorting:** "cheapest", "best rated"

Leftover words become keywords, and the result's `filters_applied` shows how the text was read. Other tools need a JSON object and return an error that shows what's wrong.

## Test data

24 fictional stays in 3 destinations. Availability is generated per date (see [How the demo behaves](#how-the-demo-behaves)). Prices are per night before fees and taxes. Fri and Sat nights cost 15% more for cabins and cottages, 10% more for hotels and B&Bs. Cabins have a $110 cleaning fee and cottages $90. Lodging tax is 11% on the coast, 12% at Tahoe and 8.5% in the Hudson Valley.

| id | Name | Destination | Type | Price | Sleeps | Bedrooms | Pets | Cancellation | Min nights |
|---|---|---|---|---|---|---|---|---|---|
| `coast-driftwood-cabin` | Driftwood Cabin at Short Sands | Oregon Coast | cabin | $185 | 4 | 2 | yes | 7 days | 2 |
| `coast-tidepool-inn` | Tidepool Inn | Oregon Coast | hotel | $149 | 3 | 1 | no | 2 days | 1 |
| `coast-haystack-cottage` | Haystack Cottage | Oregon Coast | cottage | $215 | 4 | 2 | yes | 7 days | 2 |
| `coast-gull-and-lantern-bnb` | The Gull & Lantern B&B | Oregon Coast | bnb | $165 | 2 | 1 | no | 2 days | 1 |
| `coast-cedar-cove-lodge` | Cedar Cove Lodge | Oregon Coast | cabin | $260 | 6 | 3 | yes | 7 days | 2 |
| `coast-seastack-studio` | Seastack Studio | Oregon Coast | hotel | $119 | 2 | 1 | no | non-refundable | 1 |
| `coast-lighthouse-row-rental` | Lighthouse Row Rental | Oregon Coast | cottage | $175 | 5 | 2 | yes | 2 days | 2 |
| `coast-spruce-hollow-cabin` | Spruce Hollow Cabin | Oregon Coast | cabin | $138 | 2 | 1 | yes | 7 days | 2 |
| `tahoe-pinecrest-ski-cabin` | Pinecrest Ski Cabin | Lake Tahoe | cabin | $295 | 8 | 4 | yes | 7 days | 2 |
| `tahoe-emerald-bay-lodge` | Emerald Bay Lodge | Lake Tahoe | hotel | $245 | 4 | 1 | no | 2 days | 1 |
| `tahoe-truckee-trail-cottage` | Truckee Trail Cottage | Lake Tahoe | cottage | $189 | 4 | 2 | yes | 2 days | 2 |
| `tahoe-alpenglow-bnb` | Alpenglow B&B | Lake Tahoe | bnb | $210 | 2 | 1 | no | 7 days | 1 |
| `tahoe-stateline-studio-hotel` | Stateline Studio Hotel | Lake Tahoe | hotel | $129 | 2 | 1 | no | non-refundable | 1 |
| `tahoe-snowline-cabin` | Snowline Cabin | Lake Tahoe | cabin | $225 | 6 | 3 | yes | 7 days | 2 |
| `tahoe-meeks-bay-boathouse` | Meeks Bay Boathouse | Lake Tahoe | cottage | $340 | 5 | 2 | no | 7 days | 2 |
| `tahoe-sierra-pine-motor-lodge` | Sierra Pine Motor Lodge | Lake Tahoe | hotel | $99 | 4 | 1 | yes | non-refundable | 1 |
| `hudson-orchard-hill-farmhouse` | Orchard Hill Farmhouse | Hudson Valley | cottage | $205 | 6 | 3 | yes | 7 days | 2 |
| `hudson-catskill-creek-cabin` | Catskill Creek Cabin | Hudson Valley | cabin | $155 | 4 | 2 | yes | 7 days | 2 |
| `hudson-maple-and-mill-bnb` | The Maple & Mill B&B | Hudson Valley | bnb | $175 | 2 | 1 | no | 2 days | 1 |
| `hudson-riverbend-hotel` | Riverbend Hotel | Hudson Valley | hotel | $139 | 3 | 1 | no | 2 days | 1 |
| `hudson-stone-wall-barn-loft` | Stone Wall Barn Loft | Hudson Valley | cottage | $230 | 4 | 2 | yes | 7 days | 2 |
| `hudson-bear-mountain-retreat` | Bear Mountain Retreat | Hudson Valley | cabin | $189 | 8 | 4 | yes | 7 days | 2 |
| `hudson-kingston-corner-inn` | Kingston Corner Inn | Hudson Valley | hotel | $115 | 2 | 1 | no | non-refundable | 1 |
| `hudson-willow-ferry-cottage` | Willow Ferry Cottage | Hudson Valley | cottage | $165 | 3 | 1 | yes | 2 days | 2 |

Handy edge cases:

- `coast-seastack-studio`, `tahoe-stateline-studio-hotel`, `tahoe-sierra-pine-motor-lodge` and `hudson-kingston-corner-inn` are non-refundable.
- `coast-tidepool-inn` sleeps only 3, so 4 guests is an error. `tahoe-pinecrest-ski-cabin` and `hudson-bear-mountain-retreat` sleep 8, the most.
- `tahoe-meeks-bay-boathouse` is the most expensive at $340 a night.
- Cabins and cottages reject 1-night stays.
- The seeded booking `HP-48213` / `Rivera` is for Driftwood Cabin, 3 guests, 2 nights, check-in 21 days from today, with free cancellation until 7 days before.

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

- http://localhost:8000/travel-stays/with/
- http://localhost:8000/travel-stays/without/

There's no build step. Edit the files and reload. The `with/guard` symlink points at `packages/guard/src`, so serve from `examples/` of a full checkout.

## Files

```
travel-stays/
  index.html              intro page linking both versions
  data/stays.json         24 stays, 3 destinations, tax rates, amenities
  shared/store.js         site UI + site API (search with plain-English parsing, quotes, trip, bookings)
  shared/styles.css       styles for both versions
  without/index.html      site, no tools
  with/index.html         site + tools + console (origin trial tokens go here)
  with/webmcp-tools.js    the 9 tool definitions
  with/guard              symlink to packages/guard/src (rules, confirmation prompt, log, browser registration)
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
| Extension always runs `cancel_booking` | The dropdown defaults to the first tool alphabetically. Select the tool you want. |
| `search_stays` finds nothing | Availability is generated per date. Try other dates or drop the dates. |
| `Not available for: …` from `hold_room` | Those nights aren't free. Use dates where `check_availability` said `available: true`. |
| `Check-in can't be in the past` | Use dates from today onward, within 365 days. |
| `needs at least 2 nights` | Cabins and cottages need 2 nights. |
| `Trip is empty` from `start_checkout` | Hold a stay first, or run the "Check out for me" task, which holds one if the trip is empty. |
| `That booking is already cancelled` | The demo booking was already cancelled this session. Reload the page to reset it. |
| Console says WebMCP "not available" | See [WebMCP in Chrome](#webmcp-in-chrome). The console tasks still work. |
| Change not showing on the live site | Check the deploy run, then hard-reload (Cmd+Shift+R). |
