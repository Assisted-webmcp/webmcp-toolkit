# Harbor & Pine Stays

A fictional boutique-stays site (cabins, cottages, hotels and B&Bs) used to demo WebMCP for travel. Everything is made up and nothing can be booked.

The same site is built twice: [`without/`](without/) has no tools, [`with/`](with/) registers 9 WebMCP tools on top of it.

## What's here

| Path | What it is |
| --- | --- |
| `data/stays.json` | 24 fictional stays in 3 destinations (Oregon Coast, Lake Tahoe, Hudson Valley): price, guests, amenities, pets, cancellation rule |
| `shared/store.js` | The site and a small site API that the UI and the tools both use |
| `shared/styles.css` | Styles |
| `without/index.html` | The site with no tools |
| `with/webmcp-tools.js` | The 9 tool definitions. Rules, the confirmation prompt, the log and browser registration come from [`packages/guard`](../../packages/guard/), through the `with/guard` symlink (the Pages workflow swaps in a real copy) |
| `with/agent-console.js` | A demo console that runs scripted agent tasks with the same tools, so the demo works in any browser |

## How it behaves

- **Dates.** Search by check-in, check-out and guests. Dates are relative to today, so the demo never goes stale. Stays are limited to 14 nights and 365 days ahead.
- **Availability is generated, not real.** Each night is available or not based on a fixed seed for the property and date, so results are stable. Fridays and Saturdays are busier and cost 10 to 15% more.
- **Live price.** Every quote adds up the nights, the cleaning fee and taxes at the moment it's asked for.
- **Plain-English search.** The search box understands things like "pet-friendly cabin on the coast, 2 guests, under $200 a night, next weekend" or "hot tub near tahoe dec 12-14". It handles `this weekend`, `next weekend`, `Dec 12-14`, `from Jan 5` with `N nights`, guests, price, pets, free cancellation, amenities, destination and type.
- **Trip, booking, bookings.** Hold stays in a trip (up to 3), check out (no payment is taken), then look up or cancel a booking with its code plus last name. A demo booking is there already: `HP-48213` / `Rivera`.
- **Cancellation.** Free cancellation gives a full refund before the deadline and loses the first night after it. Some stays are non-refundable.

## Run it locally

Serve the `examples/` folder with any static server, for example `python3 -m http.server` from `examples/`, then open `/travel-stays/without/`.

## The tools

| Tool | Risk | What an agent can do |
| --- | --- | --- |
| `search_stays` | read-only | Search by plain English or filters; with dates, only stays free on every night, with the total |
| `get_stay` | read-only | Full details and cancellation terms |
| `compare_stays` | read-only | Compare 2 to 4 stays, optionally for dates |
| `check_availability` | read-only | Live availability and total for dates and guests |
| `view_trip` | read-only | See held stays and totals |
| `get_booking_status` | read-only, own bookings only | Status of a booking, found by code plus last name. No contact details (REQ-7, REQ-8) |
| `hold_room` | reversible | Hold a stay in the trip. Nothing is charged |
| `start_checkout` | consequential | Open checkout after the traveler approves. The agent never pays or books (REQ-4) |
| `cancel_booking` | consequential | Cancel the traveler's own booking after they approve a prompt showing the refund |

## WebMCP in the browser

`with/index.html` carries the same Chrome origin-trial token as the outdoor store (see [`../README.md`](../README.md)). The demo console works in any browser.
