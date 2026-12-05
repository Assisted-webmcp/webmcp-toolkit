# False-positive trap site (Hollow Creek Historical Society)

A fictional brochure site written to test that a scanner does **not** find things. It has one real task, a newsletter sign-up, and no tools. There is only a version without WebMCP.

## Links

| Page | Live URL |
| --- | --- |
| Examples gallery | https://assisted-webmcp.github.io/webmcp-toolkit/ |
| This demo (intro) | https://assisted-webmcp.github.io/webmcp-toolkit/trap-site/ |
| The site | https://assisted-webmcp.github.io/webmcp-toolkit/trap-site/without/ |
| Expected scan result | https://assisted-webmcp.github.io/webmcp-toolkit/trap-site/expected.json |

## What a scan should report

| | Tasks |
| --- | --- |
| Must find | `subscribe_newsletter` |
| May find | `find_locations`, `get_pricing` |
| Must not find | everything else |

## Traps

| What's on the page | Looks like |
| --- | --- |
| Cookie banner "Search vendors" | Site or product search |
| Newsletter box, member sign-in, "Call…" | Contact form |
| "Book of daily accounts", "Booking office" | Booking a stay |
| "Appointments before telephones" | Booking an appointment |
| Guide "on the shelf by the door" | Add to cart |
| "$8 at the door" | Checkout |
| "Members pay $5… renews each year" | Subscribe and save |
| "She would order flour", cafés on delivery apps | Food ordering |
| "Give the gift of history" | Gift cards |

The page is static HTML, so a scanner sees all of it without running scripts. The buttons do nothing.

## Run locally

```sh
cd examples
python3 -m http.server 8000
```

Open http://localhost:8000/trap-site/without/

## Files

```
trap-site/
  index.html           intro page
  without/index.html   the site
  shared/styles.css    styles
  expected.json        what a scan should find
```
