import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'fs';
const data = JSON.parse(fs.readFileSync('' + (process.env.SRC || new URL('..', import.meta.url).pathname) + '/vendors.json', 'utf8'));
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

// 1. Proof-first integrity: every vendor, every proof point, exact source URL, in dossier + hover + compare.
for (const [w, h, touch] of [[1440, 900, false], [1024, 768, false], [390, 844, true]]) {
  if (!run('d' + w)) continue;
  const p = await open(w, h, '', touch);
  let n = 0, links = 0;
  for (const v of data.vendors) {
    await p.evaluate((id) => { location.hash = id; }, v.id);
    await p.waitForFunction((name) => document.querySelector('.dossier.is-open h2')?.textContent === name, v.name, { timeout: 4000 });
    const got = await p.evaluate(() => ({
      proofs: [...document.querySelectorAll('.dossier .proof')].map((a) => ({ customer: a.querySelector('.proof-customer').textContent, outcome: a.querySelector('.proof-outcome').textContent, href: a.querySelector('a').getAttribute('href'), target: a.querySelector('a').target, rel: a.querySelector('a').rel, linkText: a.querySelector('a').textContent.trim() })),
      heads: [...document.querySelectorAll('.dossier .d-sec > h3')].map((x) => x.textContent),
      problem: document.querySelector('.dossier .problem').textContent, watch: document.querySelector('.dossier .d-watch p').textContent,
      lift: document.querySelector('.dossier .lift-name').textContent, site: document.querySelector('.dossier-meta a')?.getAttribute('href'),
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
    ok(got.heads.join('|') === 'Verified customer proof|Problem solved|No-dev-team lift|Public rating and maturity|Advisor’s watch-out|Pricing', `${v.id}: section order ${got.heads.join('|')}`);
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
  const p = await open(1440, 900);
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
  ok(await p.evaluate(() => location.hash === ''), 'hash cleared');
  await p.keyboard.press('Escape'); await p.waitForTimeout(900);
  ok(await p.evaluate(() => document.getElementById('app').dataset.focus === 'overview'), 'esc returns to overview');
  // 4. wheel zoom in/out, drag; frame pacing during a flight
  await p.mouse.move(700, 500);
  for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, -120); await p.waitForTimeout(30); }
  await p.waitForTimeout(700);
  ok(await p.evaluate(() => document.getElementById('map').dataset.lod === '2'), 'wheel zoom reaches detail labels');
  await p.mouse.down(); await p.mouse.move(600, 430, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(300);
  for (let i = 0; i < 16; i++) { await p.mouse.wheel(0, 120); await p.waitForTimeout(30); }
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
  // 5. key chip toggles lift filter & sentence
  await p.keyboard.press('Escape'); await p.waitForTimeout(800);
  await p.click('.lift-chip >> nth=0'); await p.waitForTimeout(300);
  const lit = await p.evaluate(() => ({ dim: document.querySelectorAll('.place.is-dim').length, sent: document.getElementById('sentence').innerText, status: document.getElementById('finder-status').innerText }));
  ok(lit.dim === data.vendors.filter((v) => v.no_dev_team_lift !== 'Plug & Play').length && /Plug & Play/.test(lit.sent), 'lift chip filter: ' + JSON.stringify(lit));
  await p.click('#finder-cta'); await p.waitForTimeout(900);
  const cmp = await p.evaluate(() => ({ cols: document.querySelectorAll('.cmp-col').length, links: [...document.querySelectorAll('.cmp-col .proof-source a')].map((a) => a.href), view: document.getElementById('app').dataset.view, hash: location.hash, sx: document.querySelector('.compare').scrollWidth - document.querySelector('.compare').clientWidth }));
  ok(cmp.cols >= 3 && cmp.cols <= 5 && cmp.links.length === cmp.cols && cmp.view === 'finder' && cmp.hash === '#finder' && cmp.sx <= 1, 'compare: ' + JSON.stringify(cmp));
  await p.click('.cmp-col [data-act="dossier"] >> nth=0'); await p.waitForTimeout(700);
  ok(await p.evaluate(() => document.querySelector('.dossier.is-open') && !document.getElementById('scrim').hidden), 'dossier over finder with scrim');
  await p.click('.dossier [data-act="locate"]'); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => document.getElementById('app').dataset.view === 'atlas' && document.querySelector('.place.is-selected')), 'show on map');
  await p.close();
}
if (run('links')) {
  const p = await open(1440, 900, '#cx-sierra');
  ok(await p.evaluate(() => document.querySelector('.dossier.is-open h2')?.textContent === 'Sierra' && document.querySelector('.index.is-open') && document.querySelector('.place.is-selected')?.dataset.id === 'cx-sierra'), 'deep link to vendor');
  const box = await p.evaluate(() => { const d = document.querySelector('.dossier').getBoundingClientRect(); return { l: d.left, r: d.right, w: innerWidth }; });
  ok(box.r <= box.w + 1 && box.l > 0, 'deep-linked dossier on screen ' + JSON.stringify(box));
  const pm = await open(390, 844, '#cx-sierra', true);
  ok(await pm.evaluate(() => document.querySelector('.dossier.is-open h2')?.textContent === 'Sierra' && !document.getElementById('scrim').hidden), 'deep link to vendor (phone)');
  await pm.close();
  await p.close();
  const q = await open(390, 844, '#finder', true);
  ok(await q.evaluate(() => document.getElementById('app').dataset.view === 'finder' && document.querySelectorAll('.fn-card').length === 6), 'deep link to finder');
  const combos = await q.evaluate(async () => {
    const { derive, shortlist } = await import('./js/data.js');
    const a = derive(await (await fetch('vendors.json')).json());
    let n = 0, bad = [];
    for (const f of a.functions) for (const s of ['', ...f.subs.map((x) => x.name)]) for (const l of ['', ...a.lifts.map((x) => x.name)]) for (const z of ['', ...a.sizes]) {
      const r = shortlist(a, { fn: f.name, sub: s, lift: l, size: z }); n++;
      if (r.items.length < 3 || r.items.length > 5) bad.push([f.name, s, l, z, r.items.length]);
      if (r.items.some((it) => !it.strict && !it.notes.length)) bad.push(['no-note', f.name, s, l, z]);
    }
    return { n, bad };
  });
  console.log('finder combinations checked:', combos.n, 'bad:', JSON.stringify(combos.bad.slice(0, 5)));
  ok(combos.bad.length === 0, 'finder combos');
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
  await boot();
  if (touch) await p.tap('.island-title >> nth=1'); else await p.click('.island-title >> nth=1');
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
  ok(/Shortlisted/.test(await p.innerText('.dossier .save')), `${tag} dossier button reads Shortlisted`);
  await boot('');
  s1 = await st();
  ok(s1.stored.length === 3 && s1.n === '3' && s1.flags.length === 3, `${tag} survives a reload ${JSON.stringify(s1)}`);
  await p.click('#saved-open'); await p.waitForTimeout(700);
  s1 = await st();
  ok(s1.cols === 3 && s1.hash === '#shortlist' && s1.pressed === 'true' && s1.sx <= 0, `${tag} compare shortlist view ${JSON.stringify(s1)}`);
  const colInfo = await p.evaluate(() => [...document.querySelectorAll('.cmp-col')].map((c) => ({ mark: (() => { const i = c.querySelector('.cmp-title .mark img'); return !!i && i.complete && i.naturalWidth > 0; })(), link: c.querySelector('.proof-source a')?.href || '', save: c.querySelector('.save')?.getAttribute('aria-pressed') })));
  ok(colInfo.every((c) => c.mark && c.link && c.save === 'true'), `${tag} columns have mark, source and bookmark ${JSON.stringify(colInfo)}`);
  ok(/Three finalists/.test(await p.innerText('.saved-head')), `${tag} heading for three`);
  await p.click('.cmp-col .save >> nth=0'); await p.waitForTimeout(600);
  s1 = await st(); ok(s1.cols === 2 && s1.stored.length === 2 && s1.n === '2', `${tag} remove from compare ${JSON.stringify(s1)}`);
  await p.click('[data-act="clear"]'); await p.waitForTimeout(500);
  s1 = await st(); ok(s1.cols === 0 && s1.stored.length === 0 && s1.n === '0', `${tag} clear ${JSON.stringify(s1)}`);
  await p.click('[data-act="undo-clear"]'); await p.waitForTimeout(500);
  s1 = await st(); ok(s1.cols === 2 && s1.stored.length === 2, `${tag} undo clear ${JSON.stringify(s1)}`);
  // six saved: the grid scrolls inside itself, the page does not
  await p.evaluate((k) => localStorage.setItem(k, JSON.stringify(['fin-ramp', 'mkt-jasper', 'sal-gong', 'cx-sierra', 'leg-harvey', 'ops-glean', 'not-a-vendor'])), KEY);
  await boot('#shortlist');
  s1 = await st();
  const wide = await p.evaluate(() => ({ wide: !!document.querySelector('.compare-grid.is-wide'), head: document.querySelector('.saved-head').innerText, marks: [...document.querySelectorAll('.cmp-col .mark img')].filter((i) => i.complete && i.naturalWidth > 0).length }));
  ok(s1.cols === 6 && s1.n === '6' && s1.sx <= 0 && wide.marks === 6 && /Remove one/.test(wide.head), `${tag} six saved, unknown id dropped ${JSON.stringify({ ...s1, ...wide })}`);
  // unreadable storage value
  await p.evaluate((k) => localStorage.setItem(k, '{not json'), KEY);
  await boot('#shortlist');
  s1 = await p.evaluate(() => ({ n: document.getElementById('saved-n').textContent.trim(), empty: /shortlist/i.test(document.querySelector('.saved-head')?.innerText || ''), cols: document.querySelectorAll('.cmp-col').length }));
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
  const g = await p.evaluate(() => { const d = document.getElementById('pricing'); const r = d.getBoundingClientRect(); return { open: d.open, hash: location.hash, r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], vw: innerWidth, vh: innerHeight, sx: d.querySelector('.brief-inner').scrollWidth - d.querySelector('.brief-inner').clientWidth, title: d.querySelector('h2').textContent, items: [...d.querySelectorAll('.brief-item')].map((li) => ({ name: li.querySelector('h3').textContent, benefit: li.querySelector('.brief-benefit dd').textContent, check: li.querySelector('.brief-check dd').textContent, who: [...li.querySelectorAll('.who-chip')].map((c) => c.innerText.trim()), linked: li.querySelectorAll('.who-chip[data-act="pricing-vendor"]').length, marks: [...li.querySelectorAll('.who-chip .mark img')].filter((i) => i.complete && i.naturalWidth > 0).length })) }; });
  ok(g.open && g.hash === '#pricing' && g.r[0] >= 0 && g.r[2] <= g.vw + 1 && g.r[3] <= g.vh + 1 && g.sx <= 1, `${tag} dialog open and on screen ${JSON.stringify({ ...g, items: undefined })}`);
  ok(g.items.length === data.pricing_guardrails.length && g.items.length === 4, `${tag} guardrail count ${g.items.length}`);
  data.pricing_guardrails.forEach((x, i) => { const it = g.items[i] || {};
    ok(it.name === x.commercial_model && it.benefit === x.primary_benefit && it.check === x.advisor_check, `${tag} guardrail ${i + 1} text`);
    ok(JSON.stringify(it.who) === JSON.stringify(x.representative_vendors) && it.linked === x.representative_vendors.length && it.marks === x.representative_vendors.length, `${tag} guardrail ${i + 1} vendors ${JSON.stringify(it)}`); });
  await p.click('.who-chip[data-act="pricing-vendor"] >> nth=1'); await p.waitForTimeout(900);
  ok(await p.evaluate(() => !document.getElementById('pricing').open && !!document.querySelector('.dossier.is-open') && location.hash.length > 2 && location.hash !== '#pricing'), `${tag} vendor chip opens its dossier`);
  await p.locator('.dossier [data-act="pricing"]').scrollIntoViewIfNeeded(); await p.click('.dossier [data-act="pricing"]'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.getElementById('pricing').open), `${tag} opens from the dossier`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => !document.getElementById('pricing').open && !!document.querySelector('.dossier.is-open') && location.hash !== '#pricing'), `${tag} Esc closes the briefing and keeps the dossier`);
  await p.close();
  const q = await open(w, h, '#pricing', touch);
  ok(await q.evaluate(() => document.getElementById('pricing').open && document.querySelectorAll('.brief-item').length === 4), `${tag} deep link`);
  await q.click('[data-act="pricing-close"]'); await q.waitForTimeout(400);
  ok(await q.evaluate(() => !document.getElementById('pricing').open && location.hash === ''), `${tag} close button`);
  await q.click('#about-open'); await q.waitForTimeout(400); await q.click('[data-act="about-pricing"]'); await q.waitForTimeout(500);
  ok(await q.evaluate(() => document.getElementById('pricing').open && !document.getElementById('about').open), `${tag} opens from the verification panel`);
  await q.close();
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
  ok(f.nw.length >= 2 && f.nw.every((m) => m.missing && m.mono === 'NL' && m.monoShown && !m.imgShown), `[fallback] new vendor monogram ${JSON.stringify(f.nw)}`);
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
