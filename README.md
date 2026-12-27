# The Executive AI Vendor Atlas

A free tool that helps an executive answer one question: which AI vendors are
worth your money? Find vendors by problem, explore them on a map, compare a
shortlist, and take a buying brief to the leadership team. Curated by
[Liat Ben-Zur, LBZ Advisory](https://liatbenzur.com).

**Live site:** https://aiatlas.liatbenzur.com

Building on this or testing it? Start with [AGENTS.md](AGENTS.md).

It is a static site: no build step, no framework, no server code. The page
reads `vendors.json` and `guidance.json` when it loads and draws everything
from them.

```
index.html            page shell, search and social tags
styles.css            all styling, on the LBZ design tokens, and the print layout
vendors.json          the facts: vendors, results, prices, ratings and their links
guidance.json         the wording: problems in plain language, software people own
assets/marks/         one PNG per vendor, named <vendor-id>.png
assets/lbz-logo.png   the LBZ Advisory logo in the header
assets/og-image.png   the preview image shown when the link is shared
js/main.js            finder, profile, shortlist, contracts panel, routing
js/map.js             islands, camera, pins, label placement
js/data.js            reads the two JSON files and matches vendors to answers
js/marks.js           vendor marks, with a monogram when a PNG is missing
js/shortlist.js       the saved shortlist (localStorage)
js/calculator.js      the annual AI customer support usage estimate
js/contact.js         links to the LBZ contact form
js/brief.js           the printed buying brief
js/insight.js         what separates a shortlist, and what is still unknown
js/analytics.js       safe Atlas event dimensions
js/comparison.js      swipe, keyboard and button navigation
lbz-measure.js        common measurement contract (live collection disabled)
website-kit/          copy and pictures for liatbenzur.com (not served)
robots.txt            lets search engines in and points to the sitemap
sitemap.xml           the one public address
vercel.json           tells Vercel to serve the files as they are
.vercelignore         keeps the tests, notes and website kit off the public site
tests/                the browser test suite (see AGENTS.md)
```

## 1. Deploy to Vercel

1. Import this repository in Vercel, or run `vercel --prod` from inside it.
2. Settings: Framework Preset **Other**, Build Command **empty**. `vercel.json`
   already sets both.
3. Deploy. Once the repository is connected, every push to `main` goes live.

### Domain

The search and social tags name `https://aiatlas.liatbenzur.com` as the site's
address, and so does the printed brief. `atlas.liatbenzur.com` still works. To
set both up:

1. In Vercel, open the project's **Settings > Domains** and add both.
2. Set `atlas.liatbenzur.com` to **redirect** to `aiatlas.liatbenzur.com`.
3. Add the DNS records Vercel shows you for each one.

To use a single address instead, replace the other one everywhere: `index.html`
(canonical link, `og:url`, `og:image`, `twitter:image`, and two places in the
JSON-LD block), `robots.txt`, `sitemap.xml` and `RUNNING_LINE` in `js/brief.js`. The tags must name the
address the site is really served from, or search engines and link previews will
point at a page that is not there.

### After the first deploy

- Paste the address into the [LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/)
  and check that the preview image appears.
- Run it through Google's [Rich Results Test](https://search.google.com/test/rich-results)
  and check that one Dataset is found. It may suggest adding a `license`; add
  one to the JSON-LD block if you decide on terms for reusing the data.

## 2. Preview on your own computer

The page fetches `vendors.json`, so open it through a local server, not by
double-clicking `index.html`:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## 3. Measurement and privacy

This release does not activate production tracking. It has no analytics SDK,
network endpoint or analytics storage. The common LBZ runtime accepts an
explicit opt-in on loopback for synthetic tests only. Production activation
requires the central owner’s adapter, a separate review, approval, a new build
and a new checksum. Keep these files together. Do not add a second tracker.

Run `node tests/readiness.mjs` to check the business logic offline. The
`launch:analytics` browser test supplies a synthetic bridge on localhost,
rejects duplicate activations and distinguishes a print request from a file
download. The private evidence package records journey definitions and tests.

An Atlas activation requires an explicit business problem choice or profile
open. Completion requires viewing at least two vendors in the user’s own
saved comparison after activation. Read-only shared lists, loading links,
scrolling and printing alone cannot complete the funnel. Sharing is an
attempt, a successful clipboard write or a manual recovery. Only an opened
marked link establishes a recipient arrival.

The host must never transmit URLs, arbitrary query strings, profile or
software names, shortlist contents or calculator values to reporting.
`lab_scenario` can only reach the contact form after the user selects the
existing checkbox. Exclude it from analytics even then. The incoming campaign,
last product and invitation placement have separate meanings. A click is not
a delivered inquiry.

## 4. The 60-day refresh

1. **Check the links.** This lists every result, rating, price and ownership link
   that does not answer normally. Some sites refuse scripts (403 or 429), so open those by hand
   before you call them stale.

   ```bash
   python3 -c "import json; [print(u) for v in json.load(open('vendors.json'))['vendors'] for u in [p['source_url'] for p in v['proof_points']]+[v.get(k) for k in ('rating_source_url','pricing_source_url','ownership_source_url')] if u]" | sort -u | while read -r u; do c=$(curl -sIL -A "Mozilla/5.0" -m 20 -o /dev/null -w "%{http_code}" "$u"); [ "$c" = 200 ] || echo "$c $u"; done
   ```

2. **Edit `vendors.json`.** Keep the field names. A vendor needs an `id`, a
   `name`, a `primary_function` and at least one proof point with a customer, an
   outcome and a `source_url`, or it is left off the map. Keep the `id` of a
   vendor that stays, because shared links and saved shortlists use it.
   These fields are optional but shown when present: `rating_source_url` and
   `pricing_source_url` link the rating and the price. `pricing_under_review: true`
   tells readers the price is being rechecked; remove it once the price is right.
   `ownership_note` with `ownership_source_url` shows an ownership change.
3. **Update `metadata`:** `version`, `last_updated` (`YYYY-MM`) and
   `total_vendors`. `version` can be a quarter (`2027-Q1`, shown as "Q1 2027
   edition") or a month (`2027-02`, shown as "February 2027 edition").
4. **Update two lines in `index.html`:** `version` and `dateModified` in the
   JSON-LD block, to match `metadata`.
5. **Add marks.** For each new vendor, save a square PNG, 96×96 or larger, as
   `assets/marks/<vendor-id>.png`. This lists the ones still missing:

   ```bash
   python3 -c "import json,os; [print(v['id']) for v in json.load(open('vendors.json'))['vendors'] if not os.path.exists('assets/marks/'+v['id']+'.png')]"
   ```

   A vendor with no PNG still appears everywhere, with a two-letter monogram.
6. **Check pricing guardrails.** Names in `representative_vendors` must match
   vendor names exactly. That match is what puts a guardrail on a vendor's
   profile and printed brief.
7. **Preview, then deploy.** Look at the map, one new profile and one printed
   brief. Visitors get the new data on their next visit.

### Problems and buying notes

`guidance.json` gives each `sub_category` a `goal`: the problem in plain words,
such as "Resolve customer issues without adding headcount". A new category needs
one. A problem can also carry buying notes in Liat's voice:

```json
"notes": { "status": "approved", "ask": "...", "why": "...", "pilot": "...", "elsewhere": "..." }
```

`ask` is the one question to put to the vendor, and every problem needs one.
`why` is optional, and so is `ask_label`, for a question meant for someone else.
They appear with the matches, on every profile and in the buying brief. Add only
notes that Liat has approved. The file is public, so drafts do not belong in it.

If you change or add a business function, also edit the description in the
JSON-LD block and the `<noscript>` text in `index.html`.

## 5. Links you can share

| Link                        | Opens                                           |
| --------------------------- | ----------------------------------------------- |
| `#<vendor-id>`              | that vendor's profile, e.g. `#cx-sierra`        |
| `#finder`, `#map`           | the finder, or the map                          |
| `#find=<problem>`           | the matches for one problem                     |
| `#shortlist`                | the visitor's own saved shortlist               |
| `#shortlist=<id>,<id>`      | a shared shortlist; it leaves the visitor's own alone |
| `#pricing`                  | what to watch for in contracts                  |

With a profile open, the left and right arrow keys step through the vendors in
the same department.

The shortlist is kept in the visitor's browser (`localStorage`, key
`executive-ai-vendor-atlas:shortlist:v1`). It is not sent anywhere.
Vendor names reach the contact form only if the visitor ticks the box that says so.
