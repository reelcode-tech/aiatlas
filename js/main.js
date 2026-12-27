import { loadAtlas, emptyQuery, hasQuery, matches, shortlist } from './data.js';
import { createMap } from './map.js';
import { markHtml, watchMarks } from './marks.js';
import { createShortlist } from './shortlist.js';
import { briefHtml } from './brief.js';
import { track } from './analytics.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const listAnd = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

const app = $('app');
const stage = $('stage');
const els = {
  sentence: $('sentence'),
  status: $('finder-status'),
  cta: $('finder-cta'),
  reset: $('finder-reset'),
  key: $('key'),
  index: $('index'),
  compare: $('compare'),
  dossier: $('dossier'),
  scrim: $('scrim'),
  preview: $('preview'),
  menu: $('menu'),
  about: $('about'),
  pricing: $('pricing'),
  savedOpen: $('saved-open'),
  savedN: $('saved-n'),
  printSheet: $('print-sheet'),
};

const ICON = {
  chevron: '<svg class="i-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>',
  ext: '<svg class="i-ext" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5h5v5M9.2 2.8 3 9"/></svg>',
  close: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15"/></svg>',
  prev: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 4.5 6.5 10l5.5 5.5"/></svg>',
  next: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 4.5 13.5 10 8 15.5"/></svg>',
  back: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M9 5 4 10l5 5M4.5 10H16"/></svg>',
  link: '<svg class="i-link" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2.2-2.2a2.6 2.6 0 0 0-3.7-3.7l-.9.9M9.2 6.8a2.6 2.6 0 0 0-3.7 0L3.3 9a2.6 2.6 0 0 0 3.7 3.7l.9-.9"/></svg>',
  check: '<svg class="i-link" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 8.6 6.6 12l6.2-7.4"/></svg>',
  mark: '<svg class="i-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5h8v11.2l-4-2.9-4 2.9z"/></svg>',
};

// mode: what the Problem finder compares, 'matches' for the sentence or
// 'saved' for the executive's own shortlist.
const state = { view: 'atlas', mode: 'matches', focusFn: null, vendorId: null, q: emptyQuery() };
let atlas;
let map;
let saved;
let lastCleared = null;
let list = { items: [], strictCount: 0, total: 0 };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canHover = matchMedia('(hover: hover)');
const isNarrow = () => stage.clientWidth < 720;

// ---- Motion helpers --------------------------------------------------------

// A damped spring sampled into a CSS linear() easing, so drawers, menus and
// chips share the camera's physical feel.
function springEasing(zeta = 0.62, omega = 13, samples = 40) {
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  const out = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const v = 1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t));
    out.push(v.toFixed(4));
  }
  out[out.length - 1] = '1';
  return `linear(${out.join(',')})`;
}
if (CSS.supports('transition-timing-function', 'linear(0, 1)')) {
  document.documentElement.style.setProperty('--spring', springEasing());
  document.documentElement.style.setProperty('--spring-soft', springEasing(0.82, 11));
}

function withTransition(change) {
  if (!document.startViewTransition || reduceMotion.matches) {
    change();
    return;
  }
  document.startViewTransition(change);
}

function show(el) {
  if (!el.hidden && el.classList.contains('is-open')) return;
  el.hidden = false;
  void el.offsetWidth;
  el.classList.add('is-open');
}
function hide(el) {
  if (el.hidden) return;
  el.classList.remove('is-open');
  const done = () => {
    if (!el.classList.contains('is-open')) el.hidden = true;
  };
  if (reduceMotion.matches) done();
  else setTimeout(done, 320);
}

// ---- Boot ------------------------------------------------------------------

async function start(restored = {}) {
  restored = restored || {};
  try {
    atlas = await loadAtlas('vendors.json');
  } catch (err) {
    const box = $('load-error');
    box.hidden = false;
    box.innerHTML = `<h2>The atlas could not load its data</h2><p>${esc(err.message)}</p>`;
    $('deck').textContent = 'No vendors to show yet.';
    return;
  }

  $('title').textContent = atlas.meta.title;
  $('edition').textContent = atlas.meta.edition;
  $('deck').innerHTML = `${atlas.vendors.length} AI vendors with named customer results, mapped by business function. <span class="deck-more">For teams without in-house AI engineers.</span>`;

  saved = createShortlist((id) => atlas.byId.has(id));
  watchMarks();

  map = createMap($('map'), atlas, {
    island: (fn) => openFunction(fn),
    vendor: (id) => openVendor(id),
    hover: (id) => showPreview(id),
    leaveFocus: () => closeFunction(),
  });

  renderKey();
  renderAbout();
  renderPricing();
  wire();
  saved.onChange(refreshSaved);
  refreshSaved();

  // Restore: a link to a vendor or the finder wins over remembered state.
  const fromHash = location.hash.slice(1);
  if (restored.q) Object.assign(state.q, sanitizeQuery(restored.q));
  if (fromHash === 'finder' || fromHash === 'shortlist' || (!fromHash && restored.view === 'finder')) state.view = 'finder';
  if (fromHash === 'shortlist' || (!fromHash && restored.mode === 'saved')) state.mode = 'saved';
  if (atlas.byId.has(fromHash)) {
    state.vendorId = fromHash;
    state.focusFn = atlas.byId.get(fromHash).fn;
  } else if (state.q.fn) state.focusFn = state.q.fn;

  app.dataset.view = state.view;
  applyQuery({ fly: false });
  setView(state.view, { instant: true });
  if (state.focusFn) {
    renderIndex();
    show(els.index);
  }
  if (state.vendorId) {
    renderDossier();
    show(els.dossier);
    syncScrim();
    trackDossier('link');
  }
  map.resize();
  syncMap({ instant: true });
  if (!state.focusFn && state.view === 'atlas') map.intro();
  app.dataset.ready = 'true';
  if (fromHash === 'pricing') openPricing();

  window.claude?.hot?.snapshot?.(() => ({ view: state.view, mode: state.mode, q: state.q }));
  document.fonts?.addEventListener?.('loadingdone', () => map.refit());
  await document.fonts?.ready;
  map.refit();
}

function sanitizeQuery(q) {
  const out = emptyQuery();
  if (atlas.functions.some((f) => f.name === q.fn)) out.fn = q.fn;
  if (atlas.vendors.some((v) => v.sub === q.sub && (!out.fn || v.fn === out.fn))) out.sub = q.sub;
  if (atlas.lifts.some((l) => l.name === q.lift)) out.lift = q.lift;
  if (atlas.sizes.includes(q.size)) out.size = q.size;
  return out;
}

// ---- Routing -----------------------------------------------------------------

function setHash(name) {
  const next = name ? `#${name}` : ' ';
  try {
    history.replaceState(null, '', name ? next : location.pathname + location.search);
  } catch {
    if (name) location.hash = name;
  }
}

function currentHash() {
  if (els.pricing.open) return 'pricing';
  if (state.vendorId) return state.vendorId;
  if (state.view !== 'finder') return '';
  return state.mode === 'saved' ? 'shortlist' : 'finder';
}

// ---- Views -------------------------------------------------------------------

function setView(view, opts = {}) {
  const change = () => {
    state.view = view;
    if (opts.mode) state.mode = opts.mode;
    app.dataset.view = view;
    app.dataset.mode = state.mode;
    for (const t of document.querySelectorAll('.view-tab')) t.setAttribute('aria-pressed', String(t.dataset.view === view));
    els.savedOpen.setAttribute('aria-pressed', String(view === 'finder' && state.mode === 'saved'));
    els.compare.hidden = view !== 'finder';
    if (view === 'finder') {
      hidePreview();
      renderCompare();
    } else if (state.q.fn && state.focusFn !== state.q.fn && !state.vendorId) {
      // Back on the map, stand on the island the sentence names.
      state.focusFn = state.q.fn;
      renderIndex();
      show(els.index);
    }
    map.pause(view !== 'atlas');
    renderStatus();
    syncScrim();
    setHash(currentHash());
  };
  if (opts.instant) change();
  else withTransition(change);
  if (view === 'atlas') requestAnimationFrame(() => syncMap({ instant: true }));
}

// The Problem finder compares either the sentence's matches or the shortlist.
function setMode(mode) {
  if (state.view !== 'finder') return setView('finder', { mode });
  if (state.mode === mode) return;
  withTransition(() => {
    state.mode = mode;
    app.dataset.mode = mode;
    els.savedOpen.setAttribute('aria-pressed', String(mode === 'saved'));
    renderCompare();
    setHash(currentHash());
    els.compare.scrollTop = 0;
  });
}

// ---- Shortlist ------------------------------------------------------------------

const saveLabel = (v, on) => (on ? `Shortlisted: ${v.name}. Remove` : `Shortlist ${v.name}`);

function saveBtn(v, cls = '') {
  const on = saved.has(v.id);
  return `<button type="button" class="save${cls ? ` ${cls}` : ''}" data-act="save" data-id="${esc(v.id)}" aria-pressed="${on}" aria-label="${esc(saveLabel(v, on))}" title="${esc(saveLabel(v, on))}">${ICON.mark}<span class="save-word">${on ? 'Shortlisted' : 'Shortlist'}</span></button>`;
}

// Bring every bookmark, the masthead count and the map flags in line with
// the store, without redrawing panels the reader may be scrolled into.
function refreshSaved() {
  const ids = saved.ids();
  for (const b of document.querySelectorAll('.save[data-id]')) {
    const v = atlas.byId.get(b.dataset.id);
    const on = saved.has(b.dataset.id);
    if (!v || b.getAttribute('aria-pressed') === String(on)) continue;
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', saveLabel(v, on));
    b.title = saveLabel(v, on);
    const word = b.querySelector('.save-word');
    if (word) word.textContent = on ? 'Shortlisted' : 'Shortlist';
  }
  els.savedN.textContent = String(ids.length);
  els.savedOpen.dataset.count = String(ids.length);
  els.savedOpen.setAttribute('aria-label', `Shortlist ${ids.length} saved. Compare them side by side`);
  for (const n of document.querySelectorAll('[data-saved-count]')) n.textContent = String(ids.length);
  map?.setSaved(ids);
  if (state.view === 'finder' && state.mode === 'saved') withTransition(renderCompare);
}

function toggleSaved(id) {
  if (!atlas.byId.has(id)) return;
  lastCleared = null;
  saved.toggle(id);
}

// ---- The sentence -------------------------------------------------------------

const sizePhrase = (s) =>
  ({ '': 'a company of any size', SMB: 'a small business', 'Mid-Market': 'a mid-market company', Enterprise: 'an enterprise' })[s] || `a ${s} company`;

function renderSentence() {
  const q = state.q;
  // A true inline element, so a long answer wraps like the words around it
  // and stays glued to the punctuation that follows.
  const blank = (slot, label) => {
    const cut = label.lastIndexOf(' ');
    const head = cut < 0 ? '' : label.slice(0, cut + 1);
    const tail = cut < 0 ? label : label.slice(cut + 1);
    return `<span role="button" tabindex="0" class="blank" data-slot="${slot}" data-set="${Boolean(q[slot])}" aria-haspopup="listbox" aria-expanded="false">${esc(head)}<span class="blank-end">${esc(tail)}${ICON.chevron}</span></span>`;
  };
  els.sentence.innerHTML =
    `I’m in ${blank('fn', q.fn || 'any function')} looking for help with ${blank('sub', q.sub || 'any problem')}, ` +
    `with ${blank('lift', q.lift || 'any')} lift, at ${blank('size', sizePhrase(q.size))}.`;
}

function countWith(patch) {
  const q = { ...state.q, ...patch };
  return atlas.vendors.filter((v) => matches(v, q)).length;
}

function menuOptions(slot) {
  const q = state.q;
  if (slot === 'fn') {
    return [
      { label: 'Any function', patch: { fn: '', sub: '' } },
      ...atlas.functions.map((f) => ({
        label: f.name,
        patch: { fn: f.name, sub: f.subs.some((s) => s.name === q.sub) ? q.sub : '' },
        selected: q.fn === f.name,
      })),
    ];
  }
  if (slot === 'sub') {
    const fns = q.fn ? atlas.functions.filter((f) => f.name === q.fn) : atlas.functions;
    const out = [{ label: 'Any problem', patch: { sub: '' } }];
    for (const f of fns) {
      if (!q.fn) out.push({ heading: f.name });
      for (const s of f.subs) out.push({ label: s.name, patch: { fn: f.name, sub: s.name }, selected: q.sub === s.name && (!q.fn || q.fn === f.name) });
    }
    return out;
  }
  if (slot === 'lift') {
    return [
      { label: 'Any lift', patch: { lift: '' } },
      ...atlas.lifts.map((l) => ({
        label: l.name,
        hint: [l.gloss, l.typical ? `Live in ${l.typical} across this atlas.` : ''].filter(Boolean).join(' '),
        patch: { lift: l.name },
        selected: q.lift === l.name,
      })),
    ];
  }
  return [
    { label: 'A company of any size', patch: { size: '' } },
    ...atlas.sizes.map((s) => {
      const p = sizePhrase(s);
      return { label: p.charAt(0).toUpperCase() + p.slice(1), patch: { size: s }, selected: q.size === s };
    }),
  ];
}

let menuSlot = null;

function openMenu(trigger) {
  const slot = trigger.dataset.slot;
  menuSlot = slot;
  const options = menuOptions(slot);
  if (!options.some((o) => o.selected)) options[0].selected = true;
  els.menu.innerHTML = options
    .map((o, i) =>
      o.heading
        ? `<p class="menu-heading">${esc(o.heading)}</p>`
        : `<button type="button" class="menu-option" role="option" data-i="${i}" aria-selected="${Boolean(o.selected)}">
             <span class="menu-label">${esc(o.label)}${o.hint ? `<span class="menu-hint">${esc(o.hint)}</span>` : ''}</span>
             <span class="menu-count">${countWith(o.patch)}</span>
           </button>`,
    )
    .join('');
  els.menu.options_ = options;
  els.menu.setAttribute('aria-label', { fn: 'Business function', sub: 'Problem to solve', lift: 'Implementation lift', size: 'Company size' }[slot]);
  els.menu.hidden = false;
  els.menu.classList.remove('is-open');
  trigger.setAttribute('aria-expanded', 'true');

  // Seat the menu under its blank, inside the viewport.
  const r = trigger.getBoundingClientRect();
  const m = els.menu;
  m.style.maxHeight = '';
  const w = Math.min(360, innerWidth - 24);
  m.style.width = `${w}px`;
  const left = Math.min(Math.max(12, r.left - 14), innerWidth - w - 12);
  const below = innerHeight - r.bottom - 20;
  const above = r.top - 20;
  const h = m.offsetHeight;
  const dropUp = h > below && above > below;
  m.style.maxHeight = `${Math.max(160, dropUp ? above : below)}px`;
  m.style.left = `${left}px`;
  m.style.top = dropUp ? `${Math.max(12, r.top - Math.min(h, above) - 8)}px` : `${r.bottom + 8}px`;
  m.dataset.origin = dropUp ? 'bottom' : 'top';
  void m.offsetWidth;
  m.classList.add('is-open');
  (m.querySelector('[aria-selected="true"]') || m.querySelector('.menu-option'))?.focus({ preventScroll: true });
}

function closeMenu(refocus = false) {
  if (els.menu.hidden) return;
  els.menu.hidden = true;
  els.menu.classList.remove('is-open');
  const trigger = els.sentence.querySelector(`[data-slot="${menuSlot}"]`);
  trigger?.setAttribute('aria-expanded', 'false');
  if (refocus) trigger?.focus();
  menuSlot = null;
}

// ---- Query -> map, status, comparison ----------------------------------------

function setQuery(patch, opts = {}) {
  const before = state.q.fn;
  Object.assign(state.q, patch);
  const fnChanged = before !== state.q.fn;
  if (hasQuery(state.q)) track('finder_used', { function: state.q.fn, problem: state.q.sub, lift: state.q.lift, size: state.q.size, matches: countWith({}) });
  const run = () => applyQuery({ fly: true, fnChanged, ...opts });
  if (state.view === 'finder') withTransition(run);
  else run();
}

function applyQuery({ fly = true, fnChanged = false } = {}) {
  const q = state.q;
  renderSentence();
  list = shortlist(atlas, q);
  const ranks = new Map();
  if (hasQuery(q)) list.items.forEach((it, i) => it.strict && ranks.set(it.vendor.id, i + 1));
  map.setFilter((v) => matches(v, q), ranks, q.lift, q.fn);
  renderStatus();
  for (const chip of els.key.querySelectorAll('.lift-chip')) chip.setAttribute('aria-pressed', String(chip.dataset.lift === q.lift));
  if (state.focusFn) renderIndex();
  if (state.view === 'finder') renderCompare();
  if (fly && fnChanged && state.view === 'atlas') {
    if (q.fn) openFunction(q.fn);
    else closeFunction();
  }
}

function renderStatus() {
  const q = state.q;
  const total = atlas.vendors.length;
  const n = countWith({});
  const active = hasQuery(q);
  els.reset.hidden = !active;
  els.cta.hidden = false;
  if (state.view === 'finder') {
    els.status.textContent = active ? `${n} of ${total} vendors match every blank.` : '';
    els.cta.textContent = active ? 'Show the matches on the map' : 'Back to the map';
    els.cta.dataset.kind = 'map';
  } else if (active) {
    els.status.textContent = n ? `${n} of ${total} vendors match.` : 'No vendor matches every blank.';
    els.cta.textContent = n ? `Compare the top ${list.items.length} side by side` : `See the ${list.items.length} closest`;
    els.cta.dataset.kind = 'compare';
  } else {
    els.status.textContent = isNarrow() ? 'Tap an island to see its vendors.' : 'Select an island to zoom in, or fill in a blank to narrow the map.';
    els.cta.textContent = 'Find a vendor by problem';
    els.cta.dataset.kind = 'open';
  }
}

// ---- Key ---------------------------------------------------------------------

function renderKey() {
  const types = atlas.types
    .map((t) => `<span class="key-item"><span class="glyph glyph-frame ${/incumbent/i.test(t.name) ? 'glyph-square' : 'glyph-dot'}"></span>${esc(t.name)} <span class="num">${t.count}</span></span>`)
    .join('');
  const lifts = atlas.lifts
    .map(
      (l) =>
        `<button type="button" class="lift-chip" data-lift="${esc(l.name)}" aria-pressed="false" title="${esc(l.gloss)}">
           <span class="swatch band-${Math.min(l.index, 4)}"></span><span class="terrain">${esc(l.terrain)}</span><span class="lift-name">${esc(l.name)}</span><span class="num">${l.count}</span>
         </button>`,
    )
    .join('');
  els.key.innerHTML = `<div class="key-types">${types}</div><div class="key-lifts"><span class="key-caption">Higher ground means a heavier lift</span>${lifts}</div>`;
}

// ---- Island index --------------------------------------------------------------

function renderIndex() {
  const fn = atlas.functions.find((f) => f.name === state.focusFn);
  if (!fn) return;
  const active = hasQuery(state.q);
  els.index.innerHTML = `
    <header class="index-head">
      <button type="button" class="quiet-link back" data-act="overview">${ICON.back}<span>All functions</span></button>
      <h2>${esc(fn.name)}</h2>
      <p>${plural(fn.vendors.length, 'vendor')} in ${plural(fn.subs.length, 'category', 'categories')}</p>
    </header>
    <div class="index-list">
      ${fn.subs
        .map(
          (s) => `
        <section class="index-sub" data-sub="${esc(s.name)}">
          <h3>${esc(s.name)}</h3>
          <ul>
            ${s.vendors
              .map(
                (v) => `
              <li class="index-item${active && !matches(v, state.q) ? ' is-dim' : ''}"><button type="button" class="index-row" data-id="${esc(v.id)}" aria-current="${v.id === state.vendorId}">
                ${markHtml(v, /incumbent/i.test(v.type) ? '' : 'mark-round')}
                <span class="row-text"><span class="row-name">${esc(v.name)}</span><span class="row-lift"><span class="swatch band-${Math.min(v.liftIndex, 4)}"></span>${esc(v.lift)}, ${esc(v.ttv.main.replace(/^Under/, 'under'))}</span></span>
              </button>${saveBtn(v, 'save-icon')}</li>`,
              )
              .join('')}
          </ul>
        </section>`,
        )
        .join('')}
    </div>
    <footer class="index-foot">
      <button type="button" class="btn btn-line" data-act="compare-fn">Compare ${esc(fn.name)} vendors</button>
    </footer>`;
}

function openFunction(fn) {
  hidePreview();
  if (state.view !== 'atlas') setView('atlas', { instant: true });
  state.focusFn = fn;
  if (state.vendorId && atlas.byId.get(state.vendorId)?.fn !== fn) closeDossierOnly();
  renderIndex();
  show(els.index);
  syncMap();
}

function closeFunction() {
  if (!state.focusFn && !state.vendorId) return syncMap();
  state.focusFn = null;
  if (state.vendorId) closeDossierOnly();
  hide(els.index);
  map.setHotSector(null, null);
  syncMap();
}

// ---- Dossier -------------------------------------------------------------------

function sourceLabel(url) {
  try {
    const u = new URL(url);
    return (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '')).replace(/-/g, '-\u200b').replace(/\//g, '/\u200b');
  } catch {
    return url;
  }
}

function proofHtml(p, lead) {
  return `
    <article class="proof${lead ? ' proof-lead' : ''}">
      <p class="proof-customer">${esc(p.customer)}</p>
      <p class="proof-outcome">${esc(p.outcome)}</p>
      <p class="proof-use">${esc(p.useCase)}</p>
      <p class="proof-source">
        ${p.attribution ? `<span class="tag">${esc(p.attribution)}</span>` : ''}
        <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(sourceLabel(p.url))}${ICON.ext}</a>
      </p>
    </article>`;
}

// A small island seen from above, with a marker on this vendor's band.
function liftGauge(v) {
  const L = atlas.lifts.length;
  const rings = atlas.lifts
    .map((l, i) => {
      const f = 1 - (i * 0.9) / L;
      return `<ellipse cx="38" cy="26" rx="${(34 * f).toFixed(1)}" ry="${(22 * f).toFixed(1)}" class="band-${Math.min(i, 4)}${i === v.liftIndex ? ' is-here' : ''}"/>`;
    })
    .join('');
  const f = 1 - ((v.liftIndex + 0.5) * 0.9) / L;
  return `<svg class="gauge" viewBox="0 0 76 52" aria-hidden="true">${rings}<circle cx="${(38 + 34 * f * 0.82).toFixed(1)}" cy="${(26 - 22 * f * 0.42).toFixed(1)}" r="3.6" class="gauge-pin"/></svg>`;
}

function ratingHtml(v) {
  const r = v.rating;
  if (r.score == null) return `<p class="rating-text">${esc(v.ratingText)}</p>`;
  return `
    <p class="rating-line"><span class="score">${r.score.toFixed(1)}</span><span class="score-of">/5</span> <span class="rating-lead">${esc(r.lead)}</span></p>
    <div class="rating-bar" aria-hidden="true"><span style="width:${(r.score / 5) * 100}%"></span></div>
    ${r.more.map((m) => `<p class="rating-more">${esc(m)}</p>`).join('')}`;
}

function renderDossier() {
  const v = atlas.byId.get(state.vendorId);
  if (!v) return;
  const lift = atlas.lifts[v.liftIndex];
  const guard = v.guardrails
    .map((g) => `<div class="guardrail"><p class="guardrail-model">Pricing model to watch: ${esc(g.model)}</p><p>${esc(g.check)}</p></div>`)
    .join('');
  els.dossier.setAttribute('aria-label', `${v.name} dossier`);
  els.dossier.innerHTML = `
    <div class="dossier-scroll" tabindex="-1" role="group" aria-labelledby="dossier-name">
      <header class="dossier-head">
        <div class="dossier-nav">
          <button type="button" class="ctl" data-act="prev" aria-label="Previous vendor in ${esc(v.fn)}" aria-keyshortcuts="ArrowLeft" title="Previous vendor (left arrow key)">${ICON.prev}</button>
          <button type="button" class="ctl" data-act="next" aria-label="Next vendor in ${esc(v.fn)}" aria-keyshortcuts="ArrowRight" title="Next vendor (right arrow key)">${ICON.next}</button>
          <button type="button" class="copy save-text" data-act="copy" aria-label="Copy link to ${esc(v.name)}"><span class="copy-icon">${ICON.link}</span><span class="copy-word">Copy link</span></button>
          <span class="sr copy-status" role="status"></span>
          ${saveBtn(v, 'save-text')}
          <button type="button" class="ctl ctl-close" data-act="close" aria-label="Close dossier">${ICON.close}</button>
        </div>
        <p class="crumbs"><button type="button" class="crumb" data-act="fn">${esc(v.fn)}</button><span aria-hidden="true">/</span><span>${esc(v.sub)}</span></p>
        <div class="dossier-title">${markHtml(v)}<h2 id="dossier-name">${esc(v.name)}</h2></div>
        <p class="dossier-meta">${esc(v.type)}${v.sizes.length ? `, built for ${esc(listAnd(v.sizes))}` : ''}.${v.url ? ` <a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">${esc(v.domain)}${ICON.ext}</a>` : ''}</p>
      </header>

      <section class="d-sec d-proof">
        <h3>Verified customer proof</h3>
        <div class="d-body">${v.proofs.map((p, i) => proofHtml(p, i === 0)).join('')}</div>
      </section>

      <section class="d-sec">
        <h3>Problem solved</h3>
        <div class="d-body"><p class="problem">${esc(v.problem)}</p></div>
      </section>

      <section class="d-sec">
        <h3>No-dev-team lift</h3>
        <div class="d-body lift-row">
          ${liftGauge(v)}
          <div>
            <p class="lift-name">${esc(v.lift)}</p>
            ${lift?.gloss ? `<p class="lift-gloss">${esc(lift.gloss)}</p>` : ''}
            <p class="ttv"><span>Time to value</span> ${esc(v.ttv.main)}</p>
            ${v.ttv.note ? `<p class="ttv-note">${esc(v.ttv.note.charAt(0).toUpperCase() + v.ttv.note.slice(1))}</p>` : ''}
          </div>
        </div>
      </section>

      <section class="d-sec">
        <h3>Public rating and maturity</h3>
        <div class="d-body">
          ${ratingHtml(v)}
          <p class="maturity">${esc(v.maturity)}</p>
        </div>
      </section>

      <section class="d-sec d-watch">
        <h3>Advisor’s watch-out</h3>
        <div class="d-body"><p>${esc(v.watchout)}</p></div>
      </section>

      <section class="d-sec">
        <h3>Pricing</h3>
        <div class="d-body"><p>${esc(v.pricing)}</p>${guard}${atlas.guardrails.length ? `<p class="d-more"><button type="button" class="quiet-link" data-act="pricing">Read the pricing guardrails briefing</button></p>` : ''}</div>
      </section>

      <footer class="dossier-foot">
        <button type="button" class="btn btn-ink" data-act="similar">Compare with similar vendors</button>
        ${state.view === 'finder' ? '<button type="button" class="btn btn-line" data-act="locate">Show on the map</button>' : ''}
      </footer>
    </div>`;
}

// While a dossier covers the page, what lies beneath leaves the tab order.
function syncScrim() {
  const on = Boolean(state.vendorId) && (state.view === 'finder' || isNarrow());
  els.scrim.hidden = !on;
  for (const el of [$('map'), $('map-bar'), els.compare]) el.inert = on;
  els.index.inert = on || indexTucked();
  for (const el of document.querySelectorAll('.masthead, .finder, .colophon')) el.inert = on && isNarrow();
}

const trackDossier = (via) => {
  const v = atlas.byId.get(state.vendorId);
  if (v) track('dossier_opened', { vendor_id: v.id, vendor: v.name, function: v.fn, via });
};

function openVendor(id, opts = {}) {
  const v = atlas.byId.get(id);
  if (!v) return;
  hidePreview();
  const swapping = Boolean(state.vendorId) && state.vendorId !== id;
  state.vendorId = id;
  renderDossier();
  if (swapping && !reduceMotion.matches) {
    els.dossier.classList.remove('is-swap');
    void els.dossier.offsetWidth;
    els.dossier.classList.add('is-swap');
  }
  show(els.dossier);
  syncScrim();
  if (state.view === 'atlas') {
    if (state.focusFn !== v.fn) {
      state.focusFn = v.fn;
      show(els.index);
    }
    renderIndex();
    syncMap();
  }
  setHash(currentHash());
  trackDossier(opts.via || state.view);
  if (opts.focus !== false) els.dossier.querySelector(opts.focus || '.dossier-scroll')?.focus({ preventScroll: true });
}

function closeDossierOnly() {
  state.vendorId = null;
  hide(els.dossier);
  syncScrim();
  setHash(currentHash());
}

function closeVendor() {
  const id = state.vendorId;
  if (!id) return;
  closeDossierOnly();
  if (state.view === 'atlas') {
    renderIndex();
    syncMap();
    if (!isNarrow()) map.focusPlace(id);
  } else {
    [...els.compare.querySelectorAll('.cmp-name')].find((b) => b.dataset.id === id)?.focus({ preventScroll: true });
  }
}

function stepVendor(dir) {
  const v = atlas.byId.get(state.vendorId);
  if (!v) return;
  const peers = atlas.functions.find((f) => f.name === v.fn).subs.flatMap((s) => s.vendors);
  const i = peers.indexOf(v);
  // Stepping redraws the dossier; keep the reader on the arrow they pressed.
  const on = document.activeElement?.closest?.('.dossier-nav [data-act="prev"], .dossier-nav [data-act="next"]');
  openVendor(peers[(i + dir + peers.length) % peers.length].id, { via: 'step', focus: on ? `[data-act="${on.dataset.act}"]` : '' });
}

// ---- Copy link -------------------------------------------------------------------

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and pages without clipboard permission.
    const back = document.activeElement;
    const box = document.createElement('textarea');
    box.value = text;
    box.setAttribute('readonly', '');
    box.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(box);
    box.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      /* reported below */
    }
    box.remove();
    back?.focus?.({ preventScroll: true });
    return ok;
  }
}

let copyTimer = 0;
async function copyLink(btn) {
  const url = `${location.href.split('#')[0]}#${encodeURIComponent(state.vendorId)}`;
  const ok = await copyText(url);
  if (!btn.isConnected) return;
  const say = ok ? 'Link copied' : 'Copy it from the address bar';
  clearTimeout(copyTimer);
  btn.classList.toggle('is-done', ok);
  btn.classList.toggle('is-stuck', !ok);
  btn.dataset.note = say;
  btn.querySelector('.copy-icon').innerHTML = ok ? ICON.check : ICON.link;
  btn.querySelector('.copy-word').textContent = ok ? say : 'Copy link';
  els.dossier.querySelector('.copy-status').textContent = say;
  copyTimer = setTimeout(() => {
    btn.classList.remove('is-done', 'is-stuck');
    btn.querySelector('.copy-icon').innerHTML = ICON.link;
    btn.querySelector('.copy-word').textContent = 'Copy link';
    const status = els.dossier.querySelector('.copy-status');
    if (status) status.textContent = '';
  }, ok ? 2000 : 4000);
}

// ---- Map sync --------------------------------------------------------------------

// Below 1500px there is not room for index, map and dossier side by side.
const indexTucked = () => Boolean(state.vendorId) && !isNarrow() && innerWidth < 1500;

function mapInsets() {
  const bar = $('map-bar');
  const r = { top: 0, right: 0, bottom: 0, left: 0 };
  if (isNarrow()) {
    r.bottom = state.focusFn ? els.index.offsetHeight : bar.offsetHeight;
  } else {
    r.bottom = bar.offsetHeight;
    if (state.focusFn && !indexTucked()) r.left = els.index.offsetWidth + 16;
    if (state.vendorId) r.right = els.dossier.offsetWidth;
  }
  return r;
}

function syncMap(opts = {}) {
  if (!map || state.view !== 'atlas') return;
  app.dataset.focus = state.focusFn ? 'island' : 'overview';
  app.dataset.dossier = state.vendorId ? 'open' : 'closed';
  map.setFocus(state.focusFn);
  map.setSelected(state.vendorId);
  const scene = state.vendorId && !isNarrow() ? { type: 'vendor', id: state.vendorId } : state.focusFn ? { type: 'island', id: state.focusFn } : { type: 'overview' };
  map.flyTo(scene, mapInsets(), opts);
}

// ---- Hover preview -----------------------------------------------------------------

function showPreview(id) {
  if (!id || !canHover.matches || map.dots || state.view !== 'atlas') return hidePreview();
  const v = atlas.byId.get(id);
  const pos = map.screenOf(id);
  if (!v || !pos) return hidePreview();
  const p = v.proofs[0];
  const pv = els.preview;
  pv.innerHTML = `
    <div class="pv-head">${markHtml(v)}<div><p class="pv-name">${esc(v.name)}</p>
    <p class="pv-sub">${esc(v.sub)}, ${esc(v.lift)}${saved.has(v.id) ? ', on your shortlist' : ''}</p></div></div>
    <p class="pv-proof"><strong>${esc(p.customer)}</strong> ${esc(p.outcome)}</p>
    <p class="pv-src">${p.attribution ? `${esc(p.attribution)}, s` : 'S'}ource at ${esc(p.domain)}${v.proofs.length > 1 ? `, plus ${v.proofs.length - 1} more proof ${v.proofs.length > 2 ? 'points' : 'point'}` : ''}</p>`;
  pv.hidden = false;
  pv.classList.remove('is-open');
  const w = pv.offsetWidth;
  const h = pv.offsetHeight;
  const sw = stage.clientWidth;
  const above = pos.y - h - 22 > 8;
  const left = Math.min(Math.max(10, pos.x - w / 2), sw - w - 10);
  pv.style.left = `${left}px`;
  pv.style.top = `${above ? pos.y - h - 20 : pos.y + 22}px`;
  pv.style.transformOrigin = `${pos.x - left}px ${above ? '100%' : '0%'}`;
  void pv.offsetWidth;
  pv.classList.add('is-open');
  map.setHot(id);
}

function hidePreview() {
  els.preview.hidden = true;
  els.preview.classList.remove('is-open');
  map?.setHot(null);
}

// ---- Side-by-side comparison --------------------------------------------------------

const CMP_ROWS = ['Customer proof', 'Problem solved', 'Lift and time to value', 'Public rating and maturity', 'Pricing', 'Advisor’s watch-out'];

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const numberWord = (n) => NUMBER_WORDS[n] || String(n);

// The switch between the sentence's matches and the saved shortlist.
function modeTabs() {
  const tab = (mode, label, extra = '') =>
    `<button type="button" class="mode-tab" data-act="mode" data-mode="${mode}" aria-pressed="${state.mode === mode}">${label}${extra}</button>`;
  return `<div class="mode" role="group" aria-label="What to compare">${tab('matches', 'Best matches')}${tab('saved', 'Your shortlist', `<span class="mode-n" data-saved-count>${saved.size}</span>`)}</div>`;
}

// One vendor as a comparison column. `rank` and `fit` belong to the matches;
// a shortlist column says which function the vendor serves instead.
function columnHtml(v, { rank = 0, fit = '', near = false } = {}) {
  const p = v.proofs[0];
  const cell = (i, inner, cls = '') => `<div class="cmp-cell ${cls}" data-label="${esc(CMP_ROWS[i])}">${inner}</div>`;
  return `
      <article class="cmp-col${near ? ' is-near' : ''}" style="view-transition-name: cmp-${esc(v.id)}">
        <header class="cmp-head">
          <div class="cmp-top">${rank ? `<span class="cmp-rank">${rank}</span>` : `<span class="cmp-fn">${esc(v.fn)}</span>`}${saveBtn(v, 'save-text')}</div>
          <div class="cmp-title">${markHtml(v)}<h3><button type="button" class="cmp-name" data-act="dossier" data-id="${esc(v.id)}">${esc(v.name)}</button></h3></div>
          <p class="cmp-sub">${esc(v.sub)}</p>
          ${fit}
        </header>
        ${cell(
          0,
          `<p class="cmp-customer">${esc(p.customer)}</p>
           <p class="cmp-outcome">${esc(p.outcome)}</p>
           <p class="proof-source">${p.attribution ? `<span class="tag">${esc(p.attribution)}</span>` : ''}<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.domain)}${ICON.ext}</a></p>
           ${v.proofs.length > 1 ? `<p class="cmp-more">Also proven at ${esc(listAnd(v.proofs.slice(1).map((x) => x.customer)))}</p>` : ''}`,
          'cmp-proof',
        )}
        ${cell(1, `<p>${esc(v.problem)}</p>`)}
        ${cell(2, `<p class="cmp-strong"><span class="swatch band-${Math.min(v.liftIndex, 4)}"></span>${esc(v.lift)}</p><p>Live in ${esc(v.ttv.main.replace(/^Under/, 'under'))}</p>`)}
        ${cell(3, `${v.rating.score != null ? `<p class="cmp-strong"><span class="score">${v.rating.score.toFixed(1)}</span><span class="score-of">/5</span> <span class="rating-lead">${esc(v.rating.lead)}</span></p>` : `<p>${esc(v.ratingText)}</p>`}<p class="cmp-quiet">${esc(v.maturity)}</p>`)}
        ${cell(4, `<p>${esc(v.pricing)}</p>`)}
        ${cell(5, `<p>${esc(v.watchout)}</p>`, 'cmp-watch')}
        <footer class="cmp-foot">
          <button type="button" class="btn btn-ink" data-act="dossier" data-id="${esc(v.id)}">Open the dossier</button>
          <button type="button" class="btn btn-line" data-act="locate" data-id="${esc(v.id)}">Show on the map</button>
        </footer>
      </article>`;
}

function gridHtml(cols, n, label) {
  return `
      <div class="compare-grid${n > 5 ? ' is-wide' : ''}" style="--cols:${n}" tabindex="0" role="group" aria-label="${esc(label)}">
        <div class="cmp-labels" aria-hidden="true"><span></span>${CMP_ROWS.map((r) => `<span>${esc(r)}</span>`).join('')}<span></span></div>
        ${cols}
      </div>`;
}

function renderCompare() {
  if (state.mode === 'saved') return renderSaved();
  const q = state.q;
  if (!hasQuery(q)) {
    els.compare.innerHTML = `
      <div class="compare-empty">
        ${modeTabs()}
        <h2>Start with the function you run</h2>
        <p>Pick one below, or fill in any blank above. You will get the three to five strongest options side by side, each with its customer proof and its watch-out.</p>
        <div class="fn-grid">
          ${atlas.functions
            .map(
              (f) => `
            <button type="button" class="fn-card" data-fn="${esc(f.name)}">
              <span class="fn-name">${esc(f.name)}</span>
              <span class="fn-subs">${esc(listAnd(f.subs.map((s) => s.name)))}</span>
              <span class="fn-count">${plural(f.vendors.length, 'vendor')}</span>
            </button>`,
            )
            .join('')}
        </div>
      </div>`;
    return;
  }

  const { items, strictCount } = list;
  const n = items.length;
  let heading;
  let note = '';
  if (strictCount === 0) {
    heading = `No vendor matches every blank. These ${n} come closest.`;
    note = 'Each card says where it departs from what you asked for.';
  } else if (strictCount < n) {
    heading = `${plural(strictCount, 'exact match', 'exact matches')}, plus the ${n - strictCount} closest alternatives`;
    note = 'Alternatives say where they depart from what you asked for.';
  } else {
    heading = `The ${n} strongest matches, best first`;
    if (strictCount > n) note = `${strictCount} vendors match every blank. These ${n} carry the strongest public ratings.`;
  }

  const cols = items
    .map((it, i) =>
      columnHtml(it.vendor, {
        rank: i + 1,
        near: !it.strict,
        fit: it.strict
          ? '<p class="fit fit-yes">Matches every blank</p>'
          : it.notes.map((t) => `<p class="fit fit-near">${esc(t)}</p>`).join('') || '<p class="fit fit-near">Closest alternative</p>',
      }),
    )
    .join('');

  els.compare.innerHTML = `
    <div class="compare-inner">
      ${modeTabs()}
      <header class="compare-head">
        <h2>${esc(heading)}</h2>
        ${note ? `<p>${esc(note)}</p>` : ''}
      </header>
      ${gridHtml(cols, n, `${n} vendors compared`)}
    </div>`;
}

// The one advisory line, shown under the shortlist and the pricing briefing.
const adviceHtml = (placement) =>
  `<p class="advice">Evaluating 2–3 of these for your team? <a href="https://liatbenzur.com/contact-lbz-advisory/" target="_blank" rel="noopener" data-cta="${placement}">Book a <span class="keep">30-minute</span> vendor-selection sanity check <span aria-hidden="true">→</span></a></p>`;

// ---- Export the shortlist ------------------------------------------------------------

// Chrome, Safari and Firefox all offer "Save as PDF" from the print dialog.
function exportBrief() {
  const ids = saved.ids();
  if (!ids.length) return;
  track('shortlist_exported', { count: ids.length, vendor_ids: ids });
  window.print();
}

// Printing from the shortlist, by button or by keyboard, prints the brief.
function wirePrint() {
  let title = '';
  addEventListener('beforeprint', () => {
    const brief = state.view === 'finder' && state.mode === 'saved' && saved.size > 0;
    document.documentElement.classList.toggle('print-brief', brief);
    if (!brief || title) return;
    title = document.title;
    document.title = 'Executive AI Vendor Shortlist'; // the suggested PDF file name
  });
  addEventListener('afterprint', () => {
    if (title) document.title = title;
    title = '';
  });
}

// The shortlist, side by side: where a field of saved vendors gets narrowed
// to the three to five finalists worth a meeting.
function renderSaved() {
  const vs = saved.ids().map((id) => atlas.byId.get(id));
  const n = vs.length;
  els.printSheet.innerHTML = n ? briefHtml(vs, atlas.meta) : '';
  const undo = lastCleared ? `<button type="button" class="quiet-link" data-act="undo-clear">Undo, and restore ${plural(lastCleared.length, 'vendor')}</button>` : '';

  if (!n) {
    els.compare.innerHTML = `
      <div class="compare-inner saved-view">
        ${modeTabs()}
        <header class="saved-head">
          <h2>Your shortlist is empty</h2>
          <p>${lastCleared ? 'Shortlist cleared.' : 'Mark any vendor with the bookmark on its card or dossier. It is kept in this browser, ready to compare when the meeting starts.'}</p>
          <p class="saved-acts">
            ${undo}
            <button type="button" class="btn btn-ink" data-act="mode" data-mode="matches">Find vendors by problem</button>
            <button type="button" class="btn btn-line" data-act="go-map">Browse the map</button>
          </p>
        </header>
      </div>`;
    return;
  }

  let heading;
  let note;
  if (n < 3) {
    heading = `${numberWord(n)} ${n === 1 ? 'vendor' : 'vendors'} on your shortlist`;
    note = `Add ${n === 1 ? 'two' : 'one'} more for a full slate. Three to five finalists make a decision meeting.`;
  } else if (n <= 5) {
    heading = `${numberWord(n)} finalists, side by side`;
    note = 'A full slate. Remove a vendor with its bookmark to narrow the field further.';
  } else {
    heading = `${numberWord(n)} vendors on your shortlist`;
    note = `Remove ${numberWord(n - 5).toLowerCase()} to get down to five finalists. Scroll sideways to see them all.`;
  }
  const fns = new Set(vs.map((v) => v.fn)).size;

  els.compare.innerHTML = `
    <div class="compare-inner saved-view">
      ${modeTabs()}
      <header class="saved-head">
        <h2>${esc(heading)}</h2>
        <p>${esc(note)}</p>
        <p class="saved-acts">
          <button type="button" class="btn btn-ink" data-act="export">Export Brief (PDF / Print)</button>
          <span class="saved-meta">Across ${plural(fns, 'function')}, saved in this browser.</span>
          <button type="button" class="quiet-link" data-act="clear">Clear the shortlist</button>
        </p>
      </header>
      ${gridHtml(vs.map((v) => columnHtml(v)).join(''), n, `${n} shortlisted vendors compared`)}
      ${adviceHtml('shortlist')}
    </div>`;
}

// ---- About -----------------------------------------------------------------------------

function renderAbout() {
  const m = atlas.meta;
  $('about-inner').innerHTML = `
    <header class="about-head">
      <button type="button" class="ctl ctl-close" data-act="about-close" aria-label="Close">${ICON.close}</button>
      <h2 id="about-title">How vendors are verified</h2>
      <p class="about-edition">${esc([m.edition, m.updated ? `updated ${m.updated}` : ''].filter(Boolean).join(', '))}</p>
    </header>
    ${m.subtitle ? `<p class="about-sub">${esc(m.subtitle)}</p>` : ''}
    ${m.method ? `<p>${esc(m.method)}</p>` : ''}
    <p class="about-count">${atlas.vendors.length} vendors, ${atlas.proofCount} sourced customer proof points, ${atlas.functions.length} functions.${atlas.skipped.length ? ` ${plural(atlas.skipped.length, 'row')} in the data had no sourced proof point and ${atlas.skipped.length === 1 ? 'is' : 'are'} left off the map: ${esc(atlas.skipped.join(', '))}.` : ''}</p>
    <h3>How to read the map</h3>
    <p>Each island is a business function and each sector of an island is a sub-category. Vendors sit higher up the island the more work they take to adopt.</p>
    <ul class="about-lifts">
      ${atlas.lifts.map((l) => `<li><span class="swatch band-${Math.min(l.index, 4)}"></span><span><strong>${esc(l.terrain)}: ${esc(l.name)}.</strong> ${esc(l.gloss)}${l.typical ? ` Live in ${esc(l.typical)} across this atlas.` : ''}</span></li>`).join('')}
    </ul>
    ${
      atlas.guardrails.length
        ? `<h3>Pricing guardrails</h3>
           <p>${numberWord(atlas.guardrails.length)} commercial models turn up across these vendors, each with its own trap. <button type="button" class="quiet-link" data-act="about-pricing">Read the pricing guardrails briefing</button></p>`
        : ''
    }`;
}

// ---- Pricing guardrails briefing --------------------------------------------------------------

function renderPricing() {
  const gs = atlas.guardrails;
  const m = atlas.meta;
  $('pricing-open').hidden = !gs.length;
  $('pricing-inner').innerHTML = `
    <header class="brief-head">
      <button type="button" class="ctl ctl-close" data-act="pricing-close" aria-label="Close">${ICON.close}</button>
      <p class="brief-edition">${esc(m.edition)}</p>
      <h2 id="pricing-title">Pricing guardrails</h2>
      <p class="brief-deck">${numberWord(gs.length)} commercial ${gs.length === 1 ? 'model' : 'models'} you will be quoted across this atlas: why each one appeals, and the check to settle before you sign.</p>
    </header>
    <ol class="brief-list">
      ${gs
        .map(
          (g, i) => `
        <li class="brief-item">
          <span class="brief-n" aria-hidden="true">${i + 1}</span>
          <h3>${esc(g.model)}</h3>
          <dl>
            <div class="brief-benefit"><dt>Primary benefit</dt><dd>${esc(g.benefit)}</dd></div>
            <div class="brief-check"><dt>Advisor check</dt><dd>${esc(g.check)}</dd></div>
          </dl>
          ${
            g.members.length
              ? `<p class="brief-who-label">Representative vendors</p>
                 <ul class="brief-who">
                   ${g.members
                     .map((x) =>
                       x.vendor
                         ? `<li><button type="button" class="who-chip" data-act="pricing-vendor" data-id="${esc(x.vendor.id)}">${markHtml(x.vendor)}<span>${esc(x.name)}</span></button></li>`
                         : `<li><span class="who-chip is-plain">${esc(x.name)}</span></li>`,
                     )
                     .join('')}
                 </ul>`
              : ''
          }
        </li>`,
        )
        .join('')}
    </ol>
    <p class="brief-foot">Each vendor’s own pricing model is on its dossier. Quotes move every quarter, so treat these as questions to put in writing, not as price lists.</p>
    ${adviceHtml('pricing_guardrails')}`;
}

function openPricing() {
  if (els.pricing.open || !atlas.guardrails.length) return;
  closeMenu();
  if (els.about.open) els.about.close();
  els.pricing.showModal();
  els.pricing.scrollTop = 0;
  setHash('pricing');
}

// ---- Events ------------------------------------------------------------------------------

function wire() {
  for (const t of document.querySelectorAll('.view-tab'))
    t.addEventListener('click', () => {
      if (t.dataset.view === 'finder' && state.view === 'finder') return setMode('matches');
      if (state.view !== t.dataset.view) setView(t.dataset.view, { mode: 'matches' });
    });

  els.sentence.addEventListener('click', (e) => {
    const b = e.target.closest('.blank');
    if (!b) return;
    if (menuSlot === b.dataset.slot) closeMenu();
    else {
      closeMenu();
      openMenu(b);
    }
  });
  els.sentence.addEventListener('keydown', (e) => {
    const b = e.target.closest('.blank');
    if (b && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown')) {
      e.preventDefault();
      b.click();
    }
  });
  els.menu.addEventListener('click', (e) => {
    const o = e.target.closest('.menu-option');
    if (!o) return;
    const opt = els.menu.options_[Number(o.dataset.i)];
    const slot = menuSlot;
    closeMenu();
    setQuery(opt.patch);
    els.sentence.querySelector(`[data-slot="${slot}"]`)?.focus();
  });
  els.menu.addEventListener('keydown', (e) => {
    const opts = [...els.menu.querySelectorAll('.menu-option')];
    const i = opts.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      opts[(i + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      opts[e.key === 'Home' ? 0 : opts.length - 1]?.focus();
    } else if (e.key === 'Tab') closeMenu();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!els.menu.hidden && !e.target.closest('.menu') && !e.target.closest('.blank')) closeMenu();
  });
  addEventListener('resize', () => closeMenu());

  els.cta.addEventListener('click', () => setView(els.cta.dataset.kind === 'map' ? 'atlas' : 'finder', { mode: 'matches' }));
  els.savedOpen.addEventListener('click', () => setMode('saved'));
  // Every bookmark on the page, wherever it was drawn.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act="save"]');
    if (b) toggleSaved(b.dataset.id);
    const cta = e.target.closest('[data-cta]');
    if (cta) track('advisory_cta_clicked', { placement: cta.dataset.cta });
  });
  wirePrint();
  els.reset.addEventListener('click', () => {
    const hadFn = Boolean(state.q.fn);
    Object.assign(state.q, emptyQuery());
    const run = () => applyQuery({ fly: true, fnChanged: hadFn });
    if (state.view === 'finder') withTransition(run);
    else run();
  });

  els.key.addEventListener('click', (e) => {
    const chip = e.target.closest('.lift-chip');
    if (chip) setQuery({ lift: state.q.lift === chip.dataset.lift ? '' : chip.dataset.lift });
  });

  $('zoom-in').addEventListener('click', () => map.step(1));
  $('zoom-out').addEventListener('click', () => map.step(-1));
  $('zoom-home').addEventListener('click', () => closeFunction());

  els.index.addEventListener('click', (e) => {
    const row = e.target.closest('.index-row');
    if (row) return openVendor(row.dataset.id);
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'overview') closeFunction();
    if (act === 'compare-fn') {
      Object.assign(state.q, { fn: state.focusFn, sub: state.q.fn === state.focusFn ? state.q.sub : '' });
      applyQuery({ fly: false });
      setView('finder', { mode: 'matches' });
    }
  });
  els.index.addEventListener('pointerover', (e) => {
    if (!canHover.matches) return;
    const row = e.target.closest('.index-row');
    const sub = e.target.closest('.index-sub');
    map.setHotSector(state.focusFn, sub ? sub.dataset.sub : null);
    if (row) showPreview(row.dataset.id);
    else hidePreview();
  });
  els.index.addEventListener('pointerleave', () => {
    map.setHotSector(null, null);
    hidePreview();
  });

  els.dossier.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    const v = atlas.byId.get(state.vendorId);
    if (!act || !v) return;
    if (act === 'close') closeVendor();
    if (act === 'prev') stepVendor(-1);
    if (act === 'next') stepVendor(1);
    if (act === 'fn') {
      closeDossierOnly();
      openFunction(v.fn);
    }
    if (act === 'locate') {
      const id = v.id;
      closeDossierOnly();
      setView('atlas', { instant: true });
      openVendor(id);
    }
    if (act === 'similar') {
      closeDossierOnly();
      Object.assign(state.q, { fn: v.fn, sub: v.sub, lift: '', size: '' });
      applyQuery({ fly: false });
      if (state.view !== 'finder') setView('finder', { mode: 'matches' });
      else setMode('matches');
    }
    if (act === 'pricing') openPricing();
    if (act === 'copy') copyLink(e.target.closest('.copy'));
  });
  els.scrim.addEventListener('click', () => closeVendor());

  els.compare.addEventListener('click', (e) => {
    const fnCard = e.target.closest('.fn-card');
    if (fnCard) return setQuery({ fn: fnCard.dataset.fn, sub: '' });
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'mode') setMode(b.dataset.mode);
    if (b.dataset.act === 'go-map') setView('atlas');
    if (b.dataset.act === 'export') exportBrief();
    if (b.dataset.act === 'clear') {
      lastCleared = saved.ids();
      saved.replace([]);
    }
    if (b.dataset.act === 'undo-clear' && lastCleared) {
      const back = lastCleared;
      lastCleared = null;
      saved.replace(back);
    }
    if (b.dataset.act === 'dossier') openVendor(b.dataset.id);
    if (b.dataset.act === 'locate') {
      setView('atlas', { instant: true });
      openVendor(b.dataset.id);
    }
  });
  // Left and right arrows page through the comparison when it scrolls sideways.
  els.compare.addEventListener('keydown', (e) => {
    const grid = e.target.closest('.compare-grid');
    if (!grid || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') || grid.scrollWidth <= grid.clientWidth) return;
    e.preventDefault();
    grid.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * grid.clientWidth * 0.86, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  });

  $('about-open').addEventListener('click', () => els.about.showModal());
  els.about.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="about-pricing"]')) return openPricing();
    if (e.target === els.about || e.target.closest('[data-act="about-close"]')) els.about.close();
  });

  $('pricing-open').addEventListener('click', openPricing);
  els.pricing.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-act="pricing-vendor"]');
    if (chip) {
      els.pricing.close();
      return openVendor(chip.dataset.id);
    }
    if (e.target === els.pricing || e.target.closest('[data-act="pricing-close"]')) els.pricing.close();
  });
  els.pricing.addEventListener('close', () => setHash(currentHash()));

  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || els.about.open || els.pricing.open) return;
    if (!els.menu.hidden) return closeMenu(true);
    if (state.vendorId) return closeVendor();
    if (state.focusFn && state.view === 'atlas') return closeFunction();
  });

  // Left and right arrows turn the pages of an open dossier.
  addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (!state.vendorId || e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (els.about.open || els.pricing.open || !els.menu.hidden) return;
    e.preventDefault();
    stepVendor(e.key === 'ArrowRight' ? 1 : -1);
  });

  addEventListener('hashchange', () => {
    const h = location.hash.slice(1);
    if (atlas.byId.has(h)) {
      if (h !== state.vendorId) openVendor(h);
    } else if (h === 'finder') {
      setMode('matches');
    } else if (h === 'shortlist') {
      setMode('saved');
    } else if (h === 'pricing') {
      openPricing();
    } else if (!h) {
      if (state.vendorId) closeVendor();
      if (state.view !== 'atlas') setView('atlas');
    }
  });

  new ResizeObserver(() => {
    syncScrim();
    if (state.view === 'atlas') syncMap({ instant: true });
  }).observe(stage);
}

window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
