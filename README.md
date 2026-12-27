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
index.html            page shell, search and social tags, PostHog snippet (off)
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
js/calculator.js      the AI customer support cost estimate
js/contact.js         links to the LBZ contact form
js/brief.js           the printed buying brief
js/insight.js         what separates a shortlist, and what is still unknown
js/analytics.js       the eight analytics events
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

## 3. Turn on PostHog analytics

Analytics is off until you do this. Nothing is loaded or sent before then.

1. In PostHog, copy the project API key (it starts with `phc_`). This key is
   meant to be public, so it is safe in the page.
2. In `index.html`, find `POSTHOG START`. Delete that line
   (`<!-- POSTHOG START`) and the matching `POSTHOG END -->` line.
3. Replace `phc_YOUR_PROJECT_KEY` with your key. For a project hosted in the EU,
   also change `api_host` to `https://eu.i.posthog.com`.
4. Deploy, open a profile, and look for `profile_opened` in PostHog's Activity view.

| Event                  | Sent when                                     | Properties                                   |
| ---------------------- | --------------------------------------------- | -------------------------------------------- |
| `finder_used`          | a reader changes an answer                    | the answers and the number of matches        |
| `profile_opened`       | a profile opens                               | `function`, `via`                            |
| `shortlist_started`    | a second vendor is shortlisted                | `count`                                      |
| `shortlist_exported`   | Export buying brief is clicked                | `count`                                      |
| `shortlist_shared`     | Share this shortlist is clicked               | `count`                                      |
| `pricing_opened`       | the contracts panel opens                     | where from                                   |
| `calculator_used`      | the calculator is changed                     | none of the numbers                          |
| `advisory_cta_clicked` | a link to the contact form is clicked         | `placement`, `with_shortlist`                |

**Vendor choices stay private.** No event names a vendor. The snippet also strips
everything after `#` from each address, because that part can name a vendor or a
shortlist, and turns off feature flags, whose request would carry the full
address. `launch:analytics` fails if a vendor gets through.

Page views are recorded too. Click autocapture and session recording are off.
PostHog stores a visitor id in the browser by default; if your visitors need a
consent banner, or you would rather not have one, add `persistence: 'memory'`
to the options in the snippet so nothing is stored.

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
