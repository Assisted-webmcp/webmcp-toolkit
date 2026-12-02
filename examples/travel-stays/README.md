# Harbor & Pine Stays

A fictional boutique-stays site (cabins, cottages, hotels and B&Bs) used to demo WebMCP for travel. Everything is made up and nothing can be booked.

This folder has the site without WebMCP: [`without/`](without/). The version with tools comes next.

## What's here

| Path | What it is |
| --- | --- |
| `data/stays.json` | 24 fictional stays in 3 destinations (Oregon Coast, Lake Tahoe, Hudson Valley): price, guests, amenities, pets, cancellation rule |
| `shared/store.js` | The site and a small site API that the UI (and later the tools) use |
| `shared/styles.css` | Styles |
| `without/index.html` | The site with no tools |

## How it behaves

- **Dates.** Search by check-in, check-out and guests. Dates are relative to today, so the demo never goes stale. Stays are limited to 14 nights and 365 days ahead.
- **Availability is generated, not real.** Each night is available or not based on a fixed seed for the property and date, so results are stable. Fridays and Saturdays are busier and cost 10 to 15% more.
- **Live price.** Every quote adds up the nights, the cleaning fee and taxes at the moment it's asked for.
- **Plain-English search.** The search box understands things like "pet-friendly cabin on the coast, 2 guests, under $200 a night, next weekend" or "hot tub near tahoe dec 12-14". It handles `this weekend`, `next weekend`, `Dec 12-14`, `from Jan 5` with `N nights`, guests, price, pets, free cancellation, amenities, destination and type.
- **Trip, booking, bookings.** Hold stays in a trip (up to 3), check out (no payment is taken), then look up or cancel a booking with its code plus last name. A demo booking is there already: `HP-48213` / `Rivera`.
- **Cancellation.** Free cancellation gives a full refund before the deadline and loses the first night after it. Some stays are non-refundable.

## Run it locally

Serve the `examples/` folder with any static server, for example `python3 -m http.server` from `examples/`, then open `/travel-stays/without/`.
