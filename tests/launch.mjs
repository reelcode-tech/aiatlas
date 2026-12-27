// Final-pass checks. PART selects: links, step, print, axe, analytics, seo
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'fs'; import { execFileSync } from 'child_process';
const BASE = process.env.BASE || 'http://localhost:8000/index.html'; const SRC = process.env.SRC || new URL('..', import.meta.url).pathname;
const PART = process.env.PART || ''; const run = (n) => !PART || PART.split(',').includes(n);
const here = new URL('.', import.meta.url).pathname; const KEY = 'executive-ai-vendor-atlas:shortlist:v1';
const data = JSON.parse(fs.readFileSync(SRC + '/vendors.json', 'utf8'));
const SIZES = [[1440, 900, false], [1024, 768, false], [390, 844, true]];
const b = await chromium.launch(); const fails = []; const errors = []; const ok = (c, m) => { if (!c) fails.push(m); };
async function open(w, h, touch, hash = '', { save, perms = true, init, html } = {}) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch });
  if (perms) await c.grantPermissions(['clipboard-read', 'clipboard-write']);
  if (save) await c.addInitScript(([k, v]) => { if (!sessionStorage.seeded) { localStorage.setItem(k, JSON.stringify(v)); sessionStorage.seeded = 1; } }, [KEY, save]);
  if (init) await c.addInitScript(init);
  const p = await c.newPage();
  p.on('console', (m) => m.type() === 'error' && errors.push(`[${w}${hash}] ${m.text()}`)); p.on('pageerror', (e) => errors.push(`[${w}${hash}] ${e.message}`));
  if (html) await html(p);
  await p.goto(BASE + hash); await p.waitForSelector('#app[data-ready="true"]'); await p.waitForTimeout(900); return p;
}
const name = (p) => p.evaluate(() => document.querySelector('.dossier.is-open h2')?.textContent || '');
const CTA = 'https://liatbenzur.com/contact-lbz-advisory/'; const CTA_TEXT = 'Evaluating 2–3 of these for your team? Book a 30-minute vendor-selection sanity check →';

if (run('links')) for (const [w, h, touch] of SIZES) {
  const t = `[links ${w}]`; const p = await open(w, h, touch, '#cx-sierra', { save: ['cx-sierra', 'leg-harvey', 'mkt-writer'] });
  await p.click('.copy'); await p.waitForTimeout(150);
  const c = await p.evaluate(async () => ({ clip: await navigator.clipboard.readText(), done: document.querySelector('.copy').classList.contains('is-done'), said: document.querySelector('.copy-status').textContent, seen: getComputedStyle(document.querySelector('.copy-word')).display !== 'none' ? document.querySelector('.copy-word').textContent : getComputedStyle(document.querySelector('.copy'), '::after').display === 'block' ? document.querySelector('.copy').dataset.note : '', nav: [...document.querySelectorAll('.dossier-nav button')].map((x) => x.getBoundingClientRect()).map((r) => [Math.round(r.left), Math.round(r.right), Math.round(r.width), Math.round(r.height)]) }));
  ok(c.clip === BASE + '#cx-sierra' && c.done && c.said === 'Link copied' && c.seen === 'Link copied', `${t} copy ${JSON.stringify(c)}`);
  ok(c.nav.every((r, i) => r[0] >= 0 && r[1] <= w && r[2] >= 34 && r[3] >= 34 && (!i || r[0] >= c.nav[i - 1][1])), `${t} dossier toolbar layout ${JSON.stringify(c.nav)}`);
  await p.waitForTimeout(2200); ok(await p.evaluate(() => !document.querySelector('.copy').classList.contains('is-done') && document.querySelector('.copy-word').textContent === 'Copy link'), `${t} confirmation clears`);
  const q = await p.context().newPage(); await q.goto(c.clip); await q.waitForSelector('.dossier.is-open'); ok(await name(q) === 'Sierra', `${t} copied link opens the vendor`); await q.close();
  await p.click('.dossier [data-act="close"]'); await p.waitForTimeout(500);
  const f = await p.evaluate(() => { const el = document.querySelector('.colophon'); const r = el.getBoundingClientRect(); const m = document.querySelector('.stage').getBoundingClientRect(); return { r: [r.top, r.bottom, r.height], gap: r.top - m.bottom, vh: innerHeight, a: [...el.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href'), a.target, a.rel, Math.round(a.getBoundingClientRect().height)]), text: el.innerText, sx: document.documentElement.scrollWidth - innerWidth }; });
  ok(/Curated by Liat Ben-Zur · LBZ Advisory/.test(f.text) && f.a[0][1] === 'https://liatbenzur.com' && f.a[0][2] === '_blank' && /noopener/.test(f.a[0][3]), `${t} byline ${JSON.stringify(f)}`);
  ok(f.a[1][0] === 'Suggest a vendor or flag stale proof →' && f.a[1][1] === 'mailto:liat@lbzadvisory.com?subject=Executive%20AI%20Vendor%20Atlas', `${t} suggest link ${JSON.stringify(f.a[1])}`);
  ok(f.r[1] <= f.vh + 0.5 && f.gap >= -0.5 && f.gap < 1 && f.sx <= 0 && f.a.every((a) => a[4] >= 24), `${t} footer seated ${JSON.stringify(f)}`);
  await p.click('#saved-open'); await p.waitForTimeout(600);
  const a = await p.evaluate(() => { const x = document.querySelector('.compare .advice'); const c = document.querySelector('.compare'); c.scrollTop = c.scrollHeight; const r = x.getBoundingClientRect(), cr = c.getBoundingClientRect(); return { t: x.textContent, h: x.querySelector('a').href, tg: x.querySelector('a').target, inView: r.bottom <= cr.bottom && r.top >= cr.top }; });
  ok(a.t === CTA_TEXT && a.h === CTA && a.tg === '_blank' && a.inView, `${t} shortlist advisory ${JSON.stringify(a)}`);
  await p.click('[data-act="clear"]'); await p.waitForTimeout(500); ok(await p.evaluate(() => !document.querySelector('.compare .advice') && !document.querySelector('[data-act="export"]') && !document.getElementById('print-sheet').innerHTML), `${t} empty shortlist offers no export`);
  await p.click('#pricing-open'); await p.waitForTimeout(500);
  const g = await p.evaluate(() => { const x = document.querySelector('#pricing .advice'); return { t: x.textContent, h: x.querySelector('a').href }; }); ok(g.t === CTA_TEXT && g.h === CTA, `${t} pricing advisory`);
  await p.context().close();
  // clipboard API refused: the fallback still copies; both refused: say so
  const r = await open(w, h, touch, '#cx-sierra', { perms: false, init: () => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }) });
  await r.click('.copy'); await r.waitForTimeout(150); ok(await r.evaluate(() => document.querySelector('.copy').classList.contains('is-done')), `${t} copy fallback`);
  await r.evaluate(() => { document.execCommand = () => false; }); await r.click('.copy'); await r.waitForTimeout(150);
  ok(await r.evaluate(() => document.querySelector('.copy').classList.contains('is-stuck') && /address bar/.test(document.querySelector('.copy-status').textContent)), `${t} copy failure is reported`);
  await r.context().close(); console.log(t, 'done');
}

if (run('step')) for (const [w, h, touch] of SIZES) {
  const t = `[step ${w}]`; const p = await open(w, h, touch, '#leg-harvey');
  const fnOf = (id) => data.vendors.find((v) => v.id === id); const id = () => p.evaluate(() => location.hash.slice(1));
  const seen = ['leg-harvey']; const N = data.vendors.filter((v) => v.primary_function === fnOf('leg-harvey').primary_function).length;
  for (let i = 0; i < N; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(70); seen.push(await id()); ok((await name(p)) === fnOf(seen.at(-1)).name, `${t} title follows`); }
  ok(new Set(seen).size === N && seen.at(-1) === 'leg-harvey', `${t} right visits all ${N} and wraps ${seen}`);
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(80); ok(await id() === seen.at(-2), `${t} left goes back`);
  ok(await p.evaluate(() => document.activeElement.classList.contains('dossier-scroll')), `${t} focus stays in the dossier`);
  await p.focus('.dossier [data-act="next"]'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(80); ok(await p.evaluate(() => document.activeElement.dataset.act === 'next'), `${t} focus stays on the arrow button`);
  const here1 = await id(); await p.keyboard.press('Control+ArrowRight'); await p.keyboard.press('Shift+ArrowRight'); ok(await id() === here1, `${t} modifiers ignored`);
  await p.evaluate(() => document.querySelector('.dossier [data-act="pricing"]').click()); await p.waitForTimeout(300); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(80);
  ok(await p.evaluate(() => document.getElementById('pricing').open) && await name(p) === fnOf(here1).name, `${t} ignored under the briefing`); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.keyboard.press('Escape'); await p.waitForTimeout(500); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); ok(!(await id()), `${t} arrows do nothing with no dossier open`);
  // from the comparison: background leaves the tab order and focus returns to the card
  await p.goto('about:blank'); await p.goto(BASE + '#finder'); await p.waitForSelector('.fn-card'); await p.waitForTimeout(500); await p.click('.fn-card >> nth=0'); await p.waitForTimeout(600);
  const vid = await p.getAttribute('.cmp-name >> nth=0', 'data-id'); await p.click('.cmp-name >> nth=0'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.getElementById('compare').inert && !document.getElementById('dossier').inert), `${t} background inert`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400); ok(await p.evaluate((v) => !document.getElementById('compare').inert && document.activeElement.dataset.id === v, vid), `${t} focus returns to the card`);
  await p.context().close(); console.log(t, 'done');
}

if (run('print')) {
  const LINE = 'Executive AI Vendor Shortlist · Curated by Liat Ben-Zur (atlas.liatbenzur.com)';
  const norm = (s) => s.replace(/[\s\u200b\-]+/g, '');
  const cases = [[1440, 900, false, ['cx-sierra', 'leg-harvey', 'mkt-writer'], 'Letter'], [1024, 768, false, ['ops-m365-copilot', 'cx-agentforce', 'leg-vanta', 'fin-ramp', 'sal-gong'], 'A4'], [390, 844, true, ['leg-cocounsel', 'ops-servicenow'], 'Letter']];
  for (const [w, h, touch, ids, format] of cases) {
    const t = `[print ${w}]`; const p = await open(w, h, touch, '#shortlist', { save: ids, init: () => { window.printed = 0; window.print = () => { window.printed++; dispatchEvent(new Event('beforeprint')); window.titleAtPrint = document.title; dispatchEvent(new Event('afterprint')); }; } });
    ok((await p.innerText('[data-act="export"]')) === 'Export Brief (PDF / Print)', `${t} button text`);
    await p.click('[data-act="export"]'); const s = await p.evaluate(() => ({ n: window.printed, at: window.titleAtPrint, now: document.title, scr: getComputedStyle(document.getElementById('print-sheet')).display, imgs: [...document.querySelectorAll('#print-sheet img')].every((i) => i.complete && i.naturalWidth) }));
    ok(s.n === 1 && s.at === 'Executive AI Vendor Shortlist' && s.now !== s.at && s.scr === 'none' && s.imgs, `${t} export ${JSON.stringify(s)}`);
    const pdf = `${here}shots/print-${w}.pdf`; await p.pdf({ path: pdf, format, printBackground: true });
    const pages = execFileSync('pdftotext', ['-layout', pdf, '-']).toString().split('\f').filter((x) => x.trim()); const all = norm(execFileSync('pdftotext', [pdf, '-']).toString()); const flow = all.replaceAll(norm(LINE), '');
    pages.forEach((pg, i) => ok(norm(pg).split(norm(LINE)).length === 3, `${t} header and footer on page ${i + 1}`));
    for (const v of data.vendors) { const on = ids.includes(v.id); const has = flow.includes(norm(v.advisor_watchout)); ok(on === has, `${t} ${v.id} watch-out ${has ? 'printed' : 'missing'}`); if (!on) continue;
      ok(flow.includes(norm(v.no_dev_team_lift)) && flow.includes(norm(v.public_rating.split(/\s*[;(]/)[0].replace(/^.*?(\d\.\d).*$/, '$1'))), `${t} ${v.id} lift and rating`);
      for (const x of v.proof_points) ok(flow.includes(norm(x.customer_name)) && flow.includes(norm(x.source_url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))), `${t} ${v.id} proof ${x.customer_name}`);
      for (const g of data.pricing_guardrails) if (g.representative_vendors.includes(v.name)) ok(flow.includes(norm(g.advisor_check)), `${t} ${v.id} guardrail`); }
    ok(!/Atlasmap|Problemfinder|Clear|Bookmark|Evaluating/.test(flow), `${t} no app chrome in print`);
    console.log(t, `${ids.length} finalists, ${pages.length} pages ${format}`); await p.context().close();
  }
}

if (run('axe')) {
  const axe = fs.readFileSync(here + 'node_modules/axe-core/axe.min.js', 'utf8');
  await Promise.all(SIZES.map(async ([w, h, touch]) => {
    const p = await open(w, h, touch, '', { save: ['cx-sierra', 'leg-harvey', 'mkt-writer'] }); const res = {};
    const scan = async (label) => { await p.waitForTimeout(900); await p.evaluate(axe); const r = await p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })); res[label] = r.passes.length; for (const v of r.violations) fails.push(`[axe ${w} ${label}] ${v.impact} ${v.id} x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' | ' + (n.any[0]?.message || n.all[0]?.message || '')).join(' ;; ').slice(0, 420)}`); };
    await scan('overview'); await p.click('.island-title >> nth=2'); await scan('island'); await p.click('.index-row >> nth=0'); await scan('dossier'); await p.click('.dossier [data-act="close"]'); await p.waitForTimeout(400);
    await p.click('#saved-open'); await scan('shortlist'); await p.click('[data-act="mode"][data-mode="matches"]'); await scan('finder-empty'); await p.click('.fn-card >> nth=3'); await scan('compare'); await p.click('.blank >> nth=1'); await scan('menu'); await p.keyboard.press('Escape');
    await p.click('#pricing-open'); await scan('pricing'); await p.keyboard.press('Escape'); await p.click('#about-open'); await scan('about');
    console.log(`[axe ${w}]`, JSON.stringify(res)); await p.context().close();
  }));
  // keyboard: every stop has a visible outline and an accessible name
  const p = await open(1440, 900, false, '#leg-harvey'); const stops = [];
  for (let i = 0; i < 90; i++) { await p.keyboard.press('Tab'); if (await p.evaluate(() => document.activeElement.classList.contains('place'))) await p.waitForTimeout(450); const s = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e); const r = (e.querySelector('.place-dot') || e).getBoundingClientRect(); const dot = e.classList.contains('place') ? getComputedStyle(e.querySelector('.place-dot')).boxShadow : ''; return { k: e.className?.toString().slice(0, 22) || e.id, name: (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 40), outline: (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1) || dot.includes('rgb(164, 71, 42)'), on: r.right > 0 && r.left < innerWidth && r.width > 0 }; }); if (s) stops.push(s); }
  ok(stops.length > 20 && stops.every((s) => s.name), `[keyboard] unnamed ${JSON.stringify(stops.filter((s) => !s.name).slice(0, 4))}`); ok(stops.every((s) => s.outline), `[keyboard] no outline ${JSON.stringify(stops.filter((s) => !s.outline).slice(0, 4))}`); ok(stops.every((s) => s.on), `[keyboard] off-screen stops ${JSON.stringify(stops.filter((s) => !s.on).slice(0, 4))}`);
  console.log('[keyboard] tab stops checked', stops.length); await p.context().close();
}

if (run('analytics')) {
  const arr = fs.readFileSync(here + 'node_modules/posthog-js/dist/array.js', 'utf8');
  // off by default: nothing is requested, nothing is defined
  const reqs = []; const off = await open(1440, 900, false, '#cx-sierra', { html: async (p) => p.on('request', (r) => reqs.push(r.url())) });
  ok(await off.evaluate(() => !window.posthog) && !reqs.some((u) => /posthog/.test(u)), '[analytics] off by default'); await off.context().close();
  // uncommented exactly as the README says, against the real PostHog library
  const sent = []; let asset = '';
  const p = await open(1440, 900, false, '#cx-sierra', { save: ['cx-sierra', 'leg-harvey'], init: () => { window.print = () => {}; Object.defineProperty(navigator, 'webdriver', { get: () => false }); }, html: async (p) => {
    await p.route('**/index.html*', async (r) => { const t = fs.readFileSync(SRC + '/index.html', 'utf8'); const lines = t.split('\n'); const keep = lines.filter((l) => l !== '<!-- POSTHOG START' && l !== 'POSTHOG END -->'); ok(lines.length - keep.length === 2, '[analytics] exactly two marker lines'); await r.fulfill({ contentType: 'text/html', body: keep.join('\n').replace('phc_YOUR_PROJECT_KEY\', {', 'phc_test\', { opt_out_useragent_filter: true, request_batching: false, disable_compression: true,') }); });
    await p.route(/posthog\.com/, (r) => { const u = r.request().url(); if (/array\.js/.test(u) && !/config/.test(u)) { asset = u; return r.fulfill({ contentType: 'text/javascript', body: arr, headers: { 'access-control-allow-origin': '*' } }); } const d = r.request().postData(); if (d) sent.push(d); return r.fulfill({ contentType: /\.js/.test(u) ? 'text/javascript' : 'application/json', body: /\.js/.test(u) ? '' : '{}', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }); });
    await p.route(/liatbenzur\.com/, (r) => r.fulfill({ body: 'ok', contentType: 'text/html' })); } });
  await p.waitForTimeout(500); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.click('#saved-open'); await p.waitForTimeout(500); await p.click('[data-act="export"]'); await p.click('.compare .advice a'); await p.waitForTimeout(300);
  await p.click('[data-act="mode"][data-mode="matches"]'); await p.waitForTimeout(400); await p.click('.fn-card >> nth=0'); await p.waitForTimeout(1500);
  const text = sent.map((s) => { try { return decodeURIComponent(s); } catch { return s; } }).join('\n');
  for (const e of ['$pageview', 'dossier_opened', 'finder_used', 'shortlist_exported', 'advisory_cta_clicked']) ok(text.includes(`"event":"${e}"`), `[analytics] ${e} not sent`);
  ok(asset === 'https://us-assets.i.posthog.com/static/array.js', `[analytics] asset ${asset}`);
  console.log('[analytics] events reaching PostHog:', [...new Set([...text.matchAll(/"event":"([^"]+)"/g)].map((m) => m[1]))].join(', ')); await p.context().close();
}

if (run('seo')) {
  const p = await open(1440, 900, false); const m = await p.evaluate(() => { const g = (s, a = 'content') => document.querySelector(s)?.getAttribute(a); return { title: document.title, desc: g('meta[name=description]'), canon: g('link[rel=canonical]', 'href'), og: ['type', 'url', 'title', 'description', 'image', 'image:width', 'image:height', 'image:alt', 'site_name'].map((k) => g(`meta[property="og:${k}"]`)), tw: ['card', 'title', 'description', 'image'].map((k) => g(`meta[name="twitter:${k}"]`)), ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent), icon: g('link[rel=icon]', 'href') }; });
  ok(m.og.every(Boolean) && m.tw.every(Boolean) && m.canon === 'https://aiatlas.liatbenzur.com/' && m.og[1] === m.canon && m.og[4].startsWith(m.canon), '[seo] tags ' + JSON.stringify(m)); ok(m.desc.length >= 110 && m.desc.length <= 200, `[seo] description length ${m.desc.length}`);
  ok(m.ld['@type'] === 'Dataset' && m.ld.version === data.metadata.version && m.ld.dateModified === data.metadata.last_updated && m.ld.description.length >= 50 && m.ld.distribution.contentUrl === 'https://aiatlas.liatbenzur.com/vendors.json', '[seo] JSON-LD in step with the dataset');
  const png = fs.readFileSync(SRC + '/assets/og-image.png'); ok(png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630, '[seo] og image size');
  const fv = await b.newPage(); await fv.setContent(`<body style="margin:0;background:#fff;display:flex;gap:20px;padding:20px;align-items:center">${[16, 32, 64, 180].map((s) => `<img width=${s} height=${s} src="${m.icon}">`).join('')}`); ok(await fv.evaluate(async () => { await Promise.all([...document.images].map((i) => i.decode())); return [...document.images].every((i) => i.naturalWidth); }), '[seo] favicon decodes'); await fv.screenshot({ path: here + 'shots/favicon.png', clip: { x: 0, y: 0, width: 420, height: 220 } }); await p.context().close();
  const w = data.vendors.find((v) => v.id === 'mkt-writer'); ok(w.proof_points[0].source_url === 'https://writer.com/blog/vizient-customer-story/' && !fs.readFileSync(SRC + '/vendors.json', 'utf8').includes('new.writer.com'), '[seo] WRITER source');
  const c = await b.newContext({ javaScriptEnabled: false }); const q = await c.newPage(); await q.goto(BASE); ok(/The full dataset/.test(await q.innerText('body')) , '[seo] no-script text'); await c.close(); console.log('[seo] done, title:', m.title);
}
console.log(`FAILS ${fails.length}`); fails.forEach((f) => console.log('  -', f.slice(0, 700))); console.log('CONSOLE ERRORS', errors.length, errors.slice(0, 5)); await b.close();
