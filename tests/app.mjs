import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'fs';
const data = JSON.parse(fs.readFileSync('' + (process.env.SRC || new URL('..', import.meta.url).pathname) + '/vendors.json', 'utf8'));
const guide = JSON.parse(fs.readFileSync((process.env.SRC || new URL('..', import.meta.url).pathname) + '/guidance.json', 'utf8'));
const BASE = process.env.BASE || 'http://localhost:8000/index.html';
const PART = process.env.PART || ''; const run = (n) => !PART || PART.split(',').includes(n);
const b = await chromium.launch();
const errors = []; const fails = []; const ok = (c, m) => { if (!c) fails.push(m); };
async function open(w, h, hash = '', touch = false) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
  const p = await ctx.newPage();
  p.on('console', (m) => m.type() === 'error' && errors.push(`[${w}${hash}] ${m.text()}`));
  p.on('pageerror', (e) => errors.push(`[${w}${hash}] pageerror ${e.message}`));
  p.on('requestfailed', (r) => errors.push(`[${w}${hash}] failed ${r.url()}`));
  await p.goto(BASE + hash); await p.waitForSelector('#app[data-ready="true"]'); await p.waitForTimeout(900);
  return p;
}

// The host's bot protection can refuse one file and leave the rest. The page must say so,
// hide what can't answer a click, and recover on a reload. It must not retry by itself.
if (run('blocked')) for (const [name, pattern, waits] of [['script', '**/js/map.js', 3000], ['data', '**/vendors.json', 3000], ['wording', '**/guidance.json', 3000], ['styles', '**/styles.css', 3000], ['hang', '**/js/invite.js', 17000]]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); let asked = 0;
  await ctx.route(pattern, (r) => { asked++; if (name !== 'hang') r.fulfill({ status: 403, headers: { 'x-vercel-mitigated': 'challenge' }, body: '' }); });
  await p.goto(BASE, { waitUntil: 'commit' }); await p.waitForSelector('#load-error', { state: 'visible', timeout: waits }).catch(() => {});
  const s = await p.evaluate(() => ({ box: document.getElementById('load-error').innerText, ready: document.getElementById('app').dataset.ready, starts: getComputedStyle(document.querySelector('.starts')).display, tool: getComputedStyle(document.getElementById('tool')).display, wide: document.documentElement.scrollWidth - innerWidth }));
  const usable = name === 'styles'; // the tool still works, it just looks bare
  ok(/didn’t finish loading/.test(s.box) && /liat@lbzadvisory\.com/.test(s.box) && (s.ready === 'true') === usable && (s.starts === 'none') === !usable && (s.tool === 'none') === !usable && asked === 1, `[blocked ${name}] ${asked} ${JSON.stringify(s)}`);
  if (!usable) ok(s.wide <= 1, `[blocked ${name}] scrolls sideways ${s.wide}`);
  await ctx.unroute(pattern); if (name !== 'hang') await p.click('#load-again'); // a slow file that arrives in the end needs no reload
  await p.waitForSelector('#app[data-ready="true"]'); await p.waitForTimeout(300);
  ok(await p.isHidden('#load-error') && await p.isVisible('#tool') && await p.isVisible('.starts'), `[blocked ${name}] recovers`); await ctx.close();
}

// 1. Proof-first integrity: every vendor, every proof point, exact source URL, in dossier + hover + compare.
for (const [w, h, touch] of [[1440, 900, false], [1024, 768, false], [390, 844, true]]) {
  if (!run('d' + w)) continue;
  const p = await open(w, h, '#map', touch);
  let n = 0, links = 0;
  for (const v of data.vendors) {
    await p.evaluate((id) => { location.hash = id; }, v.id);
    await p.waitForFunction((name) => document.querySelector('.dossier.is-open h2')?.textContent === name, v.name, { timeout: 4000 });
    const got = await p.evaluate(() => ({
      proofs: [...document.querySelectorAll('.dossier .proof')].map((a) => ({ customer: a.querySelector('.proof-customer').textContent, outcome: a.querySelector('.proof-outcome').textContent, href: a.querySelector('a').getAttribute('href'), target: a.querySelector('a').target, rel: a.querySelector('a').rel, linkText: a.querySelector('a').textContent.trim() })),
      heads: [...document.querySelectorAll('.dossier .d-sec > h3')].map((x) => x.textContent),
      problem: document.querySelector('.dossier .problem').textContent, watch: document.querySelector('.dossier .d-watch p').textContent,
      lift: document.querySelector('.dossier .lift-name').textContent, site: document.querySelector('.dossier-head .problem + .note a')?.getAttribute('href'), rate: [...document.querySelectorAll('.dossier .source a')].map((x) => x.getAttribute('href')), text: document.querySelector('.dossier').innerText,
      overflowX: document.querySelector('.dossier-scroll').scrollWidth - document.querySelector('.dossier-scroll').clientWidth,
      mark: (() => { const m = document.querySelector('.dossier-title .mark'); const i = m?.querySelector('img'); const r = m?.getBoundingClientRect(); return { src: i?.getAttribute('src'), ok: !!i && i.complete && i.naturalWidth > 0, missing: m?.classList.contains('is-missing'), w: r?.width, h: r?.height }; })(),
      save: document.querySelectorAll('.dossier .save[data-act="save"]').length,
      pageX: document.documentElement.scrollWidth - innerWidth,
    }));
    ok(got.proofs.length === v.proof_points.length, `${v.id}: proof count ${got.proofs.length} != ${v.proof_points.length}`);
    v.proof_points.forEach((pp, i) => {
      const g = got.proofs[i] || {};
      ok(g.href === pp.source_url, `${v.id}: href mismatch ${g.href} vs ${pp.source_url}`);
      ok(g.customer === pp.customer_name, `${v.id}: customer mismatch`);
      ok(g.target === '_blank' && /noopener/.test(g.rel), `${v.id}: link attrs`);
      ok(g.linkText.length > 3, `${v.id}: empty link text`);
      ok(pp.measurable_outcome.replace(/^[^:]{0,40}:\s*/, '').slice(1, 40) === g.outcome.slice(1, 40), `${v.id}: outcome text mismatch: ${g.outcome.slice(0, 50)}`);
      links++;
    });
    ok(got.heads.join('|') === 'Reported customer results|What to watch for|What to test in a pilot|When to look elsewhere|Implementation effort|Pricing|More questions to ask|Public rating', `${v.id}: section order ${got.heads.join('|')}`);
    ok(got.rate.join('|') === [v.pricing_source_url, v.rating_source_url, v.stage_source_url].filter(Boolean).map((u) => new URL(u).href).join('|') && /Profile last reviewed December 2026/.test(got.text), `${v.id}: rating and pricing links ${got.rate}`);
    { const p = v.list_price; const usd = (n) => '$' + Math.round(n).toLocaleString('en-US'); ok(p ? p.sizes.every((n) => got.text.includes(usd(p.amount * n * 12) + ' a year')) && got.text.includes(p.excludes) && v.pricing_model.includes(String(p.amount)) : !/at the published/.test(got.text), `${v.id}: yearly cost only from a published price`); }
    ok(/Ownership change/.test(got.text) === Boolean(v.ownership_note) && /being rechecked/.test(got.text) === Boolean(v.pricing_under_review) && !/Draft for Liat/.test(got.text), `${v.id}: notes on ownership, price and drafts`);
    { const n = guide.problems[v.buying_notes_from || v.sub_category].notes; ok(!!n.ask && [n.ask, n.why, n.pilot, n.elsewhere].filter(Boolean).every((x) => got.text.includes(x)), `${v.id}: buying notes for ${v.sub_category}`); }
    ok(got.problem === v.one_line_problem_solved && got.watch === v.advisor_watchout && got.lift === v.no_dev_team_lift, `${v.id}: field mismatch`);
    ok(got.site === new URL(v.website_url).href, `${v.id}: website ${got.site}`);
    ok(got.overflowX <= 1, `${v.id}: dossier overflows sideways by ${got.overflowX}`);
    ok(got.mark.src === `assets/marks/${v.id}.png` && got.mark.ok && !got.mark.missing && got.mark.w >= 40 && Math.abs(got.mark.w - got.mark.h) < 1, `${v.id}: dossier mark ${JSON.stringify(got.mark)}`);
    ok(got.save === 1, `${v.id}: dossier save buttons ${got.save}`);
    ok(got.pageX <= 0, `${v.id}: page overflows sideways by ${got.pageX}`);
    n++;
  }
  console.log(`[${w}] dossiers verified: ${n} vendors, ${links} source links`);
  // every vendor has a marker and an index row
  const counts = await p.evaluate(() => ({ places: document.querySelectorAll('.place').length, lorem: /lorem|placeholder|\bTODO\b|\bundefined\b|\bNaN\b|\[object/.test(document.body.innerText) }));
  const marks = await p.evaluate(() => { const all = [...document.querySelectorAll('.place .mark img')]; return { n: all.length, ids: new Set(all.map((i) => i.getAttribute('src'))).size, bad: all.filter((i) => !(i.complete && i.naturalWidth > 0)).length, missing: document.querySelectorAll('.mark.is-missing').length }; });
  ok(marks.n === data.vendors.length && marks.ids === data.vendors.length && marks.bad === 0 && marks.missing === 0, `[${w}] pin marks ${JSON.stringify(marks)}`);
  console.log(`[${w}] pin marks loaded: ${marks.n - marks.bad}/${marks.n}, monogram fallbacks in use: ${marks.missing}`);
  ok(counts.places === data.vendors.length, `[${w}] markers ${counts.places}`); ok(!counts.lorem, `[${w}] placeholder-ish text on page`);
  await p.close();
}

if (run('hover')) {
  const p = await open(1440, 900, '#map');
  await p.evaluate(() => scrollTo(0, scrollY + document.querySelector('.stage').getBoundingClientRect().top - 40));
  let n = 0;
  for (const v of data.vendors) {
    const dot = p.locator(`.place[data-id="${v.id}"] .place-dot`);
    await p.mouse.move(2, 400); await p.mouse.move(3, 401);
    await dot.hover({ force: true }); await p.mouse.move((await dot.boundingBox()).x + 3, (await dot.boundingBox()).y + 3);
    await p.waitForTimeout(60);
    const t = await p.evaluate(() => { const e = document.getElementById('preview'); return e.hidden ? '' : e.innerText; });
    ok(t.includes(v.proof_points[0].customer_name) && t.includes(v.name), `hover preview for ${v.id}: "${t.slice(0, 60)}"`); n++;
  }
  console.log('hover previews verified:', n);
  // 3. keyboard: island title -> enter -> esc
  await p.mouse.move(2, 400);
  await p.focus('.island-title >> nth=4'); await p.keyboard.press('Enter'); await p.waitForTimeout(1000);
  ok(await p.evaluate(() => document.querySelector('.index.is-open h2')?.textContent === 'Legal & Compliance'), 'keyboard island open');
  await p.focus('.place[data-id="leg-harvey"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
  ok(await p.evaluate(() => location.hash === '#leg-harvey' && document.querySelector('.dossier h2').textContent === 'Harvey'), 'keyboard vendor open + hash');
  await p.click('[data-act="next"]'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.querySelector('.dossier h2').textContent !== 'Harvey'), 'next vendor');
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.querySelector('.dossier').hidden || !document.querySelector('.dossier').classList.contains('is-open')), 'esc closes dossier');
  ok(await p.evaluate(() => location.hash === '#map'), 'hash back to the map');
  await p.keyboard.press('Escape'); await p.waitForTimeout(900);
  ok(await p.evaluate(() => document.getElementById('app').dataset.focus === 'overview'), 'esc returns to overview');
  // 4. wheel zoom in/out, drag; frame pacing during a flight
  // a plain wheel scrolls the page; with Ctrl it zooms the map
  await p.mouse.move(700, 400); const y0 = await p.evaluate(() => [scrollY, document.getElementById('map').dataset.lod]); await p.mouse.wheel(0, -60); await p.waitForTimeout(400); const y1 = await p.evaluate(() => [scrollY, document.getElementById('map').dataset.lod]);
  ok(y1[0] < y0[0] && y1[1] === y0[1], `plain wheel scrolls the page ${y0} ${y1}`);
  await p.keyboard.down('Control'); for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, -120); await p.waitForTimeout(30); } await p.keyboard.up('Control');
  await p.waitForTimeout(700);
  ok(await p.evaluate(() => document.getElementById('map').dataset.lod === '2'), 'ctrl and wheel zoom to detail labels');
  await p.mouse.down(); await p.mouse.move(600, 330, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(300);
  await p.keyboard.down('Control'); for (let i = 0; i < 16; i++) { await p.mouse.wheel(0, 120); await p.waitForTimeout(30); } await p.keyboard.up('Control');
  await p.waitForTimeout(700);
  await p.click('#zoom-in'); await p.click('#zoom-out'); await p.waitForTimeout(600);
  const frames = await p.evaluate(() => new Promise((res) => {
    const ts = []; let t0 = performance.now();
    document.querySelector('.island-title').click();
    const tick = (t) => { ts.push(t - t0); t0 = t; ts.length < 70 ? requestAnimationFrame(tick) : res({ max: Math.max(...ts.slice(2)), avg: ts.slice(2).reduce((a, b) => a + b) / (ts.length - 2) }); };
    requestAnimationFrame(tick);
  }));
  console.log('flight frame times ms', JSON.stringify(frames));
  ok(frames.max < 60, `long frame ${frames.max}`);
  // 5. the filters light the map and lead to the comparison
  await p.keyboard.press('Escape'); await p.waitForTimeout(800); await p.selectOption('#f-lift', 'Plug & Play'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.querySelectorAll('.place.is-dim').length) === data.vendors.filter((v) => v.no_dev_team_lift !== 'Plug & Play').length, 'effort filter dims the rest');
  await p.click('#finder-reset'); await p.selectOption('#f-sub', 'Autonomous Support Agents'); await p.waitForTimeout(500); ok(await p.evaluate(() => document.getElementById('f-fn').value === 'Customer Support' && document.querySelectorAll('.place.is-ranked').length === 4), 'a problem settles its department and ranks the pins');
  await p.click('#finder-cta'); await p.waitForTimeout(900);
  const cmp = await p.evaluate(() => ({ cols: document.querySelectorAll('.cmp-col').length, view: document.getElementById('app').dataset.view, hash: location.hash }));
  ok(cmp.cols === 4 && cmp.view === 'finder' && cmp.hash === '#find=autonomous-support-agents', 'compare: ' + JSON.stringify(cmp));
  await p.click('.cmp-col [data-act="dossier"] >> nth=0'); await p.waitForTimeout(700);
  ok(await p.evaluate(() => document.querySelector('.dossier.is-open') && !document.getElementById('scrim').hidden), 'dossier over finder with scrim');
  await p.click('.dossier [data-act="locate"]'); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => document.getElementById('app').dataset.view === 'atlas' && document.querySelector('.place.is-selected')), 'show on map');
  await p.close();
}
if (run('links')) {
  const p = await open(1440, 900, '#cx-sierra');
  ok(await p.evaluate(() => document.querySelector('.dossier.is-open h2')?.textContent === 'Sierra'), 'deep link to vendor');
  const box = await p.evaluate(() => { const d = document.querySelector('.dossier').getBoundingClientRect(); return { l: d.left, r: d.right, w: innerWidth }; });
  ok(box.r <= box.w + 1 && box.l > 0, 'deep-linked dossier on screen ' + JSON.stringify(box));
  const pm = await open(390, 844, '#cx-sierra', true);
  ok(await pm.evaluate(() => document.querySelector('.dossier.is-open h2')?.textContent === 'Sierra' && !document.getElementById('scrim').hidden), 'deep link to vendor (phone)');
  await pm.close();
  await p.close();
  const q = await open(390, 844, '#finder', true);
  ok(await q.evaluate(() => document.getElementById('app').dataset.view === 'finder' && document.querySelectorAll('.compare .pick').length === 6), 'deep link to finder');
  // The invitation follows the comparison and the brief, and fits the purchase
  { const cta = (s) => s.evaluate(() => [...document.querySelectorAll('.compare .invite')].map((x) => ({ from: new URL(x.querySelector('[data-cta]').href).searchParams.get('placement'), about: new URL(x.querySelector('[data-cta]').href).searchParams.get('lab_category'), who: /Liat Ben-Zur/.test(x.textContent), first: x.querySelector('li')?.textContent, after: x.previousElementSibling?.className, items: x.querySelectorAll('li').length })));
    for (const sub of [...new Set(data.vendors.map((v) => v.sub_category))]) { const code = sub.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); const s = await open(1440, 900, `#find=${code.replaceAll('_', '-')}`); const c = await cta(s); ok(c.length === 1 && c[0].from === 'atlas_comparison' && c[0].about === code && c[0].who && c[0].items === 0 && c[0].after === "cmp", `invitation after ${sub} ${JSON.stringify(c)}`); await s.context().close(); }
    const s = await open(1440, 900, '#shortlist=cx-fin,leg-ironclad'); let c = await cta(s); ok(c.length === 1 && c[0].from === 'atlas_shortlist' && c[0].about === null && c[0].after.includes('verdict') && c[0].items === 3 && c[0].who && /each price leaves out/.test(c[0].first), `invitation for a mixed shortlist ${JSON.stringify(c)}`);
    await s.evaluate(() => { window.print = () => { dispatchEvent(new Event('beforeprint')); dispatchEvent(new Event('afterprint')); }; }); await s.click('[data-act="export"]'); c = await cta(s); ok(c.length === 1 && c[0].from === 'atlas_brief', `invitation after the brief ${JSON.stringify(c)}`);
    ok(await s.evaluate(() => /two business days/.test(document.querySelector('.compare .invite').textContent) && [...document.querySelectorAll('#main [data-cta]')].filter((x) => x.getClientRects().length).length === 1), 'one invitation on the page, and it says what happens');
    { const t = await open(1440, 900, '#find=financial-close-ar'); const x = await t.innerText('#pricing-teaser'); ok(/month-end close/.test(x) && !/resolved/.test(x), `the contracts card fits the purchase ${x}`); await t.evaluate(() => { location.hash = '#finder'; }); await t.waitForTimeout(300); await t.click('#finder-reset').catch(() => {}); ok(/resolved conversation/.test(await t.innerText('#pricing-teaser')), 'and tells its own story when no purchase is known'); await t.context().close(); }
    ok(!/Fin|Ironclad|cx-|leg-/.test(await s.evaluate(() => [...document.querySelectorAll('[data-cta]')].map((a) => a.href).join())), 'no vendor names in any invitation'); await s.context().close(); }
  // The three ways in, the map kept as an option, and what the Atlas doesn't cover
  for (const [w, h, touch] of [[1440, 900, false], [390, 844, true]]) {
    const s = await open(w, h, '', touch); const see = (f, x) => s.evaluate(f, x); const go = async (sel) => { await s.click(sel); await s.waitForTimeout(700); };
    ok(await see(() => location.hash === '' || location.hash === '#finder') && await see(() => document.getElementById('sheet').hidden && document.querySelectorAll('.start').length === 3 && [...document.querySelectorAll('.start')].every((x) => x.getBoundingClientRect().bottom <= innerHeight) && /Not covered yet: HR/.test(document.querySelector('.coverage').innerText)), `[start ${w}] three choices on the first screen, no map, coverage stated`);
    await go('[data-act="uncovered"]'); ok(/doesn’t cover HR, software development/.test(await s.innerText('#pricing')), `[start ${w}] outside coverage gets the general checks`); await s.keyboard.press('Escape');
    await go('#start-find'); ok(await see(() => document.activeElement.textContent === 'Which department needs help?' && document.activeElement.getBoundingClientRect().top < innerHeight), `[start ${w}] find`);
    await go('#start-compare'); ok(await see(() => location.hash === '#compare' && document.querySelectorAll('.choose').length === 47 && document.querySelector('[data-act="see-compare"]').disabled && document.getElementById('filters').hidden), `[start ${w}] compare asks for vendors`);
    await s.fill('#chooser-q', 'nobody'); ok(await see(() => !document.getElementById('chooser-none').hidden), `[start ${w}] says when a vendor is missing`);
    await s.fill('#chooser-q', 'spotd'); await s.click('.choose:visible'); await s.fill('#chooser-q', 'ironc'); await s.click('.choose:visible'); ok(/SpotDraft and Ironclad/.test(await s.innerText('#chooser-status')), `[start ${w}] names what was picked`);
    await go('[data-act="see-compare"]'); ok(await see(() => location.hash === '#shortlist' && document.querySelectorAll('.cmp-col').length === 2), `[start ${w}] side by side`);
    await go('#start-quote'); await s.selectOption('#quote-vendor', 'cx-ada'); ok(await see(() => location.hash === '#pricing=autonomous-support-agents' && document.querySelector('.quoted h3').textContent === 'Ada' && !/ada\b/i.test(document.querySelector('#pricing .advice a').href.replace(/lab_|contact-lbz-advisory/g, ''))), `[start ${w}] a quote is checked and its vendor stays on the page`);
    { const kept = await see(() => localStorage.length && JSON.stringify({ ...localStorage })); await see(() => { window.print = () => { dispatchEvent(new Event('beforeprint')); window.printedBrief = { on: document.documentElement.classList.contains('print-brief'), names: [...document.querySelectorAll('#print-sheet .ps-vendor h2, #print-sheet article h2')].map((x) => x.textContent), text: document.getElementById('print-sheet').textContent }; dispatchEvent(new Event('afterprint')); }; });
      await s.click('[data-act="quote-brief"]'); const b = await see(() => window.printedBrief); ok(b.on && /Ada/.test(b.text) && !/Ironclad|SpotDraft/.test(b.text) && /What the quote adds up to/.test(b.text), `[start ${w}] a brief for the quoted vendor alone ${b.names}`);
      ok(kept === await see(() => localStorage.length && JSON.stringify({ ...localStorage })), `[start ${w}] printing it leaves the shortlist alone`);
      await s.keyboard.press('Escape'); await s.waitForTimeout(300); ok(await see(() => /Ironclad/.test(document.getElementById('print-sheet').textContent) && !/Ada\b/.test(document.getElementById('print-sheet').textContent)), `[start ${w}] the shortlist's own brief comes back`); await go('#start-quote'); await s.selectOption('#quote-vendor', 'cx-ada'); }
    await go('.quoted [data-act="pricing-vendor"]'); ok(await see(() => location.hash === '#cx-ada'), `[start ${w}] on to the evidence`); await s.keyboard.press('Escape'); await s.waitForTimeout(400);
    await go('#start-quote'); await s.selectOption('#quote-vendor', 'cx-zendesk'); ok(await see(() => /50 agents\s*\$69,000 a year/.test(document.querySelector('.quoted').textContent) && /automated resolution/.test(document.querySelector('.quoted .at-size + .note').textContent)), `[start ${w}] a published price adds up on the quote`);
    await s.keyboard.press('Escape'); await s.waitForTimeout(200); await go('#start-quote'); await s.selectOption('#quote-vendor', 'cx-sierra'); ok(await see(() => !document.querySelector('.quoted .at-size')), `[start ${w}] and nothing is worked out for a vendor that quotes`); await s.keyboard.press('Escape'); await s.waitForTimeout(200);
    // A director: the questions come first, a category only adds one, and it prints on one page
    await go('#start-board'); ok(await see(() => location.hash === '#board' && document.querySelectorAll('.board-qs li').length === 5 && document.querySelector('#pricing .ask') === null && document.querySelector('#pricing [data-cta]').href.includes('placement=atlas_board')), `[start ${w}] a director gets five questions at once`);
    await s.selectOption('#board-buying', 'Contract Lifecycle (CLM)'); ok(await see((q) => location.hash === '#board=contract-lifecycle-clm' && document.getElementById('board-buying').value === 'Contract Lifecycle (CLM)' && document.querySelector('#pricing .ask-q').textContent === q, guide.problems['Contract Lifecycle (CLM)'].notes.ask), `[start ${w}] and one more for the purchase`);
    await see(() => { window.print = () => { dispatchEvent(new Event('beforeprint')); window.boardPage = { on: document.documentElement.classList.contains('print-brief'), title: document.title, text: document.getElementById('print-sheet').textContent }; dispatchEvent(new Event('afterprint')); }; }); await s.click('[data-act="board-print"]'); { const x = await see(() => window.boardPage); ok(x.on && x.title === 'Questions before the board approves' && /What result would make us stop/.test(x.text) && /last three customers/.test(x.text) && !/Draft/.test(x.text), `[start ${w}] prints the questions ${x.title}`); }
    await see(() => { document.documentElement.classList.add('print-brief'); }); { const pages = (await s.pdf({ format: 'Letter' })).toString('latin1').match(/\/Type\s*\/Page[^s]/g).length; ok(pages === 1, `[start ${w}] on one page, not ${pages}`); }
    await go('[data-act="board-contract"]'); ok(await see(() => location.hash === '#pricing=contract-lifecycle-clm' && document.querySelectorAll('.settle li').length > 3), `[start ${w}] on to the contract`); await s.keyboard.press('Escape'); await s.waitForTimeout(300);
    await go('#tab-atlas'); ok(await see(() => location.hash === '#map' && !document.getElementById('sheet').hidden), `[start ${w}] the map is one tap away`); await s.context().close(); }
  const combos = await q.evaluate(async () => {
    const { derive, shortlist } = await import('./js/data.js'); const get = async (f) => (await fetch(f)).json();
    const raw = await get('vendors.json'); const guide = await get('guidance.json'); const a = derive(raw, guide); const bad = []; let n = 0;
    for (const s of a.subs) for (const l of ['', ...a.lifts.map((x) => x.name)]) for (const z of ['', ...a.sizes]) {
      const r = shortlist(a, { fn: s.fn, sub: s.name, lift: l, size: z }); n++;
      const want = raw.vendors.filter((v) => [v.sub_category, ...(v.also_solves || [])].includes(s.name) && (!l || v.no_dev_team_lift === l) && (!z || v.target_company_size.includes(z))).length;
      if (r.total !== want || r.items.length !== Math.min(4, want) || r.items.some((v) => ![v.sub, ...v.also].includes(s.name) || (l && v.lift !== l) || (z && !v.sizes.includes(z)))) bad.push([s.name, l, z, r.total, want]);
      if (r.items.some((v, i) => i && r.items[i - 1].rating.score === v.rating.score && r.items[i - 1].rating.reviews < v.rating.reviews)) bad.push(['equal ratings, fewer reviews first', s.name]);
      if (r.items.some((v, i) => i && (r.items[i - 1].rating.score ?? 0) < (v.rating.score ?? 0))) bad.push(['a lower rating comes first', s.name]);
    }
    return { n, bad, goals: a.subs.filter((s) => s.goal === s.name).length, stale: Object.keys(guide.problems).filter((k) => !a.subs.some((s) => s.name === k)), drafts: a.subs.filter((s) => s.notes && s.notes.status !== 'approved').length };
  });
  console.log('finder combinations checked:', combos.n, 'unapproved notes in the public file:', combos.drafts, 'bad:', JSON.stringify(combos.bad.slice(0, 5)));
  ok(!combos.drafts && !combos.bad.length && !combos.goals && !combos.stale.length, 'finder never pads and every problem has plain wording ' + JSON.stringify(combos));
  // one honest match, a mixed-measures warning, software already owned, and drafts for the owner only
  const say = async (hash, own) => { const x = await open(1280, 800, hash); if (own) { await x.selectOption('#f-own', own); await x.waitForTimeout(200); } const t = await x.innerText('.compare'); await x.close(); return t; };
  const one = await say('#find=fp-a-planning'); ok(/One vendor in this edition matches your requirements/.test(one) && /Evaluating a vendor you don’t see here/.test(one) && /Pigment/.test(one) && !/Brex|Ramp/.test(one), 'one honest match');
  const mix = await say('#shortlist=cx-sierra,cx-fin'); ok(/A 61% containment rate may be worse than a 51% resolution rate/.test(mix), 'containment and resolution warning'); ok(!/61% containment rate/.test(await say('#shortlist=fin-ramp,fin-bill')), 'no containment warning where it does not apply');
  ok(/You already use HubSpot/.test(await say('#find=revenue-deal-intelligence', 'HubSpot')), 'software already owned'); ok(/doesn’t list a Notion product/.test(await say('#find=fp-a-planning', 'Notion')), 'owned software that does not fit');
  // buying notes: approved ones show, drafts do not, and a review copy tags its drafts
  const notes = async (status, flag) => { const x = await b.newPage(); await x.route('**/guidance.json', async (r) => { const g = JSON.parse(fs.readFileSync((process.env.SRC || new URL('..', import.meta.url).pathname) + '/guidance.json', 'utf8')); g.problems['Autonomous Support Agents'].notes = { status, ask: 'NOTE-A', pilot: 'NOTE-B', elsewhere: 'NOTE-C' }; if (flag) g.show_drafts = true; await r.fulfill({ json: g }); }); await x.goto(BASE + '#cx-sierra'); await x.waitForSelector('.dossier.is-open'); const t = await x.innerText('.dossier'); await x.close(); return [/NOTE-A[\s\S]*NOTE-B[\s\S]*NOTE-C/.test(t), /Draft for Liat/.test(t)].join(); };
  ok(await notes('approved') === 'true,false' && await notes('draft') === 'false,false' && await notes('draft', true) === 'true,true', 'buying notes wait for approval');
  const ph = await open(390, 844, '', true); ok(await ph.evaluate(() => document.getElementById('app').dataset.view === 'finder'), 'phones open on the finder'); await ph.close();
  await q.close();
}

// 7. Shortlist: toggle on index, dossier and compare; persistence; flags; clear and undo; over five
const KEY = 'executive-ai-vendor-atlas:shortlist:v1';
for (const [w, h, touch] of [[1440, 900, false], [1024, 768, false], [390, 844, true]]) {
  if (!run('short')) continue;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
  const p = await ctx.newPage(); const tag = `[shortlist ${w}]`;
  p.on('console', (m) => m.type() === 'error' && errors.push(`${tag} ${m.text()}`));
  p.on('pageerror', (e) => errors.push(`${tag} pageerror ${e.message}`));
  const boot = async (hash = '') => { await p.goto('about:blank'); await p.goto(BASE + hash); await p.waitForSelector('#app[data-ready="true"]'); await p.waitForTimeout(800); };
  const st = () => p.evaluate((k) => ({ stored: JSON.parse(localStorage.getItem(k) || '[]'), n: document.getElementById('saved-n').textContent.trim(), flags: [...document.querySelectorAll('.place.is-saved')].map((e) => e.dataset.id).sort(), pressed: document.getElementById('saved-open').getAttribute('aria-pressed'), cols: [...document.querySelectorAll('.cmp-col')].length, hash: location.hash, sx: document.documentElement.scrollWidth - innerWidth }), KEY);
  await boot('#map');
  await p.click('.island-title >> nth=1');
  await p.waitForTimeout(1100);
  const rows = p.locator('.index.is-open .index-item .save');
  await rows.nth(0).click(); await rows.nth(1).click(); await p.waitForTimeout(250);
  let s1 = await st();
  ok(s1.stored.length === 2 && s1.n === '2' && s1.flags.length === 2 && s1.flags.join() === [...s1.stored].sort().join(), `${tag} two saved from the index ${JSON.stringify(s1)}`);
  ok(await rows.nth(0).getAttribute('aria-pressed') === 'true' && await rows.nth(2).getAttribute('aria-pressed') === 'false', `${tag} index bookmark pressed state`);
  await p.evaluate(() => { location.hash = 'leg-harvey'; }); await p.waitForTimeout(900);
  await p.click('.dossier .save'); await p.waitForTimeout(250);
  s1 = await st();
  ok(s1.stored.length === 3 && s1.stored[2] === 'leg-harvey' && s1.n === '3', `${tag} saved from the dossier ${JSON.stringify(s1)}`);
  ok(/Shortlisted/.test(await p.textContent('.dossier .save')), `${tag} dossier button reads Shortlisted`);
  await boot('#map');
  s1 = await st();
  ok(s1.stored.length === 3 && s1.n === '3' && s1.flags.length === 3, `${tag} survives a reload ${JSON.stringify(s1)}`);
  await p.click('#saved-open'); await p.waitForTimeout(700);
  s1 = await st();
  ok(s1.cols === 3 && s1.hash === '#shortlist' && s1.pressed === 'true' && s1.sx <= 0, `${tag} compare shortlist view ${JSON.stringify(s1)}`);
  const colInfo = await p.evaluate(() => [...document.querySelectorAll('.cmp-col')].map((c) => ({ mark: (() => { const i = c.querySelector('.cmp-title .mark img'); return !!i && i.complete && i.naturalWidth > 0; })(), link: c.querySelector('.proof-source a')?.href || '', save: c.querySelector('.save')?.getAttribute('aria-pressed') })));
  ok(colInfo.every((c) => c.mark && c.link && c.save === 'true'), `${tag} columns have mark, source and bookmark ${JSON.stringify(colInfo)}`);
  ok(/Three vendors on your shortlist/.test(await p.innerText('.compare h2')), `${tag} heading for three`);
  await p.click('.cmp-col .save >> nth=0'); await p.waitForTimeout(600);
  s1 = await st(); ok(s1.cols === 2 && s1.stored.length === 2 && s1.n === '2', `${tag} remove from compare ${JSON.stringify(s1)}`);
  await p.click('.compare [data-act="clear"]'); await p.waitForTimeout(500);
  s1 = await st(); ok(s1.cols === 0 && s1.stored.length === 0 && s1.n === '0', `${tag} clear ${JSON.stringify(s1)}`);
  await p.click('[data-act="undo-clear"]'); await p.waitForTimeout(500);
  s1 = await st(); ok(s1.cols === 2 && s1.stored.length === 2, `${tag} undo clear ${JSON.stringify(s1)}`);
  // six saved: the grid scrolls inside itself, the page does not
  await p.evaluate((k) => localStorage.setItem(k, JSON.stringify(['fin-ramp', 'mkt-jasper', 'sal-gong', 'cx-sierra', 'leg-harvey', 'ops-glean', 'not-a-vendor'])), KEY);
  await boot('#shortlist');
  s1 = await st();
  const wide = await p.evaluate(() => ({ wide: (() => { const g = document.querySelector('.compare-grid'); return g.scrollWidth > g.clientWidth; })(), head: document.querySelector('.compare .lead').innerText, marks: [...document.querySelectorAll('.cmp-col .mark img')].filter((i) => i.complete && i.naturalWidth > 0).length }));
  ok(s1.cols === 6 && s1.n === '6' && s1.sx <= 0 && wide.marks === 6 && wide.wide && /Scroll sideways/.test(wide.head), `${tag} six saved, unknown id dropped ${JSON.stringify({ ...s1, ...wide })}`);
  // unreadable storage value
  await p.evaluate((k) => localStorage.setItem(k, '{not json'), KEY);
  await boot('#shortlist');
  s1 = await p.evaluate(() => ({ n: document.getElementById('saved-n').textContent.trim(), empty: /shortlist/i.test(document.querySelector('.compare h2')?.innerText || ''), cols: document.querySelectorAll('.cmp-col').length }));
  ok(s1.n === '0' && s1.cols === 0 && s1.empty, `${tag} unreadable storage falls back to empty ${JSON.stringify(s1)}`);
  await ctx.close();
}
if (run('short')) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { const deny = () => { throw new DOMException('denied', 'SecurityError'); }; Object.defineProperty(window, 'localStorage', { get: deny }); });
  const p = await ctx.newPage();
  p.on('console', (m) => m.type() === 'error' && errors.push(`[no storage] ${m.text()}`));
  p.on('pageerror', (e) => errors.push(`[no storage] pageerror ${e.message}`));
  await p.goto(BASE + '#leg-harvey'); await p.waitForSelector('#app[data-ready="true"]'); await p.waitForTimeout(900);
  await p.click('.dossier .save'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.getElementById('saved-n').textContent.trim() === '1' && document.querySelectorAll('.place.is-saved').length === 1), '[no storage] shortlist works in memory');
  await ctx.close();
}

// 8. Pricing guardrails briefing
for (const [w, h, touch] of [[1440, 900, false], [1024, 768, false], [390, 844, true]]) {
  if (!run('price')) continue;
  const p = await open(w, h, '', touch); const tag = `[pricing ${w}]`;
  await p.click('#pricing-open'); await p.waitForTimeout(600);
  const g = await p.evaluate(() => { const d = document.getElementById('pricing'); const r = d.getBoundingClientRect(); return { open: d.open, hash: location.hash, r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], vw: innerWidth, vh: innerHeight, sx: d.scrollWidth - d.clientWidth, items: [...d.querySelectorAll('.guard')].map((li) => ({ name: li.querySelector('h4').textContent, benefit: li.querySelector('.guard-benefit span').textContent, check: li.querySelector('.guard-check span').textContent, who: [...li.querySelectorAll('.pill > span:last-child')].map((c) => c.textContent), linked: li.querySelectorAll('button.pill').length, marks: li.querySelectorAll('.pill .mark').length })) }; });
  // Nothing chosen yet: the guide asks, and assumes nothing.
  ok(await p.evaluate(() => document.querySelectorAll('#pricing [data-act="buying"]').length === 19 && !document.querySelector('#pricing .calc') && !document.querySelector('#pricing .settle') && !document.querySelector('.all-models').open), `${tag} asks what they are buying`);
  await p.click('[data-act="buying"][data-sub="other"]'); ok(await p.evaluate(() => /doesn’t cover HR, software development/.test(document.getElementById('pricing').innerText) && !document.querySelector('#pricing .guard') && document.querySelectorAll('#pricing .settle li').length === 5 && location.hash === '#pricing' && !document.querySelector('#pricing .calc') && !/lab_category/.test(document.querySelector('#pricing .advice a').href)), `${tag} says when a category is not covered`);
  await p.click('[data-act="rebuy"]'); await p.click('[data-act="buying"][data-sub="Autonomous Support Agents"]');
  ok(await p.evaluate(() => location.hash === '#pricing=autonomous-support-agents' && document.activeElement.id === 'pricing-title' && new URL(document.querySelector('#pricing .advice a').href).searchParams.get('lab_category') === 'autonomous_support_agents'), `${tag} answers for the purchase chosen`);
  const bill = () => p.evaluate(() => ['now', 'double', 'lost'].map((k) => document.getElementById('calc-' + k).textContent).join(' '));
  ok(!(await bill()).trim() && await p.isHidden('.calc-out') && await p.isHidden('#calc-volume-error'), `${tag} calculator waits for a volume`); await p.fill('#calc-volume', '100000'); ok(await bill() === '$720,000 $1,440,000 $72,000', `${tag} calculator example ${await bill()}`); await p.fill('#calc-price', '0.5'); ok(await bill() === '$360,000 $720,000 $36,000', `${tag} calculator updates`); await p.fill('#calc-volume', '');
  ok(!(await bill()).trim() && await p.isVisible('#calc-volume-error') && await p.isHidden('.calc-out'), `${tag} empty volume pauses the estimate`);
  await p.fill('#calc-volume','100000'); await p.fill('#calc-rate','101');
  ok(!(await bill()).trim() && await p.isVisible('#calc-rate-error'), `${tag} high percentage rejected`);
  await p.fill('#calc-rate','60'); await p.fill('#calc-price','-1');
  ok(!(await bill()).trim() && await p.isVisible('#calc-price-error'), `${tag} negative price rejected`);
  await p.fill('#calc-price','1');
  ok(await bill() === '$720,000 $1,440,000 $72,000', `${tag} valid values restore estimate`);
  // The estimate follows the reader into the brief, says which figures are only examples, and never into a link.
  const brief = (ids) => p.evaluate(async (ids) => { const d = document.getElementById('pricing'); if (d.open) await new Promise((r) => { d.addEventListener('close', () => setTimeout(r, 100), { once: true }); d.close(); }); location.hash = 'shortlist=' + ids; for (let i = 0; i < 60 && !document.getElementById('print-sheet').textContent.includes(ids.startsWith('cx') ? 'Intercom Fin' : 'Ironclad'); i++) await new Promise((r) => setTimeout(r, 50)); const x = document.querySelector('#print-sheet .ps-estimate'); return { t: x ? x.textContent.replace(/\s+/g, ' ').trim() : '', leak: /720|100,?000/.test(location.href + [...document.querySelectorAll('a[href*="liatbenzur.com"]')].map((a) => a.href).join(' ')) }; }, ids);
  await p.fill('#calc-price', '0.99'); const e1 = await brief('cx-fin,cx-ada'); ok(/^Your estimate: \$712,800 a year in usage charges\. 100,000 conversations a month, 60% billed as resolved, at \$0\.99 each\. If your volume doubles, \$1,425,600\./.test(e1.t) && /The Atlas supplied 60% billed as resolved as a starting figure\. Check it against your quote\./.test(e1.t) && /Use it only for vendors that charge for each conversation/.test(e1.t) && !e1.leak, `${tag} estimate in the brief ${JSON.stringify(e1)}`);
  ok(!(await brief('leg-ironclad,leg-spotdraft')).t, `${tag} no support estimate in a legal brief`);
  await p.evaluate(() => { location.hash = 'pricing=autonomous-support-agents'; }); await p.waitForTimeout(500); await p.fill('#calc-volume', ''); ok(!(await brief('cx-fin,cx-ada')).t, `${tag} no estimate without a total`);
  await p.evaluate(() => { location.hash = 'pricing=autonomous-support-agents'; }); await p.waitForTimeout(500); await p.fill('#calc-volume', '100000'); await p.fill('#calc-price', '1');
  ok(g.open && g.hash === '#pricing' && g.r[0] >= 0 && g.r[2] <= g.vw + 1 && g.r[3] <= g.vh + 1 && g.sx <= 1, `${tag} dialog open and on screen ${JSON.stringify({ ...g, items: undefined })}`);
  ok(g.items.length === data.pricing_guardrails.length && g.items.length === 4, `${tag} guardrail count ${g.items.length}`);
  data.pricing_guardrails.forEach((x, i) => { const it = g.items[i] || {};
    ok(it.name === x.commercial_model && it.benefit === x.primary_benefit && it.check === x.advisor_check, `${tag} guardrail ${i + 1} text`);
    ok(JSON.stringify(it.who) === JSON.stringify(x.representative_vendors) && it.linked === x.representative_vendors.length && it.marks === x.representative_vendors.length, `${tag} guardrail ${i + 1} vendors ${JSON.stringify(it)}`); });
  await p.click('.all-models summary'); await p.click('.pill[data-act="pricing-vendor"] >> nth=1'); await p.waitForTimeout(900);
  ok(await p.evaluate(() => !document.getElementById('pricing').open && !!document.querySelector('.dossier.is-open') && location.hash.length > 2 && location.hash !== '#pricing'), `${tag} vendor chip opens its dossier`);
  await p.locator('.dossier [data-act="pricing"]').scrollIntoViewIfNeeded(); await p.click('.dossier [data-act="pricing"]'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.getElementById('pricing').open), `${tag} opens from the dossier`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => !document.getElementById('pricing').open && !!document.querySelector('.dossier.is-open') && location.hash !== '#pricing'), `${tag} Esc closes the briefing and keeps the dossier`);
  await p.close();
  const q = await open(w, h, '#pricing', touch);
  ok(await q.evaluate(() => document.getElementById('pricing').open && document.querySelectorAll('.guard').length === 4), `${tag} deep link`);
  await q.click('#pricing [data-act="panel-close"]'); await q.waitForTimeout(400);
  ok(await q.evaluate(() => !document.getElementById('pricing').open && /^(#map|#finder)?$/.test(location.hash)), `${tag} close button`);
  await q.click('#about-open'); await q.waitForTimeout(400); const ab = await q.innerText('#about');
  ok(/publicly documented customer outcomes/.test(ab) && /highest public rating first/.test(ab) && /published by the vendors themselves/.test(ab) && /I personally hold investments in Microsoft and BILL, and in broad funds/.test(ab) && /I have no commercial relationship with any vendor in the Atlas\. I used to work at Microsoft, whose Copilot is listed here\./.test(ab), `${tag} selection, evidence, ranking and independence are explained`);
  await q.close();
}

if (run('verdict')) {
  // the advice must not depend on the order vendors were picked in
  const p = await open(1440, 900);
  const r = await p.evaluate(async () => {
    const { derive } = await import('./js/data.js'); const { differences, gaps } = await import('./js/insight.js'); const get = async (f) => (await fetch(f)).json();
    const a = derive(await get('vendors.json'), await get('guidance.json')); const bad = []; let n = 0;
    const turn = (x) => (x.length < 2 ? [x] : x.flatMap((v, i) => turn([...x.slice(0, i), ...x.slice(i + 1)]).map((t) => [v, ...t])));
    const say = (x) => JSON.stringify([differences(x), gaps(x)]);
    const check = (x) => { const one = say(x); n++; if (turn(x).some((t) => say(t) !== one)) bad.push(`order changes ${x.map((v) => v.id)}`); if (/undefined|NaN|null/.test(one)) bad.push(`broken text ${x.map((v) => v.id)}`);
      const top = Math.max(...x.map((v) => v.liftIndex)); const low = Math.min(...x.map((v) => v.liftIndex)); const effort = (differences(x).find((d) => d[0] === 'Work for your team') || ['', ''])[1].replaceAll('incl. ', 'incl '); const most = effort.split('. ').find((s) => /the highest \(/.test(s)) || '';
      if (x.length > 1 && top !== low) for (const v of x) if (most.includes(v.name.replaceAll('incl. ', 'incl ')) !== (v.liftIndex === top)) bad.push(`${v.name} in "${most}"`); };
    for (const s of a.subs) { const v = s.vendors; for (let i = 1; i < 1 << v.length; i++) check(v.filter((_, k) => i & (1 << k))); }
    for (let i = 0; i + 3 < a.vendors.length; i++) check([0, 1, 2, 3].map((k) => a.vendors[(i + k * 11) % a.vendors.length]));
    return { n, bad: bad.slice(0, 8) };
  });
  ok(r.n > 80 && !r.bad.length, `verdict ${JSON.stringify(r)}`); console.log('shortlists checked in every order:', r.n); await p.close();
  // phones: the table lists every vendor, and the bar moves between whole cards
  const q = await open(390, 844, '#find=autonomous-support-agents', true);
  const at = () => q.evaluate(() => { const g = document.querySelector('.compare-grid').getBoundingClientRect(); const on = [...document.querySelectorAll('.cmp-col')].filter((c) => { const b = c.getBoundingClientRect(); return b.right > g.left + 2 && b.left < g.right - 2; }); return { now: document.querySelector('.compare-nav strong').textContent, pos: document.querySelector('.compare-nav span').textContent, seen: on.map((c) => c.querySelector('h3').textContent), rows: document.querySelectorAll('.cmp-sum tbody tr').length, sx: document.documentElement.scrollWidth - innerWidth }; });
  let s = await at(); ok(s.rows === 4 && s.pos === '1 of 4' && s.seen.length === 1 && s.sx <= 0, `[390] one whole card ${JSON.stringify(s)}`);
  await q.click('[data-act="jump"] >> nth=2'); await q.waitForTimeout(900); s = await at(); ok(s.pos === '3 of 4' && s.seen.length === 1 && s.seen[0] === s.now, `[390] jump ${JSON.stringify(s)}`);
  await q.click('.compare-nav [aria-label="Next vendor"]'); await q.waitForTimeout(900); s = await at(); ok(s.pos === '4 of 4' && s.seen[0] === s.now && await q.getAttribute('.compare-nav [aria-label="Next vendor"]', 'aria-disabled') === 'true', `[390] next ${JSON.stringify(s)}`);
  await q.click('.compare-nav [aria-label="Previous vendor"]'); await q.waitForTimeout(900); s = await at(); ok(s.pos === '3 of 4', `[390] previous ${JSON.stringify(s)}`);
  ok(await q.evaluate(() => { const e = document.getElementById('problem-value'); return getComputedStyle(e).display !== 'none' && e.textContent === 'Resolve customer issues without adding headcount' && e.scrollWidth <= e.clientWidth + 1; }), '[390] the whole problem shows'); await q.close();
  // The guide opens on what the reader is looking at, and asks when that isn't one purchase.
  const guided = (c) => c.evaluate(() => ({ hash: location.hash, calc: !!document.querySelector('#pricing .calc'), steps: document.querySelectorAll('.settle li').length, who: [...document.querySelectorAll('.charges button')].map((x) => x.textContent), near: [...document.querySelectorAll('.panel-inner > .buy-group .buy')].map((x) => x.dataset.sub), link: document.querySelector('#pricing .advice a').href }));
  const slugOf = (sub) => sub.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  for (const sub of [...new Set(data.vendors.map((v) => v.sub_category))]) { const c = await open(1440, 900, `#pricing=${slugOf(sub)}`); const g = await guided(c); const want = data.vendors.filter((v) => v.sub_category === sub || (v.also_solves || []).includes(sub)).map((v) => v.name).sort();
    ok(g.hash === `#pricing=${slugOf(sub)}` && g.steps === guide.problems[sub].contract.length + 3 && g.steps > 1 && g.who.slice().sort().join() === want.join() && g.calc === ['Autonomous Support Agents', 'Helpdesk & CRM-Native CX'].includes(sub) && new URL(g.link).searchParams.get('lab_category') === slugOf(sub).replaceAll('-', '_') && !data.vendors.some((v) => g.link.includes(v.name)), `contracts for ${sub} ${JSON.stringify(g)}`); await c.close(); }
  for (const [hash, click, want, near] of [['#cx-sierra', '.dossier [data-act="pricing"]', 'autonomous-support-agents', 0], ['#fin-pigment', '.dossier [data-act="pricing"]', 'fp-a-planning', 0], ['#find=contract-lifecycle-clm', '#pricing-open', 'contract-lifecycle-clm', 0], ['#shortlist=leg-ironclad,leg-spotdraft', '#pricing-open', 'contract-lifecycle-clm', 0], ['#shortlist=leg-ironclad,cx-fin', '#pricing-open', '', 2], ['#pricing=nonsense', '', '', 0]]) {
    const c = await open(1440, 900, hash); if (click) await c.click(click); const g = await guided(c); ok(g.hash === (want ? `#pricing=${want}` : '#pricing') && Boolean(g.steps) === Boolean(want) && g.near.length === near, `contracts from ${hash} ${JSON.stringify(g)}`); await c.close(); }
}

if (run('mono')) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); const real = [];
  p.on('console', (m) => m.type() === 'error' && !/404|Failed to load resource/.test(m.text()) && real.push(m.text()));
  p.on('pageerror', (e) => real.push('pageerror ' + e.message));
  await p.route('**/vendors.json', async (route) => { const d = JSON.parse(JSON.stringify(data)); const v = JSON.parse(JSON.stringify(d.vendors.find((x) => x.id === 'fin-ramp'))); v.id = 'fin-northwind'; v.name = 'Northwind Ledger'; d.vendors.push(v); await route.fulfill({ json: d }); });
  await p.route('**/assets/marks/cx-sierra.png', (route) => route.fulfill({ status: 404, body: '' }));
  await p.goto(BASE + '#fin-northwind'); await p.waitForSelector('#app[data-ready="true"]'); await p.waitForTimeout(1200);
  const f = await p.evaluate(() => { const see = (id) => [...document.querySelectorAll(`.mark[data-mark="${id}"]`)].map((m) => { const i = m.querySelector('img'); const mono = m.querySelector('.mark-mono'); return { missing: m.classList.contains('is-missing'), mono: mono?.textContent, monoShown: mono ? getComputedStyle(mono).display !== 'none' : false, imgShown: i ? getComputedStyle(i).display !== 'none' : false }; }); return { places: document.querySelectorAll('.place').length, name: document.querySelector('.dossier.is-open h2')?.textContent, nw: see('fin-northwind'), sierra: see('cx-sierra'), others: document.querySelectorAll('.mark.is-missing').length }; });
  ok(f.places === data.vendors.length + 1 && f.name === 'Northwind Ledger', `[fallback] new vendor appears ${f.places} ${f.name}`);
  ok(f.nw.length >= 1 && f.nw.every((m) => m.missing && m.mono === 'NL' && m.monoShown && !m.imgShown), `[fallback] new vendor monogram ${JSON.stringify(f.nw)}`);
  ok(f.sierra.length >= 1 && f.sierra.every((m) => m.missing && m.monoShown && !m.imgShown), `[fallback] failed mark monogram ${JSON.stringify(f.sierra)}`);
  ok(f.others === f.nw.length + f.sierra.length, `[fallback] only those two fall back (${f.others})`);
  await p.screenshot({ path: new URL('./shots/fallback.png', import.meta.url).pathname });
  ok(real.length === 0, `[fallback] script errors ${JSON.stringify(real)}`);
  console.log('monogram fallback verified:', JSON.stringify({ newVendor: f.nw[0], copies: f.nw.length, failedMark: f.sierra[0] }));
  await ctx.close();
}
console.log('FAILS', fails.length, fails.slice(0, 15));
console.log('CONSOLE ERRORS', errors.length, errors.slice(0, 10));
await b.close();
