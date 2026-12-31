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
js/contact.js         the link to the LBZ contact form
js/brief.js           the printed buying brief
js/board.js           a director's questions for management, on screen and on one page
js/listprice.js       what a published price adds up to at three sizes
js/invite.js          the invitation to bring Liat a proposal, and the checks every contract needs
js/insight.js         what separates a shortlist, and what is still unknown
js/analytics.js       safe Atlas event dimensions
js/comparison.js      swipe, keyboard and button navigation
lbz-measure.js        measurement, switched off on public addresses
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

Measurement is switched off on every public address. `lbz-measure.js` loads no
analytics library, makes no network request and stores nothing unless all of these
are true: the page runs on a test address, a test supplies a bridge, the visitor has
allowed statistics, and the browser sends no Global Privacy Control or Do Not Track
signal. Turning it on for real needs Liat's approval, Grok's bridge and a new release.

What it would count, using the event names shared across Liat's sites plus names that
start with `atlas_`: arrivals, the problem a reader chooses, profiles opened, shortlist
changes, comparisons, contract-risk and calculator use, sharing, brief print requests
and clicks on the advisory links. Values are fixed codes and counts. Vendor names,
shortlists, amounts, typed text and full page addresses never enter an event.

- **Start:** a reader chooses a problem or opens a profile. **Completion:** they then
  view at least two vendors in their own shortlist. Opening a link, scrolling or
  printing is neither.
- **First source:** kept once and never replaced, including by links from
  liatbenzur.com, later campaigns or shared links. Links to liatbenzur.com carry a
  `placement` code and no `utm_` tags, because those would overwrite it.
- **Sharing:** a copied link carries `share_ref`, which names the kind of link, not
  the person.
- **Vendor names and the contact form:** the form reads its fields from the web
  address, which that page's analytics record. Names therefore stay out of the link
  (`NAMES_IN_LINK` in `js/contact.js`) until liatbenzur.com removes them before its
  analytics load.

`node tests/readiness.mjs` checks the logic without a browser. In `tests/`,
`node run.mjs --only analytics` checks consent, attribution and privacy on a made-up
address served from disk.

## 4. Keeping the data current

| What | How often | Who or what checks | What counts as a problem |
| --- | --- | --- | --- |
| Broken sources | Monthly | `tools/check-data.mjs` | The page is gone or now leads to a home page |
| Prices | Monthly; by hand before each edition | The script, then a person | A price on the page differs from the Atlas |
| Ratings and review counts | Monthly | A person, because G2 refuses scripts | Any change to the score, or a review count more than 60 days old |
| Company status: valuation, funding, customer counts | Monthly | The script, then a person | A newer round or sale, or a number whose source doesn't say it |
| Customer results | Monthly | The script, then a person | A figure or customer name is no longer on the page |
| Implementation effort and launch time | Each edition | A person | The vendor or its customers now report something different |
| Ownership, shutdowns, renamed products | Monthly | A news search for all 47 names | An acquisition, a closure, a new name or a dropped product |
| Contract warnings | Each edition | A person | A vendor changes what it charges for |

An edition comes out every 60 days. A fact changes only when a person has read the
source. Since 31 December 2026, corrections checked against a source are tested and published
as routine maintenance. Changes to Liat's disclosures or to advice in her voice still need
her approval. When a source is gone, find the same claim elsewhere or
remove it. Never swap in a different one. Between editions, correct anything that could
mislead a buyer: a wrong price, a withdrawn result, a closed or acquired vendor.

Two things run each month and neither can change the site. The GitHub workflow
`data-check.yml` runs the script on the 3rd and puts the report on its run page (it
starts once it is on `main`). A scheduled Claude task searches for vendor news and
reports what needs a decision.

### Preparing an edition

1. **Run the check** and read every item it lists. It separates three things:
   **broken citations** (fix now), **figures not found** (read the page, then correct
   the claim), and **sites that block scripts** (says nothing about the claim).

   ```bash
   node tools/check-data.mjs
   ```

   It writes `data-report.md`. Add `--offline` to test only the file itself, or
   `--only ramp` for one vendor.

   When you have checked a claim that a script can't, add it to `tools/hand-checks.json`
   with the source `url`, the exact claim `text`, the date `checked` and `how`. The
   report then leaves it alone for 35 days, or until the wording changes.

2. **Edit `vendors.json`.** Keep the field names. A vendor needs an `id`, a
   `name`, a `primary_function` and at least one proof point with a customer, an
   outcome and a `source_url`, or it is left off the map. Keep the `id` of a
   vendor that stays, because shared links and saved shortlists use it.
   These fields are optional but shown when present: `rating_source_url` and
   `pricing_source_url` link the rating and the price. `pricing_under_review: true`
   tells readers the price is being rechecked; remove it once the price is right.
   `stage_source_url` links the company status. Any figure in `stage_or_maturity` needs
   it, and `--offline` fails without it. Date a valuation. Write "company says" before a
   number only the company has given, and leave out one you can't find.
   `ownership_note` with `ownership_source_url` shows an ownership change.
   `also_solves` lists other `sub_category` names the product fits, so the finder
   shows it there too. `buying_notes_from` names the one whose buying notes suit it.
   Write each `measurable_outcome` so it says what was measured: the comparison and
   the brief show it without the `use_case`.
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
| `#compare`                  | choosing vendors by name to compare             |
| `#pricing`                  | what to watch for in contracts; asks what the visitor is buying |
| `#board`, `#board=<problem>` | a director’s questions for management, in general or for one kind of purchase |
| `#pricing=<problem>`        | the contract checks for one kind of purchase    |

With a profile open, the left and right arrow keys step through the vendors in
the same department.

The shortlist is kept in the visitor's browser (`localStorage`, key
`executive-ai-vendor-atlas:shortlist:v1`). It is not sent anywhere.
Vendor names reach the contact form only if the visitor ticks the box that says so.
