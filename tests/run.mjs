// Runs every check and exits non-zero if any fails.
// Behind an HTTPS proxy, set NODE_USE_ENV_PROXY=1 for the live run.
//   node run.mjs                 tests the files in this repo (starts its own server)
//   node run.mjs --live          compares every public file at https://aiatlas.liatbenzur.com
//                                with this checkout, then visits it a few times
//   node run.mjs --live <url>    tests another deployed copy
//   node run.mjs --only step,axe runs just those parts
import http from 'http'; import fs from 'fs'; import path from 'path'; import { spawn } from 'child_process';
const here = new URL('.', import.meta.url).pathname; const root = path.resolve(here, '..');
const args = process.argv.slice(2); const val = (f) => { const i = args.indexOf(f); return i < 0 ? null : args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : ''; };
fs.mkdirSync(here + 'shots', { recursive: true }); fs.mkdirSync(here + 'logs', { recursive: true });
let base, server; const live = val('--live');
if (live !== null) base = (live || 'https://aiatlas.liatbenzur.com').replace(/\/(index\.html)?$/, '') + '/index.html';
else {
  const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', png: 'image/png', txt: 'text/plain', xml: 'application/xml' };
  server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); fs.readFile(f.endsWith('/') ? f + 'index.html' : f, (e, d) => { r.writeHead(e || !f.startsWith(root) ? 404 : 200, { 'content-type': types[f.split('.').pop()] || 'text/html' }); r.end(e ? '' : d); }); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); base = `http://localhost:${server.address().port}/index.html`;
}
const PARTS = [
  ['app', 'd1440', 'every dossier, mark and source link at 1440px'], ['app', 'd1024', 'the same at 1024px'], ['app', 'd390', 'the same at 390px'],
  ['app', 'links', 'deep links and all finder combinations'], ['app', 'short', 'shortlist saving and comparison'], ['app', 'verdict', 'advice that ignores picking order, and phone comparison'], ['app', 'price', 'pricing guardrails panel'], ['app', 'blocked', 'a way out when a file is refused'], ['app', 'mono', 'monogram when a mark is missing'],
  ['map', 'map', 'label and pin collisions on every island'],
  ['launch', 'links', 'Copy Link, byline, mailto and advisory links'], ['launch', 'step', 'arrow-key stepping and focus'], ['launch', 'print', 'printed buying brief'], ['launch', 'axe', 'accessibility scan and keyboard focus'], ['measure', 'analytics', 'measurement off in public, first source kept, no names or amounts'], ['launch', 'seo', 'search and social tags, favicon, JSON-LD'],
  ['design', 'd1280', 'design system on every screen at 1280'], ['design', 'd390', 'design system on every screen at 390'], ['design', 'd1024', 'design system on every screen at 1024'],
  ['app', 'hover', 'hover previews and frame rate (runs alone)'],
];
const only = (val('--only') || '').split(',').filter(Boolean); const todo = PARTS.filter(([s, p]) => !only.length || only.includes(p) || only.includes(`${s}:${p}`));
let bad = 0;
const one = ([script, part, what]) => new Promise((done) => {
  const t = Date.now(); let out = ''; const c = spawn(process.execPath, [here + script + '.mjs'], { cwd: here, env: { ...process.env, PART: part, BASE: base, SRC: root } });
  const kill = setTimeout(() => c.kill(), 240000); c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (out += d));
  c.on('close', (code) => { clearTimeout(kill); fs.writeFileSync(`${here}logs/${script}-${part}.log`, out);
    const ok = code === 0 && (script === 'map' ? /with problems 0\b/.test(out) : /^FAILS 0\b/m.test(out) && /^CONSOLE ERRORS 0\b/m.test(out)); if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${script}:${part}  ${what}  (${Math.round((Date.now() - t) / 1000)}s)`); if (!ok) console.log(out.split('\n').slice(-15).join('\n').slice(0, 3000)); done(); });
});
console.log('Testing', base);
// A deployed copy that serves the same bytes is the same site, so the live run
// checks that first and then makes a few paced visits. Many quick automated
// visits set off the host's bot protection, which answers scripts with a 403.
if (live !== null) {
  const hidden = new Set([...fs.readFileSync(root + '/.vercelignore', 'utf8').split('\n').filter(Boolean), 'vercel.json', 'node_modules', 'data-report.md']);
  const files = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).filter((e) => !e.name.startsWith('.') && (dir || !hidden.has(e.name))).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  const wrong = []; const list = files('');
  for (const f of list) { const r = await fetch(new URL(f, base), { headers: { 'cache-control': 'no-cache' } }).catch((e) => ({ status: e.message })); if (r.status !== 200 || !Buffer.from(await r.arrayBuffer()).equals(fs.readFileSync(path.join(root, f)))) wrong.push(`${f} (${r.status}${r.status === 200 ? ', different content' : ''}${r.headers?.get('x-vercel-mitigated') ? ', bot protection' : ''})`); }
  if (wrong.length) bad++;
  console.log(`${wrong.length ? 'FAIL' : 'PASS'}  files  ${list.length - wrong.length} of ${list.length} public files match this checkout${wrong.length ? '\n  ' + wrong.join('\n  ') : ''}`);
  if (!only.length || todo.length) await new Promise((ok) => setTimeout(ok, 90000));
  if (!only.length) todo.splice(0, todo.length, ...PARTS.filter(([s, p]) => s === 'app' && /^d\d/.test(p)));
}
const alone = todo.filter((x) => x[1] === 'hover'); const queue = todo.filter((x) => x[1] !== 'hover');
await Promise.all((live === null ? [0, 1, 2] : [0]).map(async () => { while (queue.length) { await one(queue.shift()); if (live !== null && queue.length) await new Promise((ok) => setTimeout(ok, 90000)); } })); for (const x of alone) await one(x);
const total = todo.length + (live === null ? 0 : 1); console.log(bad ? `${bad} of ${total} parts failed. Full output is in tests/logs/.${live === null ? '' : ' If a page never loaded, the host may have challenged automated visits: wait a few minutes, then rerun that part with --only.'}` : `All ${total} part${total === 1 ? "" : "s"} passed.`); server?.close(); process.exit(bad ? 1 : 0);
