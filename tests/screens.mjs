// Saves a picture of every screen at 1280 and 390 to tests/shots/, with a server on port 8000.
//   node screens.mjs               every screen
//   node screens.mjs home,profile  only those
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'fs';
const BASE = process.env.BASE || 'http://localhost:8000/index.html'; const DIR = new URL('./shots/', import.meta.url).pathname; fs.mkdirSync(DIR, { recursive: true });
const only = (process.argv[2] || '').split(',').filter(Boolean); const errors = [];
const SCREENS = {
  home: [''], map: ['#map'], department: ['#map', (p) => p.selectOption('#f-fn', 'Customer Support')], finder: ['#finder'], problems: ['#finder', (p) => p.selectOption('#f-fn', 'Finance & Accounting')],
  'one-match': ['#find=fp-a-planning'], 'four-matches': ['#find=autonomous-support-agents', (p) => p.selectOption('#f-own', 'Salesforce')], shortlist: ['#shortlist=cx-sierra,cx-fin'],
  profile: ['#cx-fin'], contracts: ['#pricing'], selection: ['#map', (p) => p.click('#about-open')],
};
const b = await chromium.launch();
await Promise.all([[1280, 800, false], [390, 844, true]].map(async ([w, h, touch]) => {
  for (const [name, [hash, act]] of Object.entries(SCREENS)) {
    if (only.length && !only.includes(name)) continue;
    const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch }); const p = await c.newPage(); p.on('pageerror', (e) => errors.push(`${w} ${name} ${e.message}`));
    await p.goto(BASE + hash); await p.waitForSelector('#app[data-ready="true"]'); if (act) await act(p); await p.waitForTimeout(1400);
    await p.screenshot({ path: `${DIR}${w}-${name}.png`, fullPage: !['profile', 'contracts', 'selection'].includes(name) }); await c.close();
  }
}));
await b.close(); console.log(errors.length ? errors.join('\n') : 'saved to tests/shots/, no script errors');
