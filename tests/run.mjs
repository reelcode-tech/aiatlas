// Runs every check and exits non-zero if any fails.
//   node run.mjs                 tests the files in this repo (starts its own server)
//   node run.mjs --live          tests https://aiatlas.liatbenzur.com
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
  ['app', 'links', 'deep links and all finder combinations'], ['app', 'short', 'shortlist saving and comparison'], ['app', 'price', 'pricing guardrails panel'], ['app', 'mono', 'monogram when a mark is missing'],
  ['map', 'map', 'label and pin collisions on every island'],
  ['launch', 'links', 'Copy Link, byline, mailto and advisory links'], ['launch', 'step', 'arrow-key stepping and focus'], ['launch', 'print', 'printed shortlist brief'], ['launch', 'axe', 'accessibility scan and keyboard focus'], ['launch', 'analytics', 'PostHog off by default, four events when on'], ['launch', 'seo', 'search and social tags, favicon, JSON-LD'],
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
console.log('Testing', base); const alone = todo.filter((x) => x[1] === 'hover'); const queue = todo.filter((x) => x[1] !== 'hover');
await Promise.all([0, 1, 2].map(async () => { while (queue.length) await one(queue.shift()); })); for (const x of alone) await one(x);
console.log(bad ? `${bad} of ${todo.length} parts failed. Full output is in tests/logs/.` : `All ${todo.length} parts passed.`); server?.close(); process.exit(bad ? 1 : 0);
