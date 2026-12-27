import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8000/index.html'; const b = await chromium.launch(); let bad = 0, n = 0;
const audit = (p) => p.evaluate(() => {
  const vis = (el) => { const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && r.width > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight; };
  const stage = document.querySelector('.stage').getBoundingClientRect();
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


await Promise.all([[1440, 900, false], [1280, 800, false], [1024, 768, false], [390, 844, true]].map(async ([w, h, t]) => {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: t, hasTouch: t })).newPage(); await p.goto(BASE + '#map'); await p.waitForSelector('#app[data-ready="true"]'); await p.waitForTimeout(1500);
  const place = () => p.evaluate(() => scrollTo(0, scrollY + document.querySelector('.stage').getBoundingClientRect().top - 60)); await place();
  const look = async (l) => { const r = await audit(p); n++;
    const wrong = await p.evaluate(() => { const vis = [...document.querySelectorAll('.place:not(.is-dim):not(.is-away)')].map((e) => ({ e, r: e.getBoundingClientRect() })); return vis.filter(({ e }) => !e.classList.contains('no-label')).flatMap(({ e, r }) => { const b = e.querySelector('.place-label').getBoundingClientRect(); const d = (q) => Math.hypot(Math.max(b.left - q.left, 0, q.left - b.right), Math.max(b.top - q.top, 0, q.top - b.bottom)); const on = r.left > 0 && r.left < innerWidth && b.width; const near = vis.find((x) => x.e !== e && d(x.r) < d(r)); return on && (near || b.left < 0 || b.right > innerWidth) ? [e.dataset.id + (near ? ' reads as ' + near.e.dataset.id : ' cut off')] : []; }); });
    if (wrong.length) { bad++; console.log(w, l, 'AMBIGUOUS', wrong.join(', ')); } if (r.overlaps.length || r.badMarks || r.sx > 0) { bad++; console.log(w, l, JSON.stringify(r.overlaps), r.badMarks, r.sx); } if (r.hiddenLabels.length) console.log(w, l, 'unlabelled:', r.hiddenLabels.join(', ')); };
  await look('overview');
  for (let i = 0; i < 6; i++) { await p.evaluate((i) => document.querySelectorAll('.island-title')[i].click(), i); await place(); await p.waitForTimeout(1500); await look('island ' + i); await p.keyboard.press('Escape'); await p.waitForTimeout(900); }
}));
console.log('SWEEP scenes', n, 'with problems', bad); await b.close();
