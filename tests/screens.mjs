// usage: node shoot.mjs [desk|tab|mob|all]
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
const S = new URL('./shots/', import.meta.url).pathname;
const BASE = process.env.BASE || 'http://localhost:8000/index.html';
const which = process.argv[2] || 'all';
const browser = await chromium.launch();
const errors = [];
async function page(w, h, touch = false) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  const p = await ctx.newPage();
  p.on('console', (m) => m.type() === 'error' && errors.push(`[${w}] console: ${m.text()}`));
  p.on('pageerror', (e) => errors.push(`[${w}] pageerror: ${e.message}`));
  p.on('requestfailed', (r) => errors.push(`[${w}] requestfailed: ${r.url()}`));
  await p.goto(BASE);
  await p.waitForSelector('#app[data-ready="true"]');
  await p.waitForTimeout(1800);
  return p;
}
const shot = (p, name) => p.screenshot({ path: S + name + '.png' });
// Collision audit: label x label, label x another vendor's pin, pin x pin.
const audit = (p) => p.evaluate(() => {
  const vis = (el) => { const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && r.width > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight; };
  const chain = (el) => { let o = 1; for (let e = el; e && e !== document.body; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; };
  const items = [];
  for (const el of document.querySelectorAll('.place-label, .island-name, .island-count, .province')) {
    if (!vis(el) || chain(el) < 0.3) continue;
    const r = el.getBoundingClientRect();
    items.push({ t: el.textContent.slice(0, 26), x: r.left, y: r.top, w: r.width, h: r.height, k: el.className.split(' ')[0], own: el.closest('.place')?.dataset.id });
  }
  const pins = [];
  for (const el of document.querySelectorAll('.place')) {
    const d = el.querySelector('.place-dot'); if (!vis(d) || chain(d) < 0.3 || el.classList.contains('is-dim')) continue;
    const w = d.offsetWidth, r = el.getBoundingClientRect();
    pins.push({ id: el.dataset.id, x: r.left - w / 2, y: r.top - w / 2, w, h: w });
  }
  const ov = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 1.5 && h > 1.5 ? `${w.toFixed(0)}x${h.toFixed(0)}` : ''; };
  const out = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j]; const o = ov(a, b);
    if (o && !(a.k.startsWith('island') && b.k.startsWith('island'))) out.push(`TEXT ${a.t} × ${b.t} (${o})`);
  }
  for (const a of items) for (const b of pins) { if (a.own === b.id) continue; const o = ov(a, b); if (o) out.push(`PIN ${a.t} × pin ${b.id} (${o})`); }
  for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) { const o = ov(pins[i], pins[j]); if (o) out.push(`PINS ${pins[i].id} × ${pins[j].id} (${o})`); }
  const hiddenLabels = [...document.querySelectorAll('.place.no-label:not(.is-dim):not(.is-away)')].filter((e) => { const r = e.getBoundingClientRect(); return r.left > 0 && r.left < innerWidth && r.top > 0 && r.top < innerHeight; }).map((e) => e.querySelector('.place-name').textContent);
  const marks = [...document.querySelectorAll('.place-dot img')]; const bad = marks.filter((i) => !i.complete || !i.naturalWidth).length;
  return { labels: items.length, pins: pins.length, marks: marks.length, badMarks: bad, overlaps: out, hiddenLabels, sx: document.documentElement.scrollWidth - innerWidth };
});

async function run(tag, w, h, touch) {
  const p = await page(w, h, touch);
  const log = async (name) => console.log(tag, name, JSON.stringify(await audit(p)));
  await shot(p, `${tag}1-overview`); await log('overview');
  if (!touch && await p.evaluate(() => document.getElementById('map').dataset.pins === 'mark')) { await p.hover('.place[data-id="fin-ramp"] .place-dot'); await p.waitForTimeout(500); await shot(p, `${tag}2-hover`); await p.mouse.move(5, 5); }
  await p.click('.island-title >> nth=1'); await p.waitForTimeout(1600);
  await shot(p, `${tag}3-island`); await log('island');
  // save two from the index, then open a dossier and save from there
  await p.click('.index .save >> nth=0'); await p.click('.index .save >> nth=2'); await p.waitForTimeout(500);
  await p.click('.index-row[data-id="mkt-profound"]'); await p.waitForTimeout(1600);
  await shot(p, `${tag}4-dossier`); await log('dossier');
  await p.click('.dossier [data-act="next"]'); await p.waitForTimeout(700);
  await p.click('.dossier .save'); await p.waitForTimeout(500);
  await shot(p, `${tag}4b-dossier-saved`);
  await p.evaluate(() => document.querySelector('.dossier-scroll').scrollTo(0, 99999)); await p.waitForTimeout(300);
  await shot(p, `${tag}4c-dossier-bottom`);
  await p.click('.dossier [data-act="close"]'); await p.waitForTimeout(1200);
  await shot(p, `${tag}5-island-flags`); await log('island-flags');
  await p.click('#saved-open'); await p.waitForTimeout(1300);
  await shot(p, `${tag}6-shortlist`);
  console.log(tag, 'shortlist', JSON.stringify(await p.evaluate(() => ({ cols: document.querySelectorAll('.cmp-col').length, hash: location.hash, n: document.getElementById('saved-n').textContent, sx: document.documentElement.scrollWidth - innerWidth, stored: localStorage.getItem('executive-ai-vendor-atlas:shortlist:v1') }))));
  await p.click('#pricing-open'); await p.waitForTimeout(900);
  await shot(p, `${tag}7-pricing`);
  await p.evaluate(() => document.getElementById('pricing').scrollTo(0, 99999)); await p.waitForTimeout(300);
  await shot(p, `${tag}7b-pricing-bottom`);
  await p.click('[data-act="pricing-close"]'); await p.waitForTimeout(400);
  await p.click('.mode-tab[data-mode="matches"]'); await p.waitForTimeout(900);
  await shot(p, `${tag}8-finder-empty`);
  await p.click('.blank[data-slot="fn"]'); await p.click('.menu-option >> text=Customer Support'); await p.waitForTimeout(500);
  await p.click('.blank[data-slot="sub"]'); await p.click('.menu-option >> text=Autonomous Support'); await p.waitForTimeout(900);
  await shot(p, `${tag}9-compare`);
  await p.click('#finder-cta'); await p.waitForTimeout(1700);
  await shot(p, `${tag}10-narrowed`); await log('narrowed');
  await p.click('#about-open'); await p.waitForTimeout(700);
  await shot(p, `${tag}11-about`);
  await p.close();
}
if (which === 'all' || which === 'desk') await run('d', 1440, 900, false);
if (which === 'all' || which === 'tab') await run('t', 1024, 768, false);
if (which === 'all' || which === 'mob') await run('m', 390, 844, true);
console.log('ERRORS', errors.length, errors.slice(0, 12));
await browser.close();
