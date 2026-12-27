// Redraws the pictures made from the site itself, with a server on port 8000:
//   assets/og-image.png             the social preview, 1200 by 630
//   website-kit/atlas-map.png       16:10 card pictures for liatbenzur.com
//   website-kit/atlas-compare.png
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8000/index.html'; const at = (f) => new URL('../' + f, import.meta.url).pathname; const b = await chromium.launch();
async function shot(file, size, scale, hash, css, act) {
  const p = await b.newPage({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: scale }); await p.goto(BASE + hash); await p.waitForSelector('#app[data-ready="true"]');
  await p.addStyleTag({ content: `.site-head,.hero,.tool-bar,.filters,.filter-foot,.next,.site-foot,.map-controls,.legend{display:none!important}.tool{padding:0!important;border:0!important}${css}` }); if (act) await act(p); await p.waitForTimeout(1800); await p.mouse.move(1, 1); await p.screenshot({ path: file }); await p.close();
}
await shot(at('website-kit/atlas-map.png'), [1140, 712], 1.5, '#map', '.wrap{max-width:none!important;padding:0!important}.sheet{border:0!important;border-radius:0!important}.stage{height:712px!important}');
await shot(at('website-kit/atlas-compare.png'), [960, 600], 1.7, '#shortlist=cx-sierra,cx-fin', '.wrap{padding:32px!important}.compare{margin:0!important}.compare>:not(.compare-grid){display:none!important}.compare-grid{margin:0!important}', (p) => p.evaluate(() => scrollTo(0, 0)));
await shot(at('assets/og-image.png'), [1200, 630], 1, '#map', `.wrap{max-width:none!important;padding:0!important}.sheet{border:0!important;border-radius:0!important}.stage{height:630px!important;margin-left:440px}.island-count{display:none!important}
.og{position:fixed;inset:0 auto 0 0;width:440px;padding:48px;display:flex;flex-direction:column;justify-content:center;background:#fff;border-right:1px solid var(--line)}.og h2{margin:12px 0 16px;font-size:52px;line-height:1.08}.og p:not(.eyebrow){font-size:20px;color:var(--ink-2)}.og .eyebrow{font-size:15px}.og img{width:96px;margin-bottom:32px}`,
  (p) => p.evaluate(() => { const d = document.createElement('div'); d.className = 'og'; d.innerHTML = '<img src="assets/lbz-logo.png" alt=""><p class="eyebrow">The Executive AI Vendor Atlas</p><h2>Which AI vendors are worth your money?</h2><p>Curated by Liat Ben-Zur</p>'; document.body.append(d); }));
await b.close();
