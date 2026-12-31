# Instructions for the next agent

You are taking over the Executive AI Vendor Atlas. This file is the handoff:
what it is, how it works, what must not change, and how to test it. `README.md`
is the owner's manual (deployment, analytics, keeping the data current).

- **Live address:** https://aiatlas.liatbenzur.com
  (`atlas.liatbenzur.com` redirects to it, and https://aiatlas-six.vercel.app
  serves the same site)
- **Owner:** Liat Ben-Zur, LBZ Advisory, https://liatbenzur.com
- **Hosting:** Vercel, deployed from the `main` branch. A push to `main` goes live.

## Already finished. Do not redo.

Checked on 30 December 2026. Look at the live sites and `git log` before you call any of
this outstanding.

- **On liatbenzur.com:** the Atlas is in the site navigation and on AI Tools & Guides
  (`/learn-ai/`). Grok owns that site.
- **Contact form:** "AI vendor evaluation" is a choice, and the Atlas's links select it.
  Grok tested that an inquiry keeps its Atlas source through to the CRM.
- **CoCounsel's price** is corrected in `vendors.json`.
- **Accuracy corrections of December 30** are live: a brief for a mixed shortlist leaves
  the problem blank, Spellbook also appears under contract review, results say what was
  measured, launch times agree, and the comparison states each ownership change.
- **Company milestones** were checked and corrected, last in commit `4345e3f`.
- **The buying journey of December 31** is live: three ways in, contract checks for each kind
  of purchase, a brief from a quote, and an invitation that says what Liat looks at.
  Liat approved its wording. Added the same day: a director's path, who Liat is and what
  happens in the conversation, one invitation at a time, and yearly costs for the eight
  vendors that publish a price per person or per resolution.
- **Maintenance mode since December 31.** Liat accepted the release. Publish fixes that are
  checked against a source as routine. No general redesigns and no simulated reviews.
- **The maintenance pass of December 31** is live: launch times, the Gong and company-growth claims,
  order by rating alone, the estimate in the brief, and the message for a failed load. Six
  prices were read on a page of the vendor or its owner. How is in `tools/hand-checks.json`.
- **The monthly review** is scheduled for the 4th at 1:37 PM Pacific, from 4 January 2027.
  The "Monthly data check" workflow runs on the 3rd. Do not schedule another.

**Waiting:** visitor measurement. It is built and tested off this repository and stays off
until Grok's shared receiver is ready and Liat approves it. Do not add PostHog or any
other tracker.

## What it is

A tool that helps an executive without an in-house AI team choose AI vendors. The
finder leads with problems in plain language; the map shows 47 vendors on six
islands, one per department, and higher ground means more implementation effort.
A reader can open a vendor profile, shortlist, compare side by side, share the
shortlist by link, print it as a buying brief, work out an annual bill, and ask
Liat to review the decision.

## Start here

```bash
python3 -m http.server 8000
```

Open http://localhost:8000 from the repository root. There is no build and
nothing to install for the site itself.

## How the code fits together

`js/main.js` holds all state and the views. `js/map.js` draws the SVG islands,
moves the camera and seats labels. `js/data.js` turns `vendors.json` (facts) and
`guidance.json` (wording) into what the views need. `README.md` lists every file.

- **Routing is the URL hash.** The README lists the routes. Every screen opens on the
  finder, under three ways in: find a vendor, compare proposals, check a quote.
  The map is one tab away.
- **The contracts guide knows the purchase.** It opens on the profile, problem or
  shortlist in view, and asks when that is unclear. `buying`, `contract` and `examine`
  in `guidance.json` hold the words. The page link carries the problem, never the vendor.
- **A director’s path** (`js/board.js`, `#board`) asks management five questions, adds one when
  the purchase is known, and prints on one page. The questions never wait for a category.
- **Yearly costs** (`js/listprice.js`) multiply a published price; `list_price` in `vendors.json`
  holds the plan, the amount, three sizes and what the price leaves out. Only vendors with a
  published price per person or per resolution have one. Never estimate the rest.
- **What the Atlas doesn’t cover** is stated on the first screen and in the contracts guide.
  Change both if that changes.
- **The advisory invitation** (`js/invite.js`) is short beside matches, and full where the
  reader has a quote, a shortlist or a brief. Show one at a time. Never state a fee.
- **Matching is strict.** `shortlist()` in `js/data.js` returns only vendors that
  meet every answer, up to four, and never fills the list from another category.
- **Order is the public rating and nothing else.** Ties go to the vendor with more reviews. The
  page says so in two places. Change both if the order ever changes.
- **If a file is refused,** the inline script at the foot of `index.html` says that the Atlas
  didn’t load, hides what can’t answer a click and offers a reload. It never retries by
  itself. Keep it inline, because the scripts are what may be missing. It can’t help when
  the host challenges `index.html` itself.
- **Launch times** quote G2’s average where its product page gives one. G2’s comparison pages show
  “6 months, 100 responses” for nearly every product, so don’t use those.
- **Island shapes and pin positions are computed,** not stored. They depend on
  the data, so adding or removing a vendor moves pins. Rerun the map check.
- **Labels are measured, so fonts matter.** `map.refit()` runs again when the web
  fonts arrive. Without it, labels drift off their pins.
- **Label seating** (`seatLabels` in `js/map.js`) requires each name to clear
  other names and pins, stay in frame, and sit nearer its own pin than any other.
- **`inert`** is managed in `syncScrim()`. An open profile makes everything
  behind it unreachable by keyboard.
- **Advice never depends on picking order.** `js/insight.js` writes "What separates
  them" and "What you still don’t know" from the data, names ties, and lists names
  alphabetically. The shortlist and the printed brief share it.
- **The calculator never corrects a number.** An impossible one gets a message and
  no total. It appears only for customer support purchases, and starts blank.
  A finished estimate goes into the printed brief when a saved vendor does that work. It never
  goes into a link or an analytics event.
- **Phones compare one card at a time,** with a table above and a bar that moves
  between vendors.
- **Printing:** `brief.js` fills `#print-sheet`. `beforeprint` switches to it in the
  shortlist view with something saved, or for the one vendor whose quote is being checked.

## Do not change these without asking the owner

1. **The look:** it follows the LBZ design system, so it matches liatbenzur.com.
   White canvas, `#FAF8F6` bands, `#EAE6E1` hairlines, `#B84D41` for buttons and
   accent text, Jost and Inter. Spacing 4/8/12/16/24/32/48/64/80. Radii 4 inputs
   and tags, 8 buttons, 12 cards, 999 pills. 1140px at most, 44px targets on
   phones. `tests/design.mjs` checks all of it. Never `#FF7262` or `#FF997D`.
2. **The idea:** SVG islands drawn from the data, with cream land, Besley place names, and
   elevation as implementation effort. The islands are the Atlas's identity.
3. **The architecture:** static files, plain ES modules, no build step, no
   framework, no runtime dependencies.
4. **The facts in `vendors.json`.** Every claim traces to a `source_url`. Never
   invent or round up a customer, number, rating or price. If a source is gone,
   say so; do not swap in a different claim.
5. **Vendor `id` values.** Shared links and saved shortlists use them.
6. **The exact wording** of the byline, the advisory links and the print header.
   The tests check them.
7. **The language of evidence.** Say "Reported customer results", not "verified"
   or "proof". Most results come from the vendors. Say "implementation effort",
   not "lift", and "profile", not "dossier" (the code still uses that name).
8. **Privacy.** No analytics event may name a vendor, and vendor names stay out of
   every link to liatbenzur.com while `NAMES_IN_LINK` in `js/contact.js` is false.
   Measurement stays off (`APPROVED` in `lbz-measure.js`) until Liat approves it.
9. **Liat's voice.** Buying notes go into `guidance.json` only once Liat approves
   them.
10. **The disclosure.** "How I selected these vendors" says that Liat has no
    commercial relationship with any listed vendor, used to work at Microsoft, and holds
    investments in Microsoft, BILL and broad funds. Liat confirmed the first two on December 27, 2026
    and the investments on December 30. Ask again before adding a vendor, and at each refresh.

Never commit API keys or install a separate tracker. Grok owns the shared analytics.

`node tools/check-data.mjs` compares the data with its sources and writes a report. It
never edits the data. The README has the schedule and the rules.

## Testing

You need Node 20 or later. The print check also needs `pdftotext`
(`apt-get install poppler-utils`, or `brew install poppler`).

```bash
cd tests && npm install && npx playwright install chromium
```

```bash
npm test
```

That starts its own server, runs 20 parts at 1440, 1280, 1024 and 390 pixels wide, and
exits non-zero if anything fails. It takes about two minutes.

To test the public site instead:

```bash
npm run test:live
```

The live run checks that every public file is byte for byte the one in your
checkout, so pull first. Then it opens all 47 profiles at each of the three
widths, with a 90-second pause before each, so it takes about five minutes. Behind an HTTPS proxy, set
`NODE_USE_ENV_PROXY=1`. For another address, use
`node run.mjs --live https://aiatlas-six.vercel.app`. To run some parts only, use
`node run.mjs --only step,axe`.

**Go gently on the public site.** Vercel's bot protection answers many quick
automated visits with a 403 on some files, and the page then stays blank. That is
the protection, not a bug; the response carries `x-vercel-mitigated: challenge`.
Do not try to get around it. Run the full suite on the local copy, and wait a few
minutes before trying the live site again.

| Part | Checks |
| --- | --- |
| `app:d1440`, `d1024`, `d390` | all 47 profiles, marks and source links against the data |
| `app:links` | shared links, every finder combination, warnings and buying notes |
| `design:d1280`, `d390`, `d1024` | the design system on 14 screens: contrast, spacing, radii, headings, widths, targets, equal cards |
| `app:short`, `app:price`, `app:mono` | shortlist, contracts panel and calculator, missing-mark fallback |
| `app:blocked` | a clear message and a way out when a script, data file or stylesheet is refused or stalls |
| `app:verdict` | advice is the same in any picking order, phone comparison, calculator order |
| `app:hover` | hover previews and frame rate; can fail on a busy computer, so rerun it alone |
| `map:map` | no overlapping, misleading or cut-off labels on any island |
| `launch:links`, `launch:step` | Copy Link, sharing, byline and advisory links; arrow keys and focus |
| `launch:print` | the brief holds only saved vendors, with header and footer on every page |
| `launch:axe` | axe-core on nine views at each width, plus a keyboard pass |
| `measure:analytics` | nothing is measured in public or without consent; the first source is kept; no names, amounts or addresses |
| `launch:seo` | search and social tags, favicon, structured data |

Two helpers are not part of the suite. With a server on port 8000,
`node screens.mjs` saves screenshots of every view to `tests/shots/`, and
`node make-images.mjs` redraws the social preview and the website pictures.

**Look at the screenshots too.** The tests catch overlaps and missing text, not
whether something looks wrong.

### Checks that need a person or a real device

- A real iPhone and Android phone: pinch, drag, open and close a profile.
- Print from Safari and from Chrome.
- A screen reader (VoiceOver or NVDA) through map, profile and shortlist.
- Paste the address into LinkedIn or Slack and look at the preview.
- Click through a sample of source links and confirm that they support the claim.

## Making a change

1. Branch from `main`.
2. Make the change. Match the style of the code around it.
3. Run `npm test` in `tests/` and look at the affected views at all three widths.
4. If you changed `version` or `last_updated` in `vendors.json`, update the
   JSON-LD block in `index.html`. `launch:seo` fails if they differ.
5. Open a pull request. Merging to `main` publishes the change.

## Known limits

- **On phones, ServiceNow Now Assist has no label** on the zoomed-in Product &
  Operations island, because there is no clear space. It is in the list below the
  map. The map check prints this as "unlabelled"; it is not a failure.
- **Only 18 of the 47 vendors are named in a pricing guardrail.** The printed
  brief shows a guardrail for those, and the pricing model alone for the rest.
- **There is one page.** Crawlers that do not run JavaScript see the summary, the
  structured data and `vendors.json`, but not a page per vendor.
- **Shortlists live in one browser** and do not follow a reader to another device.
- **Measurement is off** on public addresses. Its cookies are host-only, so
  the Atlas cannot see a choice made on liatbenzur.com. Its own consent prompt is
  built but not released.
- **The structured data has no license,** because the owner has not chosen terms.
- **G2 and five other sites refuse scripts.** Their claims are read another way each
  month and recorded in `tools/hand-checks.json`. In December 2026 that meant search
  listings, not the pages themselves.
- **Company status** (`stage_or_maturity`) was checked against its cited pages on
  29 December 2026. BILL is the exception: Business Wire refuses scripts, so its buyout was
  confirmed from search listings of BILL's SEC filing. Every figure has a
  `stage_source_url`, and the monthly script opens it. Lines without a figure, such as "Private, late-stage", have no source.

## Ideas not started

- A static page per vendor, so that search and AI answer engines can cite each one.
