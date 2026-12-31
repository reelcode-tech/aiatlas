// Measurement checks. Everything runs against files on this computer: requests to
// the made-up address below are answered from disk, and any other request is refused.
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'fs'; import path from 'path';
const SRC = path.resolve(process.env.SRC || new URL('..', import.meta.url).pathname);
const TEST = 'https://aiatlas.liatbenzur.test/'; const LIVE = 'https://aiatlas.liatbenzur.com/';
const data = JSON.parse(fs.readFileSync(SRC + '/vendors.json', 'utf8'));
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', png: 'image/png', txt: 'text/plain' };
const b = await chromium.launch(); const fails = []; const errors = []; const ok = (c, m) => { if (!c) fails.push(m); };
const same = (got, want, m) => ok(JSON.stringify(got) === JSON.stringify(want), `${m}: ${JSON.stringify(got)}`);

async function visitor({ consent = 'allow', bridge = true, gpc = false, eligible = true, answer = 'accepted' } = {}) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await c.grantPermissions(['clipboard-read', 'clipboard-write']);
  const sent = []; const outside = [];
  await c.exposeFunction('receive', (r) => { sent.push(r); return answer === 'accepted' || (answer === 'retry' && sent.filter((x) => x.event_id === r.event_id).length > 1) ? { event_id: r.event_id, status: 'accepted' } : answer === 'refuse' ? { event_id: r.event_id, status: 'rejected' } : null; });
  await c.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin === 'https://fonts.googleapis.com' || u.origin === 'https://fonts.gstatic.com') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (/liatbenzur\.test$/.test(u.hostname) && !u.hostname.startsWith('aiatlas')) return route.fulfill({ status: 200, contentType: 'text/html', body: '<a id="go" href="' + TEST + '?placement=tools_atlas">Open the Atlas</a>' });
    if (u.origin + '/' !== TEST && u.origin + '/' !== LIVE) { outside.push(u.href); return route.abort(); }
    const f = path.join(SRC, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    return fs.existsSync(f) ? route.fulfill({ status: 200, contentType: TYPES[f.split('.').pop()] || 'text/plain', body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: '' });
  });
  if (consent) await c.addCookies([{ name: 'cmplz_statistics', value: consent, domain: 'aiatlas.liatbenzur.test', path: '/', secure: true }, { name: 'cmplz_statistics', value: consent, domain: 'aiatlas.liatbenzur.com', path: '/', secure: true }]);
  await c.addInitScript(([bridge, gpc, eligible]) => {
    window.print = () => {};
    if (gpc) Object.defineProperty(navigator, 'globalPrivacyControl', { value: true });
    if (bridge) window.LBZBridge = { version: 2, eligible: () => eligible, emit: async (r) => { if (r.name === 'experience_abandon') localStorage.exit = JSON.stringify(r.params); const x = await window.receive(JSON.parse(JSON.stringify(r))); if (!x) throw Error('no answer'); return x; } };
    document.addEventListener('click', (e) => { if (e.target.closest('a[target="_blank"]')) e.preventDefault(); }, true);
  }, [bridge, gpc, eligible]);
  const p = await c.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/ERR_FAILED|404/.test(m.text()) && errors.push(m.text()));
  const go = async (url, opts) => { await p.goto(url, opts); await p.waitForSelector('#app[data-ready="true"]'); await p.waitForTimeout(500); };
  const cookies = async () => Object.fromEntries((await c.cookies(TEST)).filter((x) => x.name.startsWith('lbz_')).map((x) => [x.name, JSON.parse(decodeURIComponent(x.value))]));
  const count = (n) => sent.filter((r) => r.name === n).length;
  return { c, p, go, sent, outside, cookies, count, last: (n) => sent.filter((r) => r.name === n).at(-1)?.params };
}
async function decide(v) {
  const { p } = v;
  await p.selectOption('#f-sub', 'Autonomous Support Agents'); await p.click('#compare [data-act="dossier"]'); await p.click('#dossier [data-act="close"]'); await p.waitForTimeout(400);
  await p.locator('#compare .save').nth(0).click(); await p.locator('#compare .save').nth(1).click(); await p.click('#saved-open'); await p.waitForTimeout(300);
}
const CAMPAIGN = '?utm_source=linkedin&utm_medium=organic_social&utm_campaign=vendor-costs-27q1&utm_content=finder#finder';

// 1. Off wherever it should be off, with nothing stored
for (const [why, opts, url] of [
  ['the public address, even with a bridge and consent', {}, LIVE + CAMPAIGN], ['no bridge', { bridge: false }, TEST + CAMPAIGN], ['no choice made', { consent: '' }, TEST + CAMPAIGN],
  ['statistics declined', { consent: 'deny' }, TEST + CAMPAIGN], ['Global Privacy Control', { gpc: true }, TEST + CAMPAIGN], ['bot or internal traffic', { eligible: false }, TEST + CAMPAIGN],
]) {
  const v = await visitor(opts); await v.go(url); await decide(v);
  const kept = await v.p.evaluate(() => [sessionStorage.atlas_measure_v2, window.LBZ.health().state]);
  ok(!v.sent.length && !Object.keys(await v.cookies()).length && !kept[0] && kept[1] === 'disabled', `[off: ${why}] ${v.sent.length} events, ${JSON.stringify(kept)}`);
  ok(!v.outside.length, `[off: ${why}] outside requests ${v.outside}`); await v.c.close();
}

// 2. One complete visit from a campaign
const v = await visitor(); await v.go(TEST + CAMPAIGN); await decide(v);
await v.p.click('[data-act="share"]'); await v.p.waitForSelector('.is-done');
const shareUrl = await v.p.evaluate(() => navigator.clipboard.readText());
await v.p.click('[data-act="export"]'); await v.p.click('[data-cta="shortlist"]'); await v.p.click('#pricing-card');
await v.p.fill('#calc-volume', '1123345'); await v.p.fill('#calc-rate', '101'); await v.p.locator('#calc-rate').blur(); await v.p.waitForTimeout(300);
for (const n of ['page_view', 'page_eligible_arrival', 'atlas_view', 'experience_start', 'atlas_problem_select', 'atlas_profile_open', 'experience_complete', 'share_click', 'share_link_copied', 'atlas_brief_print_request', 'cta_click', 'atlas_pricing_open', 'atlas_calculator_use', 'atlas_calculator_invalid']) ok(v.count(n) === 1, `[visit] ${n} counted ${v.count(n)} times`);
ok(v.count('atlas_shortlist_change') === 2, '[visit] two vendors added');
same(v.last('cta_click').placement, 'atlas_shortlist', '[visit] invitation code');
ok(v.sent.every((r) => r.params.orig_source === 'linkedin' && r.params.campaign === 'vendor-costs-27q1' && r.params.creative === 'finder' && r.params.page_location === LIVE && r.params.traffic_env === 'test'), '[visit] every event keeps the campaign and a fixed page address');
ok(new Set(v.sent.map((r) => r.event_id)).size === v.sent.length, '[visit] every event has its own id');
const text = JSON.stringify(v.sent) + JSON.stringify(await v.cookies());
const named = data.vendors.filter((x) => text.includes(x.id) || text.includes(`"${x.name}"`) || new RegExp(`\\b${x.name.replace(/[^\w ]/g, '.')}\\b`).test(text));
ok(!named.length && !/1123345|"101"|:101\b|lab_|shortlist=|#/.test(text), `[privacy] ${named.map((x) => x.name)} ${text.match(/1123345|lab_|shortlist=|#/) || ''}`);
ok(/\?share_ref=sh_at000001#shortlist=/.test(shareUrl) && !/utm_|placement/.test(shareUrl), `[share] ${shareUrl}`);
const first = (await v.cookies()).lbz_orig;
same([first.orig_source, first.orig_medium, first.orig_campaign, first.orig_content], ['linkedin', 'organic_social', 'vendor-costs-27q1', 'finder'].map((x) => (x === 'organic_social' ? 'organic_social' : x)), '[first touch] stored');
same((await v.cookies()).lbz_last, { last_product: 'atlas', last_page: 'aiatlas.liatbenzur.com/', last_cta: 'atlas_shortlist', placement: 'atlas_shortlist' }, '[last invitation]');

const set = (await v.c.cookies()).filter((x) => x.name.startsWith('lbz_'));
ok(set.length === 2 && set.every((x) => x.domain === 'aiatlas.liatbenzur.test' && x.secure && x.sameSite === 'Lax'), `[host-only cookies] ${JSON.stringify(set.map((x) => [x.name, x.domain]))}`);
ok(!(await v.c.cookies('https://liatbenzur.test/')).some((x) => x.name.startsWith('lbz_')), '[host-only cookies] no other site of ours can read them');

// 3. The first source survives a reload, a link from our own site, a newer campaign and a shared link
let from = v.sent.length; await v.p.reload(); await v.p.waitForSelector('#app[data-ready="true"]'); await v.p.waitForTimeout(400);
same([v.last('page_view').session_source, v.last('page_eligible_arrival').landing_flag, v.count('experience_start')], ['linkedin', false, 1], '[reload] same visit, no second start');
await v.p.goto('https://liatbenzur.test/tools/'); await v.p.click('#go'); await v.p.waitForSelector('#app[data-ready="true"]'); await v.p.waitForTimeout(400);
same([v.last('page_view').orig_source, v.last('page_view').campaign], ['linkedin', 'vendor-costs-27q1'], '[own site] first source kept');
await v.go(TEST + '?utm_source=google&utm_medium=cpc&utm_campaign=promotion-27q1&utm_content=price');
same([v.last('page_view').orig_source, v.last('page_view').campaign, v.last('page_view').session_source], ['linkedin', 'vendor-costs-27q1', 'google'], '[new campaign] first source kept, this visit named');
same((await v.cookies()).lbz_orig, first, '[first touch] cookie unchanged');
ok(from && !v.outside.length, `[visit] outside requests ${v.outside}`);
// withdrawing consent stops everything and clears what was stored
await v.c.addCookies([{ name: 'cmplz_statistics', value: 'deny', domain: 'aiatlas.liatbenzur.test', path: '/', secure: true }]); await v.p.waitForTimeout(900);
from = v.sent.length; await v.p.click('#saved-open'); await v.p.waitForTimeout(700);
ok(v.sent.length === from && !Object.keys(await v.cookies()).length && !(await v.p.evaluate(() => sessionStorage.atlas_measure_v2)), `[withdrawn] ${v.sent.length - from} events after, ${JSON.stringify(await v.cookies())}`); await v.c.close();

// 4. A colleague opens the shared link. The sender's campaign does not travel with it.
const r = await visitor(); await r.go(shareUrl);
same([r.count('share_link_opened'), r.last('page_view').session_source, r.last('page_view').orig_source, r.last('page_view').campaign], [1, 'shared', 'shared', 'unknown'], '[shared link] opened'); ok(!r.count('experience_start') && !r.count('experience_complete') && !r.count('share_recipient_engaged'), '[shared link] opening alone is not engagement'); await r.c.close();
const old = await visitor(); await old.go(TEST + '?via=share#cx-sierra'); same(old.last('share_link_opened')?.share_ref, 'sh_at000001', '[shared link] older links still count'); await old.c.close();

// 5. Arrivals: our own site first, unknown campaigns, AI referrals, no referrer
const own = await visitor(); await own.p.goto('https://liatbenzur.test/tools/'); await own.p.click('#go'); await own.p.waitForSelector('#app[data-ready="true"]'); await own.p.waitForTimeout(400);
same([own.last('page_view').session_source, own.last('page_view').orig_source, own.last('page_view').placement, (await own.cookies()).lbz_orig], ['internal', 'unknown', 'tools_atlas', undefined], '[own site first] never guessed'); await own.c.close();
for (const [q, ref, want] of [['?utm_source=evil%20name&utm_campaign=someone%40example.com', '', ['unknown', 'unknown', 'unknown']], ['', 'https://chatgpt.com/', ['chatgpt', 'chatgpt', 'unknown']], ['', 'https://www.google.com/', ['google', 'google', 'unknown']], ['', 'https://example.org/', ['referral', 'referral', 'unknown']], ['', '', ['direct', 'direct', 'unknown']]]) {
  const x = await visitor(); await x.go(TEST + q, ref ? { referer: ref } : {}); const g = x.last('page_view'); same([g.session_source, g.orig_source, g.campaign], want, `[arrival ${q || ref || 'direct'}]`); ok(!/example\.(com|org)|evil/.test(JSON.stringify(x.sent)), `[arrival ${q || ref}] raw value leaked`); await x.c.close();
}

// 6. Leaving early, engagement, an invitation that is really seen, and delivery problems
const l = await visitor(); await l.go(TEST + '#finder'); await l.p.selectOption('#f-sub', 'Autonomous Support Agents'); await l.p.waitForTimeout(300); await l.p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await l.p.waitForTimeout(700); await l.p.click('footer', { position: { x: 5, y: 5 } }); await l.p.waitForTimeout(700);
ok(l.count('meaningful_engagement') === 1, `[engagement] counted ${l.count('meaningful_engagement')} times`); const n0 = l.count('cta_impression'); await l.p.locator('.compare .invite [data-cta]').scrollIntoViewIfNeeded(); await l.p.waitForTimeout(1600);
ok(l.count('cta_impression') >= 1 && l.sent.filter((x) => x.params.cta_id === 'atlas_comparison' && x.name === 'cta_impression').length === 1 && !l.sent.some((x) => x.params.cta_id === 'atlas_page' && x.name === 'cta_impression'), `[impression] ${n0} then ${l.count('cta_impression')}`);
await l.p.goto('https://liatbenzur.test/'); await l.p.waitForTimeout(400); // a closing page can't wait for the test's receiver, so the handover itself is noted
const exit = JSON.parse((await l.c.storageState()).origins.flatMap((o) => o.localStorage).find((x) => x.name === 'exit')?.value || '{}');
ok(exit.last_step === 'comparison' && exit.active_seconds >= 0 && exit.duration_seconds >= exit.active_seconds, `[leaving] ${JSON.stringify(exit)}`); await l.c.close();
const re = await visitor({ answer: 'retry' }); await re.go(TEST); ok(re.count('page_view') === 2 && new Set(re.sent.filter((x) => x.name === 'page_view').map((x) => x.event_id)).size === 1, '[delivery] one retry, same id'); await re.c.close();
const no = await visitor({ answer: 'refuse' }); await no.go(TEST); ok((await no.p.evaluate(() => window.LBZ.health())).issue === 'delivery_unconfirmed' && no.count('page_view') === 1, '[delivery] a refusal is reported, not counted'); await no.c.close();

if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(v.sent, null, 1));
console.log(`FAILS ${fails.length}`); fails.forEach((f) => console.log('  -', f.slice(0, 600))); console.log('CONSOLE ERRORS', errors.length, errors.slice(0, 5)); await b.close();
