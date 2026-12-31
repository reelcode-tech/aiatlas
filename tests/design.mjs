// The LBZ design system, checked on every screen. PART selects: d1280, d390, d1024
// Contrast, spacing ladder, radii, headings, page width, target size and gaps,
// equal cards. The map's own drawing (pins, coasts, lettering) is cartography:
// its text is still checked for contrast, not for spacing.
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8000/index.html'; const PART = process.env.PART || 'd1280,d390,d1024';
const b = await chromium.launch(); const fails = []; const errors = []; let checked = 0;
const audit = ([narrow]) => {
  const out = []; const LADDER = [0, 4, 8, 12, 16, 24, 32, 48, 64, 80]; const RADII = ['0px', '4px', '8px', '12px', '999px'];
  const dialog = document.querySelector('dialog[open]'); const drawer = document.querySelector('.dossier.is-open'); const root = dialog || drawer || document.getElementById('app');
  const name = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : ''}`;
  const shown = (e) => { const r = e.getBoundingClientRect(); if (!r.width || !r.height) return false; for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.1) return false; } return !e.closest('.sr'); };
  const cs0 = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (s) => { cs0.clearRect(0, 0, 1, 1); cs0.fillStyle = s; cs0.fillRect(0, 0, 1, 1); const d = cs0.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (f, g) => [0, 1, 2].map((i) => f[i] * f[3] + g[i] * (1 - f[3]));
  const lum = (c) => { const v = c.slice(0, 3).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const ratio = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const ground = (e) => { const s = []; for (let x = e; x; x = x.parentElement) { const g = rgba(getComputedStyle(x).backgroundColor); s.push(g); if (g[3] === 1) break; } return s.reverse().reduce((u, g) => over(g, u), [255, 255, 255]); };
  const LAND = ['#fcf6e6', '#f1e6cb', '#e6d3a5', '#ffffff'].map(rgba);
  const all = [...root.querySelectorAll('*')].filter(shown); let n = 0;
  for (const e of all) {
    const c = getComputedStyle(e); const carto = e.closest('.map'); const svg = e.namespaceURI.includes('svg');
    if ([...e.childNodes].some((t) => t.nodeType === 3 && t.textContent.trim()) || (e.tagName === 'SELECT' || e.tagName === 'INPUT')) {
      if (!svg) { n++; const px = parseFloat(c.fontSize); const need = px >= 24 || (px >= 18.66 && Number(c.fontWeight) >= 700) ? 3 : 4.5; const grounds = carto ? LAND : [ground(e)]; let faded = false; for (let x = e; x; x = x.parentElement) if (Number(getComputedStyle(x).opacity) < 0.99) faded = true;
        if (!faded) for (const g of grounds) { const got = ratio(over(rgba(c.color), g), g); if (got < need) out.push(`CONTRAST ${got.toFixed(2)} ${name(e)} "${e.textContent.trim().slice(0, 24)}"`); }
        if (px < 12) out.push(`TYPE ${px}px ${name(e)}`); }
    }
    if (carto || svg || e.matches('.mark, .mark *')) continue;
    for (const k of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'rowGap', 'columnGap']) {
      const v = parseFloat(c[k]); if (Number.isNaN(v) || LADDER.includes(Math.abs(v))) continue;
      if (/margin(Left|Right)/.test(k) && (e.matches('.wrap, dialog') || ['flex', 'grid'].includes(getComputedStyle(e.parentElement).display))) continue; // auto margins
      if (k === 'marginTop' && ['flex'].includes(getComputedStyle(e.parentElement).display)) continue; // auto: buttons at the foot of equal cards
      out.push(`SPACING ${k} ${c[k]} ${name(e)}`);
    }
    for (const r of c.borderRadius.split(/[ /]+/)) if (!RADII.includes(r)) out.push(`RADIUS ${c.borderRadius} ${name(e)}`);
  }
  // headings: one h1 on the page, and no level skipped within the screen
  const h1 = document.querySelectorAll('h1').length - document.querySelectorAll('#print-sheet h1').length; if (h1 !== 1) out.push(`HEADINGS ${h1} h1`);
  let last = root.id === 'app' ? 0 : 1; for (const h of all.filter((e) => /^H[1-6]$/.test(e.tagName))) { const l = Number(h.tagName[1]); if (l > last + 1) out.push(`HEADINGS h${last} then h${l} "${h.textContent.slice(0, 30)}"`); last = l; }
  // width: 1140 at most, text blocks 720 at most
  for (const w of all.filter((e) => e.matches('.wrap'))) { const c = getComputedStyle(w); const inner = w.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); if (inner > 1140.5) out.push(`WIDTH ${inner}`); const want = innerWidth < 600 ? 16 : innerWidth <= 1024 ? 24 : 32; if (parseFloat(c.paddingLeft) !== want) out.push(`GUTTER ${c.paddingLeft}`); }
  for (const p of all.filter((e) => e.tagName === 'P' && !e.closest('.map') && e.childElementCount < 3 && e.textContent.length > 90)) { const r = document.createRange(); r.selectNodeContents(p); if (r.getBoundingClientRect().width > 721) out.push(`PROSE ${Math.round(r.getBoundingClientRect().width)}px ${name(p)}`); }
  if (document.documentElement.scrollWidth > innerWidth) out.push('PAGE scrolls sideways');
  // targets: 44 by 44 and 8 apart. Links inside a sentence are exempt, as in WCAG.
  const inline = (a) => a.tagName === 'A' && getComputedStyle(a).display === 'inline'; const hit = (e) => (e.matches('.tick input') ? e.closest('.tick') : e);
  const t = [...new Set(all.filter((e) => e.matches('a, button, select, input, summary') && !inline(e) && !e.closest('.map')).map(hit))].map((e) => ({ e, r: e.getBoundingClientRect() }));
  if (narrow) for (const { e, r } of t) if (r.width < 43.5 || r.height < 43.5) out.push(`TARGET ${Math.round(r.width)}x${Math.round(r.height)} ${name(e)}`);
  if (narrow) for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) { const [x, y] = [t[i].r, t[j].r]; if (t[i].e.contains(t[j].e) || !t[i].e.closest('.chooser-foot') !== !t[j].e.closest('.chooser-foot')) continue; /* a sticky bar passes over the list */ const dx = Math.max(x.left, y.left) - Math.min(x.right, y.right); const dy = Math.max(x.top, y.top) - Math.min(x.bottom, y.bottom); if (dx < 7.5 && dy < 7.5) out.push(`GAP ${Math.round(dx)},${Math.round(dy)} ${name(t[i].e)} / ${name(t[j].e)}`); }
  // cards side by side: same top, same height, buttons on one line; comparison rows line up
  const same = (sel, what, get) => { const rows = new Map(); for (const e of all.filter((x) => x.matches(sel))) { const r = e.getBoundingClientRect(); const k = Math.round(r.top); (rows.get(k) || rows.set(k, []).get(k)).push(get(e, r)); } for (const v of rows.values()) if (Math.max(...v) - Math.min(...v) > 1) out.push(`ALIGN ${what} ${v.map(Math.round)}`); };
  same('.pick, .next .card, .cmp-col', 'card heights', (e, r) => r.height); const foot = (e) => e.querySelector('.btn, .pick-n').getBoundingClientRect().bottom; same('.pick, .next .card', 'card buttons', foot); same('.cmp-col', 'comparison buttons', (e) => e.querySelector('.cmp-foot .btn').getBoundingClientRect().bottom);
  for (let i = 0; i < 6; i++) { const ys = [...root.querySelectorAll('.cmp-col')].map((x) => x.querySelectorAll('.cmp-cell')[i].getBoundingClientRect().top); if (ys.length > 1 && Math.max(...ys) - Math.min(...ys) > 1) out.push(`ALIGN comparison row ${i}`); }
  return { out: [...new Set(out)], n };
};
const SCREENS = {
  map: ['#map'], department: ['#map', (p) => p.selectOption('#f-fn', 'Customer Support')], finder: ['#finder'], problems: ['#finder', (p) => p.selectOption('#f-fn', 'Finance & Accounting')],
  'one match': ['#find=fp-a-planning'], 'four matches': ['#find=autonomous-support-agents', (p) => p.selectOption('#f-own', 'Salesforce')], 'no match': ['#find=fp-a-planning', (p) => p.selectOption('#f-size', 'SMB')],
  'empty shortlist': ['#shortlist'], 'shared shortlist': ['#shortlist=cx-sierra,cx-fin,leg-harvey'], 'own shortlist': ['#shortlist=cx-sierra,cx-fin', (p) => p.click('[data-act="adopt"]')],
  profile: ['#cx-fin'], 'profile, price flag': ['#cx-cresta'], home: [''], chooser: ['#compare'], board: ['#board=contract-lifecycle-clm'], quote: ['', async (p) => { await p.click('#start-quote'); await p.selectOption('#quote-vendor', 'cx-ada'); }], contracts: ['#pricing'], 'contracts, one purchase': ['#pricing=autonomous-support-agents'], selection: ['#map', (p) => p.click('#about-open')],
};
for (const [w, h, touch] of [[1280, 800, false], [390, 844, true], [1024, 768, false]]) {
  if (!PART.split(',').includes('d' + w)) continue;
  for (const [name, [hash, act]] of Object.entries(SCREENS)) {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch })).newPage(); p.on('pageerror', (e) => errors.push(`${w} ${name} ${e.message}`)); p.on('console', (m) => m.type() === 'error' && errors.push(`${w} ${name} ${m.text()}`));
    await p.goto(BASE + hash); await p.waitForSelector('#app[data-ready="true"]'); if (act) await act(p); await p.waitForTimeout(900);
    const r = await p.evaluate(audit, [w < 600]); checked += r.n; r.out.forEach((x) => fails.push(`[${w} ${name}] ${x}`));
    if (name === 'map') for (const s of ['.tab', '.btn-main', '.field select', '.link']) { await p.focus(s); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab'); const o = await p.evaluate(() => { const c = getComputedStyle(document.activeElement); return [c.outlineStyle, c.outlineWidth, c.outlineColor].join(' '); }); if (o !== 'solid 2px rgb(184, 77, 65)') fails.push(`[${w}] FOCUS ${s} ${o}`); }
    await p.context().close();
  }
}
console.log('text elements measured', checked, 'on', Object.keys(SCREENS).length, 'screens'); console.log(`FAILS ${fails.length}`); fails.slice(0, 60).forEach((f) => console.log('  -', f)); console.log('CONSOLE ERRORS', errors.length, errors.slice(0, 5)); await b.close();
