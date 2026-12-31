// Compares vendors.json with the pages it cites and writes a report. It changes
// nothing: a person reads the source before any fact is edited. Claims a person has
// read on a site that refuses scripts are recorded in tools/hand-checks.json.
//   node tools/check-data.mjs              every check, report in data-report.md
//   node tools/check-data.mjs --offline    only the checks that need no internet
//   node tools/check-data.mjs --only ramp  vendors whose id or name contains "ramp"
import fs from 'fs';
import path from 'path';
const root = path.resolve(new URL('..', import.meta.url).pathname);
const args = process.argv.slice(2);
const value = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : '');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const data = JSON.parse(read('vendors.json'));
const wording = JSON.parse(read('guidance.json'));
const hand = new Map(JSON.parse(read('tools/hand-checks.json')).map((h) => [h.url + '\n' + h.text, h]));
const HAND_DAYS = 35;
const only = value('--only').toLowerCase();
const vendors = data.vendors.filter((v) => !only || (v.id + ' ' + v.name).toLowerCase().includes(only));
const out = value('--out') || path.join(root, 'data-report.md');

// A figure is "$2.8M", "97%" or "2,611", or a plain number with its unit: "7 days", "4x".
const money = (x) => (x.match(/\$?\d[\d,]*(?:\.\d+)?\s?(?:%|[kmb]\b)?/gi) || []).map((f) => f.trim().toLowerCase()).filter((f) => /[$%kmb.,]/.test(f) && !/^20[12]\d/.test(f));

// ---- Checks that need no internet -----------------------------------------------
const broken = [];
const must = (ok, text) => ok || broken.push(text);
const LIFTS = ['Plug & Play', 'Light IT', 'Moderate Integration'];
const seen = new Set();
for (const v of data.vendors) {
  must(!seen.has(v.id), `${v.id} appears twice`); seen.add(v.id);
  for (const k of ['name', 'primary_function', 'sub_category', 'no_dev_team_lift', 'time_to_value', 'public_rating', 'pricing_model', 'rating_source_url', 'advisor_watchout']) must(v[k], `${v.name}: ${k} is empty`);
  must(v.pricing_source_url || /no public price/i.test(v.pricing_model), `${v.name}: no price source, and the price doesn't say so`);
  const p = v.list_price;
  must(!p || (v.pricing_model.includes(String(p.amount)) && v.pricing_source_url && p.sizes.length === 3 && p.plan && p.unit && p.excludes), `${v.name}: the price behind its yearly cost isn’t in the published price, or has no source`);
  must(LIFTS.includes(v.no_dev_team_lift), `${v.name}: unknown implementation effort "${v.no_dev_team_lift}"`);
  must(v.proof_points.length && v.proof_points.every((p) => p.customer_name && p.measurable_outcome && /^https:/.test(p.source_url)), `${v.name}: a customer result has no customer, outcome or source`);
  must(v.stage_source_url || !money(v.stage_or_maturity || '').length, `${v.name}: the company status gives a figure without a source`);
  must(fs.existsSync(path.join(root, 'assets/marks', v.id + '.png')), `${v.name}: no logo mark`);
}
must(data.metadata.total_vendors === data.vendors.length, `metadata says ${data.metadata.total_vendors} vendors, the file has ${data.vendors.length}`);
const ld = JSON.parse(read('index.html').match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
must(ld.version === data.metadata.version && ld.dateModified === data.metadata.last_updated, 'version or date differs between vendors.json and index.html');
const names = new Set(data.vendors.map((v) => v.name));
for (const g of data.pricing_guardrails) for (const n of g.representative_vendors) must(names.has(n), `a contract warning names "${n}", which is not in the atlas`);
const problems = new Map(Object.entries(wording.problems));
for (const f of data.metadata.functions) for (const s of f.sub_categories) must(problems.get(s)?.goal, `${s}: no plain-language goal in guidance.json`);
const age = Math.floor((Date.now() - Date.parse(data.metadata.last_updated + '-01')) / 86400000);

// ---- Checks against the sources ---------------------------------------------------
const claims = [];
const add = (v, kind, url, text, who = '') => url && claims.push({ vendor: v.name, kind, url, text, who });
for (const v of vendors) {
  v.proof_points.forEach((p) => add(v, 'Customer result', p.source_url, p.measurable_outcome, p.customer_name));
  add(v, 'Price', v.pricing_source_url, v.pricing_model);
  if (/\bG2\b/.test(v.time_to_value)) add(v, 'Launch time', v.rating_source_url, `Launch time: ${v.time_to_value}`);
  if (v.list_price) add(v, 'Yearly cost', v.pricing_source_url, `${v.list_price.plan}: $${v.list_price.amount} for each ${v.list_price.unit}. Leaves out ${v.list_price.excludes}`);
  add(v, 'Rating', v.rating_source_url, v.public_rating);
  add(v, 'Ownership', v.ownership_source_url, v.ownership_note);
  add(v, 'Company status', v.stage_source_url, v.stage_or_maturity);
}
const plain = (html) => html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').toLowerCase();
const UNITS = { 'days?': 'day', 'hours?|hrs?': 'hour|hr', 'weeks?': 'week', 'months?': 'month', 'min(?:utes?)?': 'min', 'x': 'x\\b|times|fold', 'pts?|points?': 'pt|point|pp\\b' };
const WORDS = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
const SPAN = '\\+?(?:\\s*(?:-|–|to|or|and)\\s*[\\w.]+)?[\\s-]*(?:business |working |percentage |per ?cent )?';
function plainNumbers(text) {
  const t = text.replace(new RegExp(`\\b(?:${WORDS.slice(2).join('|')})\\b`, 'gi'), (w) => WORDS.indexOf(w.toLowerCase()));
  const found = [];
  for (const [said, onPage] of Object.entries(UNITS)) {
    for (const m of t.matchAll(new RegExp(`(?<![\\w$.,])(\\d+)${SPAN}(?:${said})(?![a-z])`, 'gi'))) found.push({ shown: m[0].trim(), n: m[1], onPage });
  }
  return found;
}
// "$15K" on one side may be "$15,000" on the other.
const holds = (page, f) => { const x = f.replace(/[,\s]/g, ''); return holdsAs(page, f) || (/\dk$/.test(x) && holdsAs(page, x.replace(/k$/, '000'))) || (/\d000$/.test(x) && holdsAs(page, x.replace(/000$/, 'k'))); };
const holdsAs = (page, f) => { const bare = f.replace(/[,\s]/g, ''); const n = bare.replace(/[$%kmb]/g, ''); return page.replace(/(\d),(?=\d)/g, '$1').replace(/\s/g, '').includes(bare) || new RegExp(`(^|[^\\d.])${n.replace('.', '\\.')}\\s?(%|percent|k\\b|m\\b|b\\b|thousand|million|billion)`).test(page); };
const holdsPlain = (page, { n, onPage }) => new RegExp(`(^|[^\\d.,])(?:${n}${WORDS[n] ? '|' + WORDS[n] : ''})${SPAN}(?:${onPage})`, 'i').test(page);
// What the page does say, in the same unit, so that a reader can see the change.
function instead(page, missing) {
  if (missing.some((m) => m.includes('$'))) {
    const near = [...page.matchAll(/[^{}\[\]]{0,110}(?<!["/])\$\s?\d[\d,.]*\s?(?:[kmb]\b|million|billion)?.{0,25}/gis)].map((m) => m[0].replace(/\s+/g, ' ').trim());
    return near.length ? `. The page shows: ${[...new Set(near)].slice(0, 6).map((x) => `“${x}”`).join('; ')}` : '. The page shows no dollar amount';
  }
  const seen = missing.some((m) => m.includes('%')) ? [...new Set(page.match(/\d[\d.]*\s?%/g) || [])].slice(0, 8) : [];
  return seen.length ? `. The page shows ${seen.join(', ')}` : '';
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(url) {
  try {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(25000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; source-link-check)', accept: 'text/html,application/pdf' } });
    const body = /html|text/.test(r.headers.get('content-type') || '') ? plain(await r.text()) : '';
    const home = new URL(r.url).pathname === '/' && new URL(url).pathname !== '/';
    if ([404, 410].includes(r.status) || home) return { state: 'gone', note: home ? 'now leads to the home page' : `answers ${r.status}` };
    if (!r.ok) return { state: 'refused', note: `answers ${r.status}` };
    const at = (u) => new URL(u).pathname.replace(/\/$/, '');
    const site = (u) => new URL(u).hostname.replace(/^www\./, '');
    return { state: 'open', body, moved: at(r.url) !== at(url) ? r.url : '', left: site(r.url) !== site(url) };
  } catch (e) { return { state: 'refused', note: /ENOTFOUND/.test(e.cause?.code) ? 'address not found' : e.cause?.code || e.name }; }
}
const rows = { broken: [], changed: [], blocked: [], byHand: [], none: [], fine: 0 };
if (!args.includes('--offline')) {
  // one page at a time for each website, six websites at once
  const sites = Object.values(Object.groupBy([...new Set(claims.map((c) => c.url))], (u) => new URL(u).hostname));
  const pages = new Map();
  await Promise.all(Array.from({ length: 6 }, async () => { for (let s; (s = sites.pop()); ) {
    // A site that refuses its first four pages, twice each, refuses scripts. Leave it alone.
    let refused = 0;
    for (const u of s) {
      if (refused === 4) { pages.set(u, { state: 'refused', note: 'not opened: the site refused the first four pages' }); continue; }
      let r = await open(u);
      if (r.state === 'refused') { await wait(3000); r = await open(u); }
      refused = r.state === 'refused' ? refused + 1 : 0;
      pages.set(u, r);
      await wait(1200);
    }
  } }));
  for (const c of claims) {
    const p = pages.get(c.url);
    if (p.state === 'gone') { rows.broken.push([c, p.note]); continue; }
    if (p.state === 'open' && p.left) { rows.broken.push([c, `now leads to another site, ${p.moved || 'same path'}`]); continue; }
    // A hand check counts only for the exact wording it covered, and only for a while.
    const h = hand.get(c.url + '\n' + c.text);
    const days = h ? Math.floor((Date.now() - Date.parse(h.checked)) / 86400000) : Infinity;
    const seen = () => days <= HAND_DAYS && rows.byHand.push([c, h]);
    if (p.state === 'refused' || p.body.length < 400) { seen() || rows.blocked.push([c, (p.note || 'the page needs a browser') + (h ? `, last checked on ${h.checked}` : '')]); continue; }
    const figures = [...new Set(money(c.text))];
    const plainOnes = plainNumbers(c.text);
    const missing = [...figures.filter((f) => !holds(p.body, f)), ...plainOnes.filter((x) => !holdsPlain(p.body, x)).map((x) => x.shown)];
    const shown = instead(p.body, missing);
    if (c.who && !p.body.includes(c.who.toLowerCase().replace(/[‘’]/g, "'").split(/[ (,]/)[0])) missing.unshift(`the name ${c.who}`);
    if (missing.length && p.moved) rows.broken.push([c, `now leads to ${p.moved}, without ${missing.join(', ')}`]);
    else if (missing.length) seen() || rows.changed.push([c, `not found on the page: ${missing.join(', ')}${shown}`]);
    else if (!figures.length && !plainOnes.length) rows.none.push(c);
    else rows.fine++;
  }
}

// ---- The report ----------------------------------------------------------------------
const line = ([c, why]) => `- **${c.vendor}**, ${c.kind.toLowerCase()}: ${why}. Atlas says “${c.text}” [Source](${c.url})`;
const part = (title, help, list) => `## ${title} (${list.length})\n\n${help}\n\n${list.map((x) => (typeof x === 'string' ? `- ${x}` : line(x))).join('\n') || 'None.'}\n`;
const offline = args.includes('--offline');
const report = `# Atlas data report, ${new Date().toISOString().slice(0, 10)}

${data.vendors.length} vendors. Edition ${data.metadata.version}, last updated ${data.metadata.last_updated}${age > 90 ? `, ${age} days ago. **A refresh is due.**` : '.'}
${offline ? 'Offline run: no source was opened.' : `${claims.length} claims checked on ${new Set(claims.map((c) => c.url)).size} pages.

| Result | Claims | What to do |
| --- | --- | --- |
| Figures still on the page | ${rows.fine} | Nothing |
| Broken citation | ${rows.broken.length} | Fix now: readers follow this link |
| Figure not found | ${rows.changed.length} | Read the page, then correct or record a hand check |
| Site blocks scripts, hand check due | ${rows.blocked.length} | Open it in a browser. This says nothing about the claim |
| Checked another way in the last ${HAND_DAYS} days | ${rows.byHand.length} | Nothing |
| No figure to compare | ${rows.none.length} | Nothing. The page opened |`}

${part('Errors in the data file', 'Fix these before the next release.', broken)}
${offline ? '' : `${part('1. Broken citations', 'Find the same claim at a new address. If you can’t, remove the claim. Never swap in a different one.', rows.broken)}
${part('2. Figures not found', 'The page opened, but a figure or name isn’t in its text. It may have changed, or the page may load it later, write it in words or show it in an image.', rows.changed)}
${part('3. Blocked to scripts, hand check due', 'These sites refuse scripts. After you read one, add it to `tools/hand-checks.json` with today’s date.', rows.blocked)}
${part('Checked another way', 'For the record, with how each was checked. They come back when the check is too old or the wording changes.', rows.byHand.map(([c, h]) => `**${c.vendor}**, ${c.kind.toLowerCase()}: ${h.checked}, ${h.how}`))}
${part('No figure to compare', `${rows.none.length} claims. The page opened, but the claim has no number in it.`, [`${rows.none.map((c) => `${c.vendor} (${c.kind.toLowerCase()})`).join(', ') || 'None'}`])}`}
## Always check by hand

- Prices marked for recheck: ${data.vendors.filter((v) => v.pricing_under_review).map((v) => v.name).join(', ') || 'none'}.
- Ownership changes on file: ${data.vendors.filter((v) => v.ownership_note).map((v) => v.name).join(', ') || 'none'}.
- Company status with no source link: ${data.vendors.filter((v) => !v.stage_source_url).map((v) => `${v.name} (${v.stage_or_maturity})`).join('; ')}. Search the news for a sale, a merger or a listing.
- Implementation effort and launch times are Liat’s ratings. Change one only with a source, and with Liat’s approval.
`;
fs.writeFileSync(out, report);
console.log(offline ? `${broken.length} errors in the data file` : `${broken.length} errors, ${rows.broken.length} broken citations, ${rows.changed.length} figures not found, ${rows.blocked.length} blocked and due, ${rows.byHand.length} checked another way, ${rows.none.length} without a figure, ${rows.fine} fine`);
console.log('Report:', out);
process.exitCode = broken.length || rows.broken.length ? 1 : 0;
