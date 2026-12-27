// Compares vendors.json with the pages it cites and writes a report. It changes
// nothing: a person reads the source before any fact is edited.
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
const only = value('--only').toLowerCase();
const vendors = data.vendors.filter((v) => !only || (v.id + ' ' + v.name).toLowerCase().includes(only));
const out = value('--out') || path.join(root, 'data-report.md');

// ---- Checks that need no internet -----------------------------------------------
const broken = [];
const must = (ok, text) => ok || broken.push(text);
const LIFTS = ['Plug & Play', 'Light IT', 'Moderate Integration'];
const seen = new Set();
for (const v of data.vendors) {
  must(!seen.has(v.id), `${v.id} appears twice`); seen.add(v.id);
  for (const k of ['name', 'primary_function', 'sub_category', 'no_dev_team_lift', 'time_to_value', 'public_rating', 'pricing_model', 'rating_source_url', 'pricing_source_url', 'advisor_watchout']) must(v[k], `${v.name}: ${k} is empty`);
  must(LIFTS.includes(v.no_dev_team_lift), `${v.name}: unknown implementation effort "${v.no_dev_team_lift}"`);
  must(v.proof_points.length && v.proof_points.every((p) => p.customer_name && p.measurable_outcome && /^https:/.test(p.source_url)), `${v.name}: a customer result has no customer, outcome or source`);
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
  add(v, 'Rating', v.rating_source_url, v.public_rating);
  add(v, 'Ownership', v.ownership_source_url, v.ownership_note);
}
const plain = (html) => html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').toLowerCase();
// Figures only: "$2.8M", "97%", "2,611". Dates and tiny counts match by accident.
const figures = (t) => [...new Set((t.match(/\$?\d[\d,]*(?:\.\d+)?\s?(?:%|[kmb]\b)?/gi) || []).map((x) => x.trim().toLowerCase()).filter((x) => /[$%kmb.,]/.test(x) && !/^20[12]\d/.test(x)))];
const holds = (page, f) => { const bare = f.replace(/[,\s]/g, ''); const n = bare.replace(/[$%kmb]/g, ''); return page.replace(/(\d),(?=\d)/g, '$1').replace(/\s/g, '').includes(bare) || new RegExp(`(^|[^\\d.])${n.replace('.', '\\.')}\\s?(%|percent|k\\b|m\\b|b\\b|thousand|million|billion)`).test(page); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(url) {
  try {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(25000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; source-link-check)', accept: 'text/html,application/pdf' } });
    const body = /html|text/.test(r.headers.get('content-type') || '') ? plain(await r.text()) : '';
    const home = new URL(r.url).pathname === '/' && new URL(url).pathname !== '/';
    if ([404, 410].includes(r.status) || home) return { state: 'gone', note: home ? 'now leads to the home page' : `answers ${r.status}` };
    if (!r.ok) return { state: 'refused', note: `answers ${r.status}` };
    const at = (u) => new URL(u).pathname.replace(/\/$/, '');
    return { state: 'open', body, moved: at(r.url) !== at(url) ? r.url : '' };
  } catch (e) { return { state: 'refused', note: /ENOTFOUND/.test(e.cause?.code) ? 'address not found' : e.cause?.code || e.name }; }
}
const rows = { gone: [], differs: [], byHand: [], fine: 0 };
if (!args.includes('--offline')) {
  // one page at a time for each website, six websites at once
  const sites = Object.values(Object.groupBy([...new Set(claims.map((c) => c.url))], (u) => new URL(u).hostname));
  const pages = new Map();
  await Promise.all(Array.from({ length: 6 }, async () => { for (let s; (s = sites.pop()); ) for (const u of s) { let r = await open(u); if (r.state === 'refused') { await wait(3000); r = await open(u); } pages.set(u, r); await wait(1200); } }));
  for (const c of claims) {
    const p = pages.get(c.url);
    if (p.state === 'gone') { rows.gone.push([c, p.note]); continue; }
    if (p.state === 'refused' || p.body.length < 400) { rows.byHand.push([c, p.note || 'the page needs a browser']); continue; }
    const missing = figures(c.text).filter((f) => !holds(p.body, f));
    if (c.who && !p.body.includes(c.who.toLowerCase().replace(/[‘’]/g, "'").split(/[ (,]/)[0])) missing.unshift(`the name ${c.who}`);
    if (missing.length && p.moved) rows.gone.push([c, `now leads to ${p.moved}, without ${missing.join(', ')}`]);
    else if (missing.length) rows.differs.push([c, `not found on the page: ${missing.join(', ')}`]); else rows.fine++;
  }
}

// ---- The report ----------------------------------------------------------------------
const line = ([c, why]) => `- **${c.vendor}**, ${c.kind.toLowerCase()}: ${why}. Atlas says “${c.text}” [Source](${c.url})`;
const part = (title, help, list) => `## ${title} (${list.length})\n\n${help}\n\n${list.map((x) => (typeof x === 'string' ? `- ${x}` : line(x))).join('\n') || 'None.'}\n`;
const offline = args.includes('--offline');
const report = `# Atlas data report, ${new Date().toISOString().slice(0, 10)}

${data.vendors.length} vendors. Edition ${data.metadata.version}, last updated ${data.metadata.last_updated}${age > 90 ? `, ${age} days ago. **A refresh is due.**` : '.'}
${offline ? 'Offline run: no source was opened.' : `${claims.length} claims checked on ${new Set(claims.map((c) => c.url)).size} pages. ${rows.fine} still show the same figures.`}

${part('Errors in the data file', 'Fix these before the next release.', broken)}
${offline ? '' : `${part('Sources that have gone', 'Find the same claim at a new address. If you can’t, remove the claim. Never swap in a different one.', rows.gone)}
${part('Figures to read again', 'The page opened, but a figure or name isn’t in its text. It may have changed, or the page may load it later or show it in an image.', rows.differs)}
${part('Open by hand', 'These sites refuse scripts. That says nothing about the claim.', rows.byHand)}`}
## Always check by hand

- Prices marked for recheck: ${data.vendors.filter((v) => v.pricing_under_review).map((v) => v.name).join(', ') || 'none'}.
- Ownership changes on file: ${data.vendors.filter((v) => v.ownership_note).map((v) => v.name).join(', ') || 'none'}.
- Implementation effort and launch times are Liat’s ratings. Change one only with a source, and with Liat’s approval.
`;
fs.writeFileSync(out, report);
console.log(offline ? `${broken.length} errors in the data file` : `${broken.length} errors, ${rows.gone.length} sources gone, ${rows.differs.length} figures to read again, ${rows.byHand.length} to open by hand, ${rows.fine} fine`);
console.log('Report:', out);
process.exitCode = broken.length || rows.gone.length ? 1 : 0;
