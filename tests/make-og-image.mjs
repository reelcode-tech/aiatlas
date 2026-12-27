import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 800, height: 420 }, deviceScaleFactor: 1.5 });
await p.goto(process.env.BASE || 'http://localhost:8000/index.html'); await p.waitForSelector('#app[data-ready="true"]');
await p.addStyleTag({ content: `.masthead,.finder,.colophon{display:none!important}.app{grid-template-rows:1fr!important}.stage{grid-row:1!important}.map-bar{visibility:hidden;height:0!important;bottom:0!important}.index{width:318px!important;visibility:hidden!important}.province,.island-title{visibility:hidden!important}
.og{position:fixed;left:34px;top:0;bottom:0;width:300px;display:flex;flex-direction:column;justify-content:center;z-index:9}.og h1{font:640 43px/1.02 var(--display);letter-spacing:-.018em}.og p{margin-top:14px;font-size:17px;line-height:1.36;color:var(--ink-2)}.og .by{margin-top:22px;padding-top:11px;border-top:1px solid var(--ink);font:italic 15px var(--display);color:var(--ink)}` });
await p.evaluate(() => { document.querySelectorAll('.island-title')[0].click(); const d = document.createElement('div'); d.className = 'og'; d.innerHTML = '<h1>The Executive AI Vendor Atlas</h1><p>Proven AI vendors, named customers and linked sources, for teams without AI engineers.</p><p class="by">Curated by Liat Ben-Zur</p>'; document.body.append(d); });
await p.waitForTimeout(2500); await p.mouse.move(1, 1);
await p.screenshot({ path: new URL('../assets/og-image.png', import.meta.url).pathname }); await b.close();
