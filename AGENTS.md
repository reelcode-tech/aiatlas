# Instructions for the next agent

You are taking over the Executive AI Vendor Atlas. This file is the handoff:
what it is, how it works, what must not change, and how to test it. `README.md`
is the owner's manual (deployment, analytics, the 60-day data refresh).

- **Live address:** https://aiatlas.liatbenzur.com
  (`atlas.liatbenzur.com` redirects to it, and https://aiatlas-six.vercel.app
  serves the same site)
- **Owner:** Liat Ben-Zur, LBZ Advisory, https://liatbenzur.com
- **Hosting:** Vercel, deployed from the `main` branch. A push to `main` goes live.

## What it is

An interactive map that helps an executive without an in-house AI team choose AI
vendors. Six islands are six business functions. Pins are 47 vendors, each with
named customers and linked sources. Higher ground means a heavier
implementation lift. A reader can explore the map, fill in a sentence to find
vendors by problem, open a dossier, save a shortlist, compare it side by side,
print it as a brief, and read the pricing guardrails.

## Start here

```bash
python3 -m http.server 8000
```

Open http://localhost:8000 from the repository root. There is no build and
nothing to install for the site itself.

## How the code fits together

`js/main.js` holds all state and the views. `js/map.js` draws the SVG islands,
moves the camera and seats labels. `js/data.js` turns `vendors.json` into what
the views need. The rest are small: `marks.js`, `shortlist.js`, `brief.js`
(print), `analytics.js`. `README.md` lists every file.

- **Routing is the URL hash:** `#<vendor-id>`, `#finder`, `#shortlist`, `#pricing`.
- **Island shapes and pin positions are computed,** not stored. They depend on
  the data, so adding or removing a vendor moves pins. Rerun the map check.
- **Labels are measured, so fonts matter.** `map.refit()` runs again when the web
  fonts arrive. Without it, labels drift off their pins.
- **Label seating** (`seatLabels` in `js/map.js`) requires each name to clear
  other names and pins, stay in frame, and sit nearer its own pin than any other.
- **`inert`** is managed in `syncScrim()`. A dossier that covers the page makes
  everything behind it unreachable by keyboard.
- **Printing:** `brief.js` keeps `#print-sheet` up to date. `beforeprint` switches
  to it only in the shortlist view with something saved.

## Do not change these without asking the owner

1. **The look:** cream paper, ink, rust, teal and gold; Besley and Archivo. No
   dark neon or purple gradients, logo-soup grids, stock 3D art or generic SaaS
   templates.
2. **The idea:** procedural SVG islands, and elevation as implementation lift.
3. **The architecture:** static files, plain ES modules, no build step, no
   framework, no runtime dependencies.
4. **The facts in `vendors.json`.** Every claim traces to a `source_url`. Never
   invent or round up a customer, number, rating or price. If a source is gone,
   say so; do not swap in a different claim.
5. **Vendor `id` values.** Shared links and saved shortlists use them.
6. **The exact wording** of the byline, the advisory link and the print header.
   The tests check them.

Never commit API keys. The PostHog project key is the one exception; it is
designed to be public.

## Testing

You need Node 20 or later. The print check also needs `pdftotext`
(`apt-get install poppler-utils`, or `brew install poppler`).

```bash
cd tests && npm install && npx playwright install chromium
```

```bash
npm test
```

That starts its own server, runs 15 parts at 1440, 1024 and 390 pixels wide, and
exits non-zero if anything fails. It takes about two minutes.

To test the public site instead:

```bash
npm run test:live
```

The live run checks that every public file is byte for byte the one in your
checkout, so pull first. Then it opens all 47 dossiers at each of the three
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
| `app:d1440`, `d1024`, `d390` | all 47 dossiers, marks and source links against the data |
| `app:links` | shared links and every finder combination |
| `app:short`, `app:price`, `app:mono` | shortlist, pricing panel, missing-mark fallback |
| `app:hover` | hover previews and frame rate; can fail on a busy computer, so rerun it alone |
| `map:map` | no overlapping, misleading or cut-off labels on any island |
| `launch:links`, `launch:step` | Copy Link, byline and advisory links; arrow keys and focus |
| `launch:print` | the brief holds only saved vendors, with header and footer on every page |
| `launch:axe` | axe-core on nine views at each width, plus a keyboard pass |
| `launch:analytics` | PostHog is off by default; all four events arrive when it is on |
| `launch:seo` | search and social tags, favicon, structured data |

Two helpers are not part of the suite. With a server on port 8000,
`node screens.mjs` saves screenshots of every view to `tests/shots/`, and
`node make-og-image.mjs` redraws the social preview image.

**Look at the screenshots too.** The tests catch overlaps and missing text, not
whether something looks wrong.

### Checks that need a person or a real device

- A real iPhone and Android phone: pinch, drag, open and close a dossier.
- Print from Safari and from Chrome.
- A screen reader (VoiceOver or NVDA) through map, dossier and shortlist.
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

- **On phones, Salesforce Agentforce Service has no label** on the zoomed-in
  Customer Support island, because there is no clear space. It is in the list
  below the map. The map check prints this as "unlabelled"; it is not a failure.
- **Only 18 of the 47 vendors are named in a pricing guardrail.** The printed
  brief shows a guardrail for those, and the pricing model alone for the rest.
- **There is one page.** Crawlers that do not run JavaScript see the summary, the
  structured data and `vendors.json`, but not a page per vendor.
- **Shortlists live in one browser** and do not follow a reader to another device.
- **The PostHog snippet is off** until someone adds a project key.
- **The structured data has no license,** because the owner has not chosen terms.
- **The print header names `atlas.liatbenzur.com`** while the search tags name
  `aiatlas.liatbenzur.com`. That is as the owner wrote it.

## Ideas not started

- A static page per vendor, so that search and AI answer engines can cite each one.
- A shortlist link that can be shared with a colleague.
- A scheduled check of the source links between refreshes.
