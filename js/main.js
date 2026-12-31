import { loadAtlas, emptyQuery, hasQuery, matches, shortlist, mixedMeasures, questionsFor, sharedProblem, solves } from './data.js';
import { createMap } from './map.js';
import { markHtml, watchMarks } from './marks.js';
import { createShortlist } from './shortlist.js';
import { briefHtml } from './brief.js';
import { basis, yearly } from './listprice.js';
import { boardHtml, boardSheetHtml } from './board.js';
import { ANY_CONTRACT, BEYOND_PRICE, examines, LEAVE_WITH, nextSteps, WHO, WHO_FULL } from './invite.js';
import { differences, gaps, problemNotes } from './insight.js';
import { contactUrl, NAMES_IN_LINK } from './contact.js';
import { calculatorHtml, readEstimate, wireCalculator } from './calculator.js';
import { track, watchAdvisory, sharedLink, filterDetail } from './analytics.js';
import { attachComparison } from './comparison.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const listAnd = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const numberWord = (n) => NUMBER_WORDS[n] || String(n);
const time = (v) => v.ttv.main.replace(/^(Under|About)/, (w) => w.toLowerCase());

const app = $('app');
const stage = $('stage');
const els = {
  filters: $('filters'),
  status: $('finder-status'),
  cta: $('finder-cta'),
  reset: $('finder-reset'),
  legend: $('legend'),
  sheet: $('sheet'),
  index: $('index'),
  compare: $('compare'),
  dossier: $('dossier'),
  scrim: $('scrim'),
  preview: $('preview'),
  about: $('about'),
  pricing: $('pricing'),
  savedOpen: $('saved-open'),
  savedN: $('saved-n'),
  printSheet: $('print-sheet'),
};

const ICON = {
  ext: '<svg class="i-ext" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5h5v5M9.2 2.8 3 9"/></svg>',
  close: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15"/></svg>',
  prev: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 4.5 6.5 10l5.5 5.5"/></svg>',
  next: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 4.5 13.5 10 8 15.5"/></svg>',
  back: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M9 5 4 10l5 5M4.5 10H16"/></svg>',
  link: '<svg class="i-link" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2.2-2.2a2.6 2.6 0 0 0-3.7-3.7l-.9.9M9.2 6.8a2.6 2.6 0 0 0-3.7 0L3.3 9a2.6 2.6 0 0 0 3.7 3.7l.9-.9"/></svg>',
  check: '<svg class="i-link" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 8.6 6.6 12l6.2-7.4"/></svg>',
  mark: '<svg class="i-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5h8v11.2l-4-2.9-4 2.9z"/></svg>',
};

// view: the map ('atlas') or the finder. mode: what the finder shows, the
// 'matches' for the answers above it or the 'saved' shortlist. shared: vendor
// ids from a colleague's link, shown without touching the reader's own list.
const state = { view: 'atlas', mode: 'matches', focusFn: null, vendorId: null, placeId: null, shared: null, q: emptyQuery() };
let atlas;
let map;
let saved;
let lastCleared = null;
// A saved comparison counts only after a recorded problem or profile action, and
// nothing from before consent counts.
let activated = false;
function activate(event, props) {
  if (!track(event, props)) return;
  activated = true;
  track('experience_start');
}
let list = { items: [], total: 0, relax: [] };
let opener = null;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canHover = matchMedia('(hover: hover)');
const isNarrow = () => innerWidth < 768;

function show(el) {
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
  else setTimeout(done, 280);
}
const scrollToTool = () => $('tool').scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });

// ---- Boot ------------------------------------------------------------------

async function start(restored = {}) {
  restored = restored || {};
  try {
    atlas = await loadAtlas();
  } catch (err) {
    console.error(err);
    dispatchEvent(new Event('atlas:failed')); // index.html shows the way out
    return;
  }

  $('deck').textContent = `${atlas.vendors.length} vendors · ${atlas.proofCount} customer examples · Updated ${atlas.meta.updated}`;
  saved = createShortlist((id) => atlas.byId.has(id));
  watchMarks();
  map = createMap($('map'), atlas, {
    island: (fn) => openFunction(fn),
    vendor: (id) => openVendor(id),
    hover: (id) => showPreview(id),
    leaveFocus: () => closeFunction(),
  });

  renderFilters();
  renderLegend();
  renderAbout();
  renderPricing();
  wireCalculator($('pricing-inner'), () => track('calculator_used'), () => track('calculator_invalid'), calc);
  wire();
  watchAdvisory(document);
  saved.onChange(refreshSaved);
  refreshSaved();

  // A link wins over remembered state. With neither, the page opens on the finder.
  if (restored.q) Object.assign(state.q, sanitizeQuery(restored.q));
  const route = readHash();
  if (route) applyRoute(route);
  else state.view = restored.view || 'finder';
  if (route?.pricing) state.view = 'finder'; // what's behind the panel once it closes
  if (route?.vendor) state.vendorId = route.vendor;
  if (state.q.fn && state.view === 'atlas') state.focusFn = state.q.fn;

  // A deep link shows a result immediately. Opening it alone is not engagement.
  setView(state.view, { mode: state.mode });
  const entry = () => track('atlas_entry', { mode: state.view === 'atlas' ? 'map' : 'finder' });
  entry();
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) { activated = false; entry(); }
  });
  window.addEventListener('lbz:consent', () => {
    if (window.LBZ?.health?.().state !== 'active') activated = false;
    entry();
  });
  if (state.vendorId) openVendor(state.vendorId, { via: 'link', focus: false });
  map.resize();
  syncMap({ instant: true });
  if (!state.focusFn && state.view === 'atlas') map.intro();
  // A shared link opens on what was shared, not on the introduction.
  if (route?.shared || route?.q) $('tool').scrollIntoView({ block: 'start' });
  app.dataset.ready = 'true';
  if (route?.pricing) openPricing('link', route.buying, Boolean(route.board));

  window.claude?.hot?.snapshot?.(() => ({ view: state.view, q: state.q }));
  document.fonts?.addEventListener?.('loadingdone', () => map.refit());
  await document.fonts?.ready;
  map.refit();
}

function sanitizeQuery(q) {
  const out = emptyQuery();
  if (atlas.functions.some((f) => f.name === q.fn)) out.fn = q.fn;
  if (atlas.subs.some((s) => s.name === q.sub && (!out.fn || s.fn === out.fn))) out.sub = q.sub;
  if (atlas.lifts.some((l) => l.name === q.lift)) out.lift = q.lift;
  if (atlas.sizes.includes(q.size)) out.size = q.size;
  if (atlas.software.some((s) => s.name === q.own)) out.own = q.own;
  return out;
}

// ---- Links into the page -------------------------------------------------------
// #<vendor-id>  #finder  #find=<problem>  #compare  #shortlist  #shortlist=<id>,<id>  #pricing  #pricing=<problem>

function readHash() {
  let h = location.hash.slice(1);
  try {
    h = decodeURIComponent(h);
  } catch {
    /* use it as it is */
  }
  if (atlas.byId.has(h)) return { vendor: h };
  if (h === 'map') return { view: 'atlas' };
  if (h === 'finder') return { view: 'finder', mode: 'matches' };
  if (h === 'compare') return { view: 'finder', mode: 'choose' };
  if (h === 'shortlist') return { view: 'finder', mode: 'saved' };
  if (h === 'pricing') return { pricing: true };
  if (h === 'board') return { pricing: true, board: true };
  if (h.startsWith('board=')) return { pricing: true, board: true, buying: atlas.subs.find((x) => x.slug === h.slice(6))?.name };
  if (h.startsWith('pricing=')) return { pricing: true, buying: atlas.subs.find((x) => x.slug === h.slice(8))?.name };
  if (h.startsWith('find=')) {
    const s = atlas.subs.find((x) => x.slug === h.slice(5));
    return s ? { view: 'finder', mode: 'matches', q: { fn: s.fn, sub: s.name } } : { view: 'finder', mode: 'matches' };
  }
  if (h.startsWith('shortlist=')) {
    const ids = [...new Set(h.slice(10).split(','))].filter((id) => atlas.byId.has(id));
    return { view: 'finder', mode: 'saved', shared: ids.length ? ids : null };
  }
  return null;
}

function applyRoute(r) {
  if (r.view) state.view = r.view;
  if (r.mode) state.mode = r.mode;
  if (r.q) Object.assign(state.q, emptyQuery(), r.q);
  state.shared = r.shared || null;
}

function currentHash() {
  if (els.pricing.open) return (forBoard ? 'board' : 'pricing') + (buyingOf(buying) ? `=${buyingOf(buying).slug}` : '');
  if (state.vendorId) return state.vendorId;
  if (state.view !== 'finder') return 'map';
  if (state.mode === 'choose') return 'compare';
  if (state.mode === 'saved') return state.shared ? `shortlist=${state.shared.join(',')}` : 'shortlist';
  const s = atlas.subs.find((x) => x.name === state.q.sub);
  return s ? `find=${s.slug}` : 'finder';
}

function syncHash() {
  const h = currentHash();
  try {
    history.replaceState(null, '', h ? `#${h}` : location.pathname + location.search);
  } catch {
    /* a sandboxed frame may refuse; the page still works */
  }
}

// ---- Views -------------------------------------------------------------------

const currentMode = () => state.view === 'atlas' ? 'map' : state.mode === 'saved' ? 'shortlist' : 'finder';

function setView(view, { mode = state.mode } = {}) {
  const prev = currentMode();
  state.view = view;
  state.mode = view === 'finder' ? mode : 'matches';
  if (state.mode !== 'saved') state.shared = null;
  if (prev !== currentMode() && app.dataset.ready === 'true') track('view_selected', { mode: currentMode() });
  app.dataset.view = view;
  app.dataset.mode = state.mode;
  const savedView = view === 'finder' && state.mode === 'saved';
  $('tab-atlas').setAttribute('aria-pressed', String(view === 'atlas'));
  const choosing = view === 'finder' && state.mode === 'choose';
  $('tab-finder').setAttribute('aria-pressed', String(view === 'finder' && !savedView && !choosing));
  els.savedOpen.setAttribute('aria-pressed', String(savedView));
  els.sheet.hidden = view !== 'atlas';
  els.compare.hidden = view !== 'finder';
  if (els.compare.hidden) {
    stopCompare?.();
    stopCompare = null;
  }
  els.filters.hidden = savedView || choosing;
  $('filter-foot').hidden = savedView || choosing;
  hidePreview();
  map.pause(view !== 'atlas');
  applyQuery();
  if (view === 'atlas') {
    if (state.q.fn) state.focusFn = state.q.fn;
    syncIndex();
    syncMap({ instant: true });
  }
  syncHash();
}

// ---- Shortlist ------------------------------------------------------------------

const saveLabel = (v, on) => (on ? `Shortlisted: ${v.name}` : `Shortlist ${v.name}`);
const saveTip = (on) => (on ? 'Remove from my shortlist' : 'Add to my shortlist');

function saveBtn(v, cls = '') {
  const on = saved.has(v.id);
  return `<button type="button" class="save ${cls}" data-act="save" data-id="${esc(v.id)}" aria-pressed="${on}" aria-label="${esc(saveLabel(v, on))}" title="${saveTip(on)}">${ICON.mark}<span class="save-word">${on ? 'Shortlisted' : 'Shortlist'}</span></button>`;
}

// Bring every bookmark, the count and the map flags in line with the store,
// without redrawing panels the reader may be scrolled into.
function refreshSaved() {
  const ids = saved.ids();
  for (const b of document.querySelectorAll('.save[data-id]')) {
    const v = atlas.byId.get(b.dataset.id);
    const on = saved.has(b.dataset.id);
    if (!v || b.getAttribute('aria-pressed') === String(on)) continue;
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', saveLabel(v, on));
    b.title = saveTip(on);
    b.querySelector('.save-word').textContent = on ? 'Shortlisted' : 'Shortlist';
  }
  els.savedN.textContent = String(ids.length);
  els.savedOpen.dataset.count = String(ids.length);
  els.savedOpen.setAttribute('aria-label', `My shortlist ${ids.length}. Compare them side by side`);
  map?.setSaved(ids);
  if (state.view === 'finder' && state.mode === 'saved') renderCompare();
  if (state.view === 'finder' && state.mode === 'choose') syncChooser();
}

function toggleSaved(id) {
  if (!atlas.byId.has(id)) return;
  lastCleared = null;
  const added = saved.toggle(id);
  track('shortlist_changed', { count: saved.size, action: added ? 'add' : 'remove' });
}

function replaceSaved(ids, action) {
  const before = saved.size;
  saved.replace(ids);
  if (saved.size !== before) track('shortlist_changed', { count: saved.size, action });
}

// ---- Filters -------------------------------------------------------------------

const countWith = (patch) => atlas.vendors.filter((v) => matches(v, { ...state.q, ...patch })).length;
const goalOf = (sub) => atlas.subs.find((s) => s.name === sub)?.goal || sub;

function renderFilters() {
  const q = state.q;
  const opt = (value, label, on) => `<option value="${esc(value)}"${on ? ' selected' : ''}>${esc(label)}</option>`;
  const set = (slot, inner) => (els.filters.querySelector(`[data-slot="${slot}"]`).innerHTML = inner);
  set('fn', opt('', 'Any department', !q.fn) + atlas.functions.map((f) => opt(f.name, f.name, q.fn === f.name)).join(''));
  const subs = (f) => f.subs.map((s) => opt(s.name, s.goal, q.sub === s.name)).join('');
  const fns = atlas.functions.filter((f) => !q.fn || f.name === q.fn);
  set('sub', opt('', 'Choose a problem', !q.sub) + (fns.length === 1 ? subs(fns[0]) : fns.map((f) => `<optgroup label="${esc(f.name)}">${subs(f)}</optgroup>`).join('')));
  $('problem-value').textContent = q.sub ? goalOf(q.sub) : 'Choose a problem';
  set('lift', opt('', 'Any effort', !q.lift) + atlas.lifts.map((l) => opt(l.name, l.name, q.lift === l.name)).join(''));
  set('size', opt('', 'Any size', !q.size) + atlas.sizes.map((s) => opt(s, s === 'SMB' ? 'Small business' : s, q.size === s)).join(''));
  set('own', opt('', 'None selected', !q.own) + atlas.software.map((s) => opt(s.name, s.name, q.own === s.name)).join(''));
}

function setQuery(patch) {
  const previous = { ...state.q };
  const before = state.q.fn;
  Object.assign(state.q, patch);
  // A problem belongs to one department, so choosing it settles both.
  const s = atlas.subs.find((x) => x.name === state.q.sub);
  if (s && patch.sub) state.q.fn = s.fn;
  if (s && 'fn' in patch && state.q.fn !== s.fn) state.q.sub = '';
  const keys = Object.keys(patch);
  const key = keys.length > 1 && keys.every((k) => !patch[k]) ? 'reset' : keys[0];
  if (keys.some((k) => previous[k] !== state.q[k])) {
    const detail = filterDetail(key, state.q[key], s);
    const matches = countWith({});
    track('filter_applied', { ...detail, match_count: matches });
    if (key === 'sub' && state.q.sub) activate('problem_selected', { problem: detail.value });
    if (!matches) track('zero_results', { filter: detail.filter });
  }
  applyQuery();
  if (state.view === 'atlas' && before !== state.q.fn) {
    if (state.q.fn) openFunction(state.q.fn);
    else closeFunction();
  }
  syncHash();
}

function applyQuery() {
  const q = state.q;
  renderFilters();
  list = shortlist(atlas, q);
  const ranks = new Map();
  if (q.sub) list.items.forEach((v, i) => ranks.set(v.id, i + 1));
  map.setFilter((v) => matches(v, q), ranks, q.lift, q.fn);
  renderStatus();
  if (state.focusFn) renderIndex();
  if (state.view === 'finder') renderCompare();
}

function renderStatus() {
  const q = state.q;
  const n = countWith({});
  const active = hasQuery(q) || Boolean(q.own);
  els.reset.hidden = !active;
  els.cta.hidden = true;
  if (!hasQuery(q)) els.status.textContent = '';
  else els.status.textContent = n ? `${n} of ${atlas.vendors.length} vendors ${n === 1 ? 'meets' : 'meet'} all of that.` : 'No vendor in this edition meets all of that.';
  if (state.view === 'atlas' && (q.sub || q.fn)) {
    els.cta.hidden = false;
    els.cta.textContent = q.sub ? (n > 1 ? `Compare ${n > 4 ? 'the top 4' : `these ${n}`} side by side` : 'See the details') : 'Find my shortlist';
  }
}

// ---- Map key -------------------------------------------------------------------

function renderLegend() {
  els.legend.innerHTML = `
    <p><span class="legend-ask">Select a department to see its vendors. </span>Vendors near the shore are easier to adopt. Those higher up usually need more integration and technical support.</p>
    <ul>${atlas.lifts.map((l) => `<li><span class="swatch band-${Math.min(l.index, 4)}"></span>${esc(l.name)}</li>`).join('')}</ul>`;
}

// ---- Department list --------------------------------------------------------------

function renderIndex() {
  const fn = atlas.functions.find((f) => f.name === state.focusFn);
  if (!fn) return;
  const active = hasQuery(state.q);
  els.index.innerHTML = `
    <header class="index-head">
      <button type="button" class="link" data-act="overview">${ICON.back}<span>All departments</span></button>
      <h2>${esc(fn.name)}</h2>
    </header>
    <div class="index-list" tabindex="0" role="group" aria-label="${esc(fn.name)} vendors">
      ${fn.subs
        .map(
          (s) => `
        <section class="index-sub" data-sub="${esc(s.name)}">
          <h3>${esc(s.goal)}</h3>
          <ul>
            ${s.vendors
              .map(
                (v) => `
            <li class="index-item${active && !matches(v, state.q) ? ' is-dim' : ''}"><button type="button" class="index-row" data-id="${esc(v.id)}">
              ${markHtml(v)}
              <span class="row-text"><span class="row-name">${esc(v.name)}</span><span class="row-lift">${esc(v.lift)}, ${esc(time(v))}</span></span>
            </button>${saveBtn(v, 'save-icon')}</li>`,
              )
              .join('')}
          </ul>
        </section>`,
        )
        .join('')}
    </div>`;
}

function syncIndex() {
  if (!state.focusFn) return hide(els.index);
  renderIndex();
  show(els.index);
}

function openFunction(fn) {
  hidePreview();
  state.focusFn = fn;
  state.placeId = null;
  syncIndex();
  syncMap();
}

function closeFunction() {
  state.focusFn = null;
  state.placeId = null;
  hide(els.index);
  map.setHotSector(null, null);
  syncMap();
}

// ---- Vendor profile ---------------------------------------------------------------

function sourceLabel(url) {
  try {
    const u = new URL(url);
    return (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '')).replace(/-/g, '-\u200b').replace(/\//g, '/\u200b');
  } catch {
    return url;
  }
}

const extLink = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}${ICON.ext}</a>`;

function proofHtml(p) {
  return `
    <article class="proof">
      <p class="proof-customer">${esc(p.customer)}</p>
      <p class="proof-outcome">${esc(p.outcome)}</p>
      <p class="proof-use">${esc(p.useCase)}</p>
      <p class="proof-source">${p.attribution ? `<span class="tag">${esc(p.attribution)}</span>` : ''}${extLink(p.url, sourceLabel(p.url))}</p>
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

const ratingHtml = (v) =>
  v.rating.score == null
    ? `<p>${esc(v.ratingText)}</p>`
    : `<p><strong class="score">${v.rating.score.toFixed(1)}</strong> out of 5 ${esc(v.rating.lead)}</p>${v.rating.more.map((m) => `<p class="note">${esc(m)}</p>`).join('')}`;

// The buying notes for a vendor's problem. Only approved notes show, unless a
// private review copy sets show_drafts in guidance.json; there they are tagged.
function notesFor(v) {
  const n = atlas.subs.find((s) => s.name === v.notesSub)?.notes;
  if (!n || (n.status !== 'approved' && !atlas.showDrafts)) return null;
  return {
    draft: n.status !== 'approved',
    ask: n.ask || '',
    askLabel: n.ask_label || 'Ask the vendor',
    why: n.why || '',
    rows: [['What to test in a pilot', n.pilot], ['When to look elsewhere', n.elsewhere]].filter((r) => r[1]),
  };
}

const DRAFT = '<p class="tag">Draft for Liat to approve</p>';

// The question for the vendor: the one thing to take away from every problem.
const askHtml = (n, { sub = '' } = {}) =>
  n?.ask
    ? `<section class="ask"><h3 class="eyebrow">${esc(n.askLabel)}</h3>${sub ? `<p class="note">${esc(goalOf(sub))}</p>` : ''}${n.draft ? DRAFT : ''}<p class="ask-q">${esc(n.ask)}</p>${n.why ? `<p class="ask-why">${esc(n.why)}</p>` : ''}</section>`
    : '';

function renderDossier() {
  const v = atlas.byId.get(state.vendorId);
  const lift = atlas.lifts[v.liftIndex];
  const notes = notesFor(v);
  const sec = (title, inner, cls = '') => `<section class="d-sec ${cls}"><h3>${title}</h3>${inner}</section>`;
  els.dossier.setAttribute('aria-label', `${v.name} profile`);
  els.dossier.innerHTML = `
    <div class="dossier-nav">
      <button type="button" class="ctl" data-act="prev" aria-label="Previous vendor in ${esc(v.fn)}" aria-keyshortcuts="ArrowLeft" title="Previous vendor (left arrow key)">${ICON.prev}</button>
      <button type="button" class="ctl" data-act="next" aria-label="Next vendor in ${esc(v.fn)}" aria-keyshortcuts="ArrowRight" title="Next vendor (right arrow key)">${ICON.next}</button>
      <button type="button" class="ctl copy" data-act="copy" aria-label="Copy link to ${esc(v.name)}"><span class="copy-icon">${ICON.link}</span><span class="copy-word">Copy link</span></button>
      <span class="sr copy-status" role="status"></span>
      ${saveBtn(v, 'ctl')}
      <button type="button" class="ctl ctl-close" data-act="close" aria-label="Close profile">${ICON.close}</button>
    </div>
    <div class="dossier-scroll" tabindex="0" role="group" aria-labelledby="dossier-name">
      <header class="dossier-head">
        <p class="eyebrow">${esc(v.fn)}</p>
        <div class="dossier-title">${markHtml(v)}<h2 id="dossier-name">${esc(v.name)}</h2></div>
        <p class="problem">${esc(v.problem)}</p>
        <p class="note">${esc(v.sub)}${v.sizes.length ? `. Built for ${esc(listAnd(v.sizes))} companies` : ''}. ${v.url ? extLink(v.url, v.domain) : ''}</p>
        ${v.ownership ? `<p class="flag"><strong>Ownership change.</strong> ${esc(v.ownership)} ${v.ownershipUrl ? extLink(v.ownershipUrl, 'Source') : ''}</p>` : ''}
      </header>
      ${askHtml(notes)}
      ${sec('Reported customer results', `${v.proofs.map(proofHtml).join('')}<p class="note">Published by the vendor or its partners unless the label says otherwise. Use these results to decide what to test in your own pilot.</p>`, 'd-proof')}
      ${sec('What to watch for', `<p>${esc(v.watchout)}</p>`, 'd-watch')}
      ${notes ? notes.rows.map(([t, x]) => sec(t, `${notes.draft ? DRAFT : ''}<p>${esc(x)}</p>`, 'd-advice')).join('') : ''}
      ${sec(
        'Implementation effort',
        `<div class="lift-row">${liftGauge(v)}<div><p class="lift-name">${esc(v.lift)}</p><p>${esc(lift?.gloss || '')}</p><p>Typically live in ${esc(time(v))}.</p></div></div>
         <p class="note">${v.ttv.note ? `${esc(v.ttv.note.charAt(0).toUpperCase() + v.ttv.note.slice(1))}. ` : ''}This is an estimate. Ask the vendor for the last three launches at companies your size.</p>`,
      )}
      ${sec(
        'Pricing',
        `<p>${esc(v.pricing)}</p>
         ${atSizeHtml(v)}
         ${v.pricingCheck ? '<p class="flag">This price is being rechecked. Confirm it with the vendor.</p>' : ''}
         ${v.pricingUrl ? `<p class="source">${extLink(v.pricingUrl, `Check pricing at ${domain(v.pricingUrl)}`)}</p>` : ''}
         <ul class="questions">${(buyingOf(v.notesSub)?.contract || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
         <button type="button" class="link" data-act="pricing">What to watch for in contracts</button>`,
      )}
      ${sec('More questions to ask', `<ul class="questions">${questionsFor(v).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`)}
      ${sec('Public rating', `${ratingHtml(v)}${v.ratingUrl ? `<p class="source">${extLink(v.ratingUrl, `Check the rating at ${domain(v.ratingUrl)}`)}</p>` : ''}<p>${esc(v.maturity)}</p>${v.maturityUrl ? `<p class="source">${extLink(v.maturityUrl, `Check company status at ${domain(v.maturityUrl)}`)}</p>` : ''}<p class="note">Profile last reviewed ${esc(v.reviewed)}.</p>`)}
      <footer class="dossier-foot">
        <button type="button" class="btn btn-main" data-act="similar">Compare similar vendors</button>
        <button type="button" class="btn btn-line" data-act="locate">Show on the map</button>
      </footer>
    </div>`;
}

const domain = (url) => new URL(url).hostname.replace(/^www\./, '');

function openVendor(id, opts = {}) {
  const v = atlas.byId.get(id);
  if (!v) return;
  hidePreview();
  if (!state.vendorId) opener = document.activeElement;
  state.vendorId = id;
  renderDossier();
  show(els.dossier);
  // The profile covers the page, so the page behind it leaves the tab order.
  els.scrim.hidden = false;
  app.inert = true;
  document.documentElement.classList.add('is-covered');
  syncHash();
  if (opts.via !== 'link') activate('dossier_opened', { placement: opts.via || currentMode() });
  if (opts.focus !== false) els.dossier.querySelector(opts.focus || '.dossier-scroll').focus({ preventScroll: true });
}

function closeVendor({ refocus = true } = {}) {
  const id = state.vendorId;
  if (!id) return;
  state.vendorId = null;
  hide(els.dossier);
  els.scrim.hidden = true;
  app.inert = false;
  document.documentElement.classList.remove('is-covered');
  syncHash();
  if (!refocus) return;
  const back = opener?.isConnected && opener !== document.body ? opener : document.querySelector(`[data-act="dossier"][data-id="${CSS.escape(id)}"], .index-row[data-id="${CSS.escape(id)}"]`);
  back?.focus({ preventScroll: true });
}

function stepVendor(dir) {
  const v = atlas.byId.get(state.vendorId);
  const peers = atlas.functions.find((f) => f.name === v.fn).subs.flatMap((s) => s.vendors);
  // Stepping redraws the profile; keep the reader on the arrow they pressed.
  const on = document.activeElement?.closest?.('[data-act="prev"], [data-act="next"]');
  openVendor(peers[(peers.indexOf(v) + dir + peers.length) % peers.length].id, { via: 'step', focus: on ? `[data-act="${on.dataset.act}"]` : '' });
}

function showOnMap(id) {
  const v = atlas.byId.get(id);
  closeVendor({ refocus: false });
  if (!matches(v, state.q)) Object.assign(state.q, emptyQuery());
  if (state.view !== 'atlas') setView('atlas');
  openFunction(v.fn);
  state.placeId = id;
  syncMap();
  scrollToTool();
}

// ---- Copying links -----------------------------------------------------------------

// Strip incoming campaigns and site parameters. Only an explicit share
// carries the requested profile or shortlist, in the local fragment.
const pageUrl = (hash) => `${location.origin}${location.pathname}#${hash}`;
const timers = new WeakMap();
async function copyLink(btn, url, status) {
  if (btn.dataset.copying) return;
  btn.dataset.copying = 'true';
  const props = { kind: 'share', placement: btn.dataset.act === 'copy' ? 'profile' : 'shortlist' };
  track('share_initiated', props);
  const link = sharedLink(url);
  let ok = false;
  try {
    await navigator.clipboard.writeText(link);
    ok = true;
  } catch { /* offer the actual link below, including when access is denied */ }
  delete btn.dataset.copying;
  if (ok) track('copy_succeeded', props);
  if (!btn.isConnected) return;
  const word = btn.querySelector('.copy-word');
  const icon = btn.querySelector('.copy-icon');
  btn.dataset.label ||= word.textContent;
  clearTimeout(timers.get(btn));
  const bar = status.parentElement;
  if (bar.nextElementSibling?.matches('.manual-link')) bar.nextElementSibling.remove();
  const say = ok ? 'Link copied' : 'Copy the link below';
  btn.classList.toggle('is-done', ok);
  word.textContent = say;
  icon.innerHTML = ok ? ICON.check : ICON.link;
  status.textContent = say;
  if (!ok) {
    const label = document.createElement('label');
    label.className = 'manual-link';
    label.textContent = 'Your browser blocked copying. Select and copy this link.';
    const box = document.createElement('textarea');
    box.readOnly = true;
    box.rows = 3;
    box.value = link;
    label.append(box);
    bar.after(label);
    box.focus();
    box.select();
    track('copy_manual', props);
  }
  timers.set(btn, setTimeout(() => {
    btn.classList.remove('is-done');
    word.textContent = btn.dataset.label;
    icon.innerHTML = ICON.link;
    status.textContent = '';
  }, ok ? 2000 : 4000));
}

// ---- Map sync ------------------------------------------------------------------------

function mapInsets() {
  const r = { top: 0, right: 0, bottom: 0, left: 0 };
  if (!isNarrow() && state.focusFn) r.left = els.index.offsetWidth + 16;
  return r;
}

function syncMap(opts = {}) {
  if (!map || state.view !== 'atlas') return;
  app.dataset.focus = state.focusFn ? 'island' : 'overview';
  $('zoom-home').hidden = !state.focusFn || !isNarrow();
  map.setFocus(state.focusFn);
  map.setSelected(state.placeId);
  map.flyTo(state.focusFn ? { type: 'island', id: state.focusFn } : { type: 'overview' }, mapInsets(), opts);
}

// ---- Hover preview -------------------------------------------------------------------

function showPreview(id) {
  if (!id || !canHover.matches || map.dots || state.view !== 'atlas') return hidePreview();
  const v = atlas.byId.get(id);
  const pos = map.screenOf(id);
  if (!v || !pos) return hidePreview();
  const p = v.proofs[0];
  const pv = els.preview;
  pv.innerHTML = `
    <div class="pv-head">${markHtml(v)}<div><p class="pv-name">${esc(v.name)}</p><p class="note">${esc(v.lift)}, ${esc(time(v))}</p></div></div>
    <p class="pv-proof"><strong>${esc(p.customer)}</strong> ${esc(p.outcome)}</p>
    <p class="note">${p.attribution ? `${esc(p.attribution)} result` : 'Reported result'} at ${esc(p.domain)}</p>`;
  pv.hidden = false;
  const w = pv.offsetWidth;
  const h = pv.offsetHeight;
  const above = pos.y - h - 24 > 8;
  pv.style.left = `${Math.min(Math.max(8, pos.x - w / 2), stage.clientWidth - w - 8)}px`;
  pv.style.top = `${above ? pos.y - h - 24 : Math.min(pos.y + 24, stage.clientHeight - h - 8)}px`;
  map.setHot(id);
}

function hidePreview() {
  els.preview.hidden = true;
  map?.setHot(null);
}

// ---- Side-by-side comparison ------------------------------------------------------------

const CMP_ROWS = ['Reported result', 'What it solves', 'Implementation', 'What to watch for', 'Pricing', 'Public rating'];

function columnHtml(v, { rank = 0, bookmark = true } = {}) {
  const p = v.proofs[0];
  const cell = (i, inner, cls = '') => `<div class="cmp-cell ${cls}"><p class="cmp-label">${CMP_ROWS[i]}</p>${inner}</div>`;
  return `
    <article class="cmp-col">
      <header class="cmp-head">
        <div class="cmp-top"><span class="note">${rank ? `Match ${rank}` : esc(v.fn)}</span>${bookmark ? saveBtn(v, 'save-text') : ''}</div>
        <div class="cmp-title">${markHtml(v)}<h3>${esc(v.name)}</h3></div>
        <p class="note">${esc(v.sub)}</p>
      </header>
      ${cell(
        0,
        `<p class="cmp-customer">${esc(p.customer)}</p><p>${esc(p.outcome)}</p>
         <p class="proof-source">${p.attribution ? `<span class="tag">${esc(p.attribution)}</span>` : ''}${extLink(p.url, p.domain)}</p>`,
        'cmp-proof',
      )}
      ${cell(1, `<p>${esc(v.problem)}</p>`)}
      ${cell(2, `<p><strong>${esc(v.lift)}</strong></p><p>Typically live in ${esc(time(v))}</p>`)}
      ${cell(3, `<p>${esc(v.watchout)}</p>${v.ownership ? `<p class="cmp-own"><strong>Ownership change.</strong> ${esc(v.ownership)}</p>` : ''}`)}
      ${cell(4, `<p>${esc(v.pricing)}</p>${v.pricingCheck ? '<p class="note">This price is being rechecked.</p>' : ''}`)}
      ${cell(5, v.rating.score == null ? `<p>${esc(v.ratingText)}</p>` : `<p><strong>${v.rating.score.toFixed(1)}</strong> out of 5 ${esc(v.rating.lead)}</p>`)}
      <footer class="cmp-foot"><button type="button" class="btn btn-line" data-act="dossier" data-id="${esc(v.id)}" aria-label="Open profile: ${esc(v.name)}">Open profile</button></footer>
    </article>`;
}

// On a phone the cards show one at a time. The table above them compares every
// vendor at a glance and jumps to the one you pick.
const summaryHtml = (vs) => `
  <table class="cmp-sum">
    <caption>At a glance</caption>
    <thead><tr><th scope="col">Vendor</th><th scope="col">Effort</th><th scope="col">Rating</th></tr></thead>
    <tbody>${vs
      .map(
        (v, i) =>
          `<tr><th scope="row"><button type="button" class="link" data-act="jump" data-i="${i}">${esc(v.name)}</button></th><td>${esc(v.lift)}<span>${esc(time(v))}</span></td><td>${v.rating.score == null ? 'None' : v.rating.score.toFixed(1)}</td></tr>`,
      )
      .join('')}</tbody>
  </table>`;

const compareHtml = (vs, opts) => `<div class="cmp">${vs.length > 1 ? summaryHtml(vs) : ''}${gridHtml(vs, opts)}</div>`;

const gridHtml = (vs, opts) => `
  <div class="compare-grid" style="--cols:${vs.length}" tabindex="0" role="group" aria-label="${vs.length === 1 ? esc(vs[0].name) : `${vs.length} vendors compared`}">
    ${vs.map((v, i) => columnHtml(v, opts(i))).join('')}
  </div>`;

// Results from different customers are not a league table. Say so, and say
// why when two of them only look alike.
function cautionHtml(vs) {
  if (vs.length < 2) return '';
  return `
    <div class="caution" role="note">
      <p><strong>Don’t rank vendors on these results alone.</strong> Each one was measured differently, at a different company.</p>
      ${mixedMeasures(vs) ? '<p>Containment and deflection count the conversations that never reached a person. Resolution counts the problems solved. A 61% containment rate may be worse than a 51% resolution rate. Ask what happened to the customers who never got an answer.</p>' : ''}
    </div>`;
}

// "Before buying another platform, check what you already pay for."
function ownedHtml() {
  const own = atlas.software.find((s) => s.name === state.q.own);
  if (!own) return '';
  const v = own.vendor;
  const fits = solves(v, state.q.sub);
  const near = !fits && v.fn === state.q.fn;
  if (!fits && !near)
    return `<div class="caution" role="note"><p><strong>You already use ${esc(own.name)}.</strong> The Atlas doesn’t list a ${esc(own.name)} product for this problem. Ask your account manager before you assume there isn’t one.</p></div>`;
  return `
    <div class="caution" role="note">
      <p><strong>You already use ${esc(own.name)}.</strong> Before you buy another platform, check whether you’re already paying for ${esc(v.name)}, or could add it to your contract${near ? `. It covers ${esc(v.sub)}, so confirm that it fits this problem` : ''}.</p>
      <button type="button" class="link" data-act="dossier" data-id="${esc(v.id)}">See the ${esc(v.name)} profile</button>
    </div>`;
}

const cardsHtml = (cards) =>
  `<div class="pick-grid">${cards.map((c) => `<button type="button" class="pick" ${c.attr}><span class="pick-title">${esc(c.title)}</span><span class="pick-text">${esc(c.text)}</span><span class="pick-n">${esc(c.n)}</span></button>`).join('')}</div>`;

let stopCompare;
// Redrawing (after a bookmark, say) keeps the reader on the card they were on.
function renderCompare() {
  const at = els.compare.querySelector('.compare-grid')?.scrollLeft || 0;
  stopCompare?.();
  paintCompare();
  syncTeaser();
  watchAdvisory(els.compare);
  const grid = els.compare.querySelector('.compare-grid');
  if (grid && at) grid.scrollLeft = at;
  const placement = currentMode();
  stopCompare = attachComparison(grid, () => {
    track('comparison_navigated', { placement });
  });
}

// The contracts card under the finder tells a customer support story. Someone
// looking at another kind of software gets the first thing to settle for that.
let teaser = '';
function syncTeaser() {
  const p = $('pricing-teaser');
  teaser ||= p.textContent;
  const s = atlas.subs.find((x) => x.name === pricingContext().sub);
  p.textContent = s?.contract.length && !RESOLUTIONS.includes(s.name) ? `You’re looking at ${s.buying.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}. Start here: ${s.contract[0]}` : teaser;
}

// Count deliberate comparisons, not language changes, redraws, imports
// from another tab or the initial rendering of a link sent by a colleague.
function compareIntent() {
  if (els.compare.hidden) return;
  const count = els.compare.querySelectorAll('.cmp-col').length;
  if (count < 2) return;
  track('comparison_opened', { count, placement: currentMode() });
  if (activated && currentMode() === 'shortlist' && !state.shared) track('experience_complete', { stage: 'comparison' });
}

function paintCompare() {
  if (state.mode === 'saved') return renderSaved();
  if (state.mode === 'choose') return renderChooser();
  const q = state.q;

  // Two short steps, department then problem, before anything is compared.
  if (!q.fn) {
    els.compare.innerHTML = `
      <h2>Which department needs help?</h2>
      ${cardsHtml(atlas.functions.map((f) => ({ attr: `data-fn="${esc(f.name)}"`, title: f.name, text: listAnd(f.subs.map((s) => s.name)), n: plural(f.vendors.filter((v) => matches(v, q)).length, 'vendor') })))}
      <p class="uncovered">Buying for HR, software development or another function? The Atlas doesn’t cover those vendors yet. <button type="button" class="link" data-act="uncovered">See the contract checks that apply to any AI vendor</button></p>`;
    return;
  }
  if (!q.sub) {
    const fn = atlas.functions.find((f) => f.name === q.fn);
    els.compare.innerHTML = `
      <button type="button" class="link" data-act="restart">${ICON.back}<span>All departments</span></button>
      <h2>What do you need help with in ${esc(fn.name)}?</h2>
      ${cardsHtml(fn.subs.map((s) => ({ attr: `data-sub="${esc(s.name)}"`, title: s.goal, text: s.name, n: plural(atlas.vendors.filter((v) => matches(v, { ...q, sub: s.name })).length, 'vendor') })))}`;
    return;
  }

  const { items, total, relax } = list;
  const heading =
    total === 0
      ? 'No vendor in this edition meets all of that'
      : total === 1
        ? 'One vendor in this edition matches your requirements'
        : total > items.length
          ? `The top ${numberWord(items.length).toLowerCase()} of ${total} matching vendors`
          : `${numberWord(total)} vendors in this edition match your requirements`;
  const relaxHtml = relax
    .map((r) => `<button type="button" class="btn btn-line" data-act="relax" data-key="${r.key}">Include ${r.key === 'lift' ? 'any implementation effort' : 'any company size'} (${plural(r.count, 'vendor')})</button>`)
    .join('');
  els.compare.innerHTML = `
    <button type="button" class="link" data-act="back-fn">${ICON.back}<span>Other ${esc(q.fn)} problems</span></button>
    <h2>${esc(goalOf(q.sub))}</h2>
    <p class="lead">${esc(heading)}.${total > 1 ? ' Highest public rating first, then the most reviews.' : ''}</p>
    ${askHtml(problemNotes([{ notesSub: q.sub }], notesFor)[0])}
    ${ownedHtml()}
    ${cautionHtml(items)}
    ${items.length ? compareHtml(items, (i) => ({ rank: total > 1 ? i + 1 : 0 })) : ''}
    ${
      total
        ? inviteHtml({
            placement: 'comparison',
            sub: q.sub,
            brief: true, // most readers here have no quote yet
            extra: total < 3 ? `<p>Evaluating a vendor you don’t see here? I’m still researching ${esc(q.sub)}, so this isn’t the whole market. I can help you assess that one too.</p>` : '',
            acts: relaxHtml,
          })
        : `<div class="gap card">
            <h3>Evaluating a vendor you don’t see here?</h3>
            <p>I’m still researching ${esc(q.sub)}, so this isn’t the whole market. I can help you assess the vendor you’re considering.</p>
            <p class="acts">${ctaLink('finder_gap', 'Discuss a vendor decision')}${relaxHtml}</p>
          </div>`
    }`;
}

// ---- The advisory invitation ---------------------------------------------------------------

const ctaLink = (placement, label, names = [], category = '') =>
  `<a class="btn btn-main" href="${esc(contactUrl(placement, names, category))}" target="_blank" rel="noopener" data-cta="${placement}">${label} <span aria-hidden="true">→</span></a>`;

// Someone who has just compared vendors, or taken the brief, knows what they
// can't answer. That is when to offer help, and to say what the help is.
function inviteHtml({ placement, many = false, sub = '', title = '', extra = '', acts = '', brief = false, lead = '', label = '' }) {
  const s = atlas.subs.find((x) => x.name === sub);
  const heading = title || (many ? 'Already have quotes? Bring me the proposals.' : 'Already have a quote? Bring me the proposal.');
  return `
  <section class="card advice invite">
    <h3>${esc(heading)}</h3>
    <p>${esc(lead || (brief ? `${WHO} We’ll go through it in a 30-minute conversation, starting with what the price leaves out.` : WHO_FULL))}</p>
    ${brief ? '' : `<div class="invite-cols">
      <div><h4>What happens</h4><p>${esc(nextSteps(many))}</p></div>
      <div><h4>What I’ll look at</h4><ul>${examines(s?.examine).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div><h4>What you’ll leave with</h4><p>${esc(LEAVE_WITH)}</p></div>
    </div>`}
    ${extra}
    <p class="acts">${ctaLink(placement, label || (many ? 'Bring me the proposals' : 'Bring me the proposal'), [], s && filterDetail('sub', s.name, s).value)}${acts}</p>
    <p class="note">Leave confidential terms out of the contact form.</p>
  </section>`;
}

const shareNote = () =>
  NAMES_IN_LINK
    ? '<label class="tick"><input type="checkbox" id="share-names"> <span>Send my shortlisted vendors with my message</span></label>'
    : '<p>To show me your shortlist, use “Share this shortlist” and paste the link into your message.</p>';

// What the comparison comes down to, in words.
function verdictHtml(vs, invite) {
  const list = (rows) => `<dl>${rows.map(([t, x]) => `<div><dt>${esc(t)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>`;
  const apart = differences(vs);
  const asks = problemNotes(vs, notesFor);
  return `
    <div class="verdict${apart.length ? '' : ' is-one'}">
      ${apart.length ? `<section class="card"><h3>What separates them</h3>${list(apart)}</section>` : ''}
      <section class="card"><h3>What you still don’t know</h3>${list(gaps(vs))}</section>
    </div>
    ${invite}
    <div class="asks">${asks.map((n) => askHtml(n, { sub: asks.length > 1 ? n.sub : '' })).join('')}</div>`;
}

// ---- Choosing vendors to compare -----------------------------------------------------------------
// For a reader who already has names. What they pick is their shortlist.

function renderChooser() {
  els.compare.innerHTML = `
    <h2>Which vendors are you comparing?</h2>
    <p class="lead">Pick two or more. You’ll see their customer results, implementation effort and prices side by side, and what you still don’t know.</p>
    <div class="field chooser-find"><label for="chooser-q">Find a vendor by name</label><input id="chooser-q" type="search" autocomplete="off" spellcheck="false"></div>
    <p class="chooser-none" id="chooser-none" role="status" hidden>That vendor isn’t among the ${atlas.vendors.length} in the Atlas. <button type="button" class="link" data-act="uncovered">See the contract checks that apply to any AI vendor</button></p>
    ${atlas.functions
      .map((f) => `<section class="chooser-fn"><h3>${esc(f.name)}</h3><ul class="who">${[...f.vendors].sort((a, b) => a.name.localeCompare(b.name)).map((v) => `<li data-name="${esc(v.name.toLowerCase())}"><button type="button" class="pill choose" data-act="save" data-id="${esc(v.id)}">${markHtml(v)}<span>${esc(v.name)}</span></button></li>`).join('')}</ul></section>`)
      .join('')}
    <div class="chooser-foot"><p id="chooser-status" role="status"></p><button type="button" class="btn btn-main" data-act="see-compare">Compare them <span aria-hidden="true">→</span></button></div>`;
  $('chooser-q').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    for (const li of els.compare.querySelectorAll('.chooser-fn li')) li.hidden = !li.dataset.name.includes(q);
    for (const s of els.compare.querySelectorAll('.chooser-fn')) s.hidden = !s.querySelector('li:not([hidden])');
    $('chooser-none').hidden = Boolean(els.compare.querySelector('.chooser-fn:not([hidden])'));
  });
  syncChooser();
}

function syncChooser() {
  const ids = saved.ids();
  for (const b of els.compare.querySelectorAll('.choose')) b.setAttribute('aria-pressed', String(saved.has(b.dataset.id)));
  $('chooser-status').textContent = ids.length ? listAnd(ids.map((id) => atlas.byId.get(id).name)) + (ids.length === 1 ? '. Pick at least one more.' : '') : 'No vendors picked yet.';
  els.compare.querySelector('[data-act="see-compare"]').disabled = ids.length < 2;
}

// ---- The shortlist ----------------------------------------------------------------------------

const savedBriefHtml = (vs) => briefHtml(vs, atlas, { goal: sharedProblem(vs) ? goalOf(sharedProblem(vs)) : '', url: pageUrl(`shortlist=${vs.map((v) => v.id).join(',')}`), notesFor, estimate: vs.some((v) => RESOLUTIONS.some((sub) => solves(v, sub))) ? readEstimate(calc) : null });

// A reader checking one quote can print its brief without building a shortlist.
// Closing the contracts guide puts the shortlist's own brief back.
let quoteBrief = false;
function exportQuoteBrief(v) {
  track('brief_export_requested', { count: 1, format: 'print' });
  printOnce(savedBriefHtml([v]));
}
function printOnce(html) {
  quoteBrief = true;
  els.printSheet.innerHTML = html;
  window.print();
}
function dropQuoteBrief() {
  // Always redrawn: the reader may have used the calculator since the last one.
  quoteBrief = false;
  const vs = state.mode === 'saved' ? (state.shared || saved.ids()).map((id) => atlas.byId.get(id)) : [];
  els.printSheet.innerHTML = vs.length ? savedBriefHtml(vs) : '';
}

function exportBrief() {
  const n = (state.shared || saved.ids()).length;
  if (!n) return;
  track('brief_export_requested', { count: n, format: 'print' });
  window.print();
}

// Printing from the shortlist, by button or by keyboard, prints the brief.
function wirePrint() {
  let title = '';
  addEventListener('beforeprint', () => {
    const brief = (quoteBrief || (state.view === 'finder' && state.mode === 'saved')) && Boolean(els.printSheet.innerHTML);
    document.documentElement.classList.toggle('print-brief', brief);
    if (!brief || title) return;
    title = document.title;
    document.title = quoteBrief && forBoard ? 'Questions before the board approves' : 'AI Vendor Buying Brief'; // the suggested PDF file name
  });
  addEventListener('afterprint', () => {
    if (title) {
      document.title = title;
      if (!quoteBrief) offerAfterBrief(); // the contracts guide already carries the offer
    }
    title = '';
  });
}

// The print window has closed. We can't know whether they kept the brief, so
// the offer doesn't claim they did.
function offerAfterBrief() {
  const box = $('after-brief');
  const vs = (state.shared || saved.ids()).map((id) => atlas.byId.get(id));
  if (!box || !vs.length) return;
  els.compare.querySelector('.verdict + .invite')?.remove(); // one invitation at a time
  box.innerHTML = inviteHtml({
    placement: 'brief',
    many: vs.length > 1,
    sub: sharedProblem(vs),
    title: 'Still have blanks in your brief?',
    extra: shareNote(),
  });
  watchAdvisory(box);
}

function renderSaved() {
  const shared = state.shared;
  const vs = (shared || saved.ids()).map((id) => atlas.byId.get(id));
  const n = vs.length;
  const q = state.q;
  els.printSheet.innerHTML = n ? savedBriefHtml(vs) : '';

  if (!n) {
    els.compare.innerHTML = `
      <h2>Your shortlist is empty</h2>
      <p class="lead">${lastCleared ? 'Shortlist cleared.' : 'Select the bookmark on any vendor to add it here. Your shortlist stays in this browser until you share it.'}</p>
      <p class="acts">
        ${lastCleared ? `<button type="button" class="btn btn-main" data-act="undo-clear">Undo</button>` : ''}
        <button type="button" class="btn ${lastCleared ? 'btn-line' : 'btn-main'}" data-act="find">Find vendors for my business</button>
        <button type="button" class="btn btn-line" data-act="choose">Pick vendors by name</button>
      </p>`;
    return;
  }

  const heading = shared ? `A shortlist of ${n} shared with you` : `${numberWord(n)} ${n === 1 ? 'vendor' : 'vendors'} on your shortlist`;
  const lead = shared
    ? 'Your own shortlist hasn’t changed.'
    : n === 1
      ? 'Add at least one more to compare them side by side.'
      : n > 4
        ? 'Scroll sideways to see them all. Remove a vendor with its bookmark.'
        : 'Remove a vendor with its bookmark.';
  els.compare.innerHTML = `
    <h2>${esc(heading)}</h2>
    <p class="lead">${esc(lead)}</p>
    <p class="acts">
      ${shared ? '<button type="button" class="btn btn-main" data-act="adopt">Add these to my shortlist</button>' : ''}
      <button type="button" class="btn ${shared ? 'btn-line' : 'btn-main'}" data-act="share"><span class="copy-icon">${ICON.link}</span><span class="copy-word">Share this shortlist</span></button>
      <button type="button" class="btn btn-line" data-act="export">Export buying brief (PDF)</button>
      ${shared ? '<button type="button" class="link" data-act="own-list">See my own shortlist</button>' : '<button type="button" class="link" data-act="choose">Add or remove vendors</button><button type="button" class="link" data-act="clear">Clear shortlist</button>'}
      <span class="sr" id="share-status" role="status"></span>
    </p>
    <div id="after-brief"></div>
    ${cautionHtml(vs)}
    ${compareHtml(vs, () => ({ bookmark: true }))}
    ${verdictHtml(vs, inviteHtml({ placement: 'shortlist', many: n > 1, sub: sharedProblem(vs), extra: shareNote() }))}`;
}

// ---- How I selected these vendors ----------------------------------------------------------------

function renderAbout() {
  $('about-inner').innerHTML = `
    <header class="panel-head"><h2 id="about-title">How I selected these vendors</h2><button type="button" class="ctl ctl-close" data-act="panel-close" aria-label="Close">${ICON.close}</button></header>
    <p>I include vendors with publicly documented customer outcomes. Most results are published by the vendors themselves. Use them to decide what to investigate in your own pilot.</p>
    <p>This edition has ${atlas.vendors.length} vendors and ${atlas.proofCount} customer examples. It was last updated in ${esc(atlas.meta.updated)}.</p>
    <h3>My relationship with these vendors</h3>
    <p>I have no commercial relationship with any vendor in the Atlas. I used to work at Microsoft, whose Copilot is listed here.</p>
    <p>I personally hold investments in Microsoft and BILL, and in broad funds that may hold other companies listed here. My investments don’t affect which vendors match your answers or the order they appear in.</p>
    <h3>What the sources can and can’t tell you</h3>
    <p>A link shows that someone published the claim. It doesn’t show that anyone checked it independently. Ratings, prices and timelines change often, so confirm them with the vendor.</p>
    <p>Many launch times are averages that users report on G2, a software review site, and the profile says so. The others are estimates.</p>
    <h3>How matches are ordered</h3>
    <p>You only see vendors that meet every answer you give. They appear with the highest public rating first. If two are equal, the one with more reviews comes first. A high rating from a handful of reviews still comes first, so check the number beside it. The software you already use doesn’t change the order.</p>
    <h3>How to read the map</h3>
    <p>Each island is a department and each part of an island is a type of problem. The higher a vendor sits, the more work it usually takes to adopt.</p>
    <ul class="about-lifts">
      ${atlas.lifts.map((l) => `<li><span class="swatch band-${Math.min(l.index, 4)}"></span><span><strong>${esc(l.name)}.</strong> ${esc(l.gloss)}</span></li>`).join('')}
    </ul>
    <h3>See something out of date?</h3>
    <p><a href="mailto:liat@lbzadvisory.com?subject=Executive%20AI%20Vendor%20Atlas">Tell me about it</a> and I’ll review it.</p>`;
}

// ---- Contracts -------------------------------------------------------------------------------------

// What the reader is buying decides what the guide says. `buying` is a problem in
// the Atlas, 'other' for the general advice, or '' when we have to ask.
let buying = '';
const buyingOf = (sub) => atlas.subs.find((s) => s.name === sub);
let quoted = ''; // the vendor whose quote this is. It stays on this page.
let forBoard = false; // a director questioning management's choice, not a buyer
let asking = false; // they came to check a quote, so ask whose it is first
let calc; // one calculator, so a reader's own numbers survive a change of category

function pricingContext() {
  const v = atlas.byId.get(state.vendorId);
  if (v) return { sub: v.notesSub };
  if (state.view === 'finder' && state.mode === 'saved') {
    const vs = (state.shared || saved.ids()).map((id) => atlas.byId.get(id));
    if (vs.length) return { sub: sharedProblem(vs), likely: [...new Set(vs.map((x) => x.notesSub))] };
  }
  return { sub: state.q.sub, fn: state.q.fn || (state.view === 'atlas' && state.focusFn) || '' };
}

const guardHtml = (g) => `
        <li class="guard">
          <h4>${esc(g.model)}</h4>
          <p class="guard-benefit"><strong>Why it appeals:</strong> <span>${esc(g.benefit)}</span></p>
          <p class="guard-check"><strong>What to check:</strong> <span>${esc(g.check)}</span></p>
          <ul class="who">
            ${g.members.map((x) => `<li>${x.vendor ? `<button type="button" class="pill" data-act="pricing-vendor" data-id="${esc(x.vendor.id)}">${markHtml(x.vendor)}<span>${esc(x.name)}</span></button>` : `<span class="pill">${esc(x.name)}</span>`}</li>`).join('')}
          </ul>
        </li>`;
const guardsHtml = () => `<ol class="guard-list">${atlas.guardrails.map(guardHtml).join('')}</ol>`;

const buyBtn = (s) => `<li><button type="button" class="pill buy" data-act="buying" data-sub="${esc(s.name)}">${esc(s.buying)}</button></li>`;

// We don't know what they're buying, so ask. Their department, or the vendors
// already in front of them, come first.
function askBuyingHtml({ likely = [], fn = '' }) {
  const near = likely.map(buyingOf);
  const fns = [...atlas.functions].sort((a, b) => (b.name === fn) - (a.name === fn));
  return `
    ${
      asking
        ? `<div class="field quote-from"><label for="quote-vendor">Whose quote is it?</label><select id="quote-vendor"><option value="">Choose the vendor</option>${atlas.functions.map((f) => `<optgroup label="${esc(f.name)}">${[...f.vendors].sort((a, b) => a.name.localeCompare(b.name)).map((v) => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('')}</optgroup>`).join('')}</select></div>
    <p>Not on the list? Tell me what you’re buying instead. Every kind of AI product hides its costs in a different place. <button type="button" class="link" data-act="buying" data-sub="other">Buying for HR, software development or one industry?</button></p>`
        : '<p>Every kind of AI product hides its costs in a different place. Choose yours and I’ll show you where to look.</p>'
    }
    ${near.length > 1 ? `<section class="buy-group"><h3>These vendors are different kinds of purchase. Which one first?</h3><ul class="who">${near.map(buyBtn).join('')}</ul></section>` : ''}
    <h3 id="buying-q">${near.length > 1 ? 'Or something else' : 'What are you buying?'}</h3>
    <div class="buy-groups">
      ${fns.map((f) => `<section class="buy-group"><h4>${esc(f.name)}</h4><ul class="who">${f.subs.map(buyBtn).join('')}</ul></section>`).join('')}
      <section class="buy-group"><h4>None of these</h4><ul class="who"><li><button type="button" class="pill buy" data-act="buying" data-sub="other">HR, software development or another kind of AI</button></li></ul></section>
    </div>`;
}

const settleHtml = (price) =>
  `<ol class="settle">${price.map((x) => `<li>${esc(x)}</li>`).join('')}${BEYOND_PRICE.map(([t, x]) => `<li><strong>${esc(t)}.</strong> ${esc(x)}</li>`).join('')}</ol>`;

function guideHtml(s) {
  const ask = problemNotes([{ notesSub: s.name }], notesFor)[0];
  const vs = [...s.vendors, ...atlas.vendors.filter((v) => v.also.includes(s.name))].sort((a, b) => a.name.localeCompare(b.name));
  const from = atlas.byId.get(quoted);
  return `
    ${
      from
        ? `<section class="card quoted"><h3>${esc(from.name)}</h3><dl><div><dt>How it charges</dt><dd>${esc(from.pricing)}${from.pricingCheck ? ' This price is being rechecked.' : ''}</dd></div>${from.listPrice ? `<div><dt>What that adds up to</dt><dd>${atSizeHtml(from)}</dd></div>` : ''}<div><dt>What to watch for</dt><dd>${esc(from.watchout)}</dd></div><div><dt>How long it usually takes</dt><dd>${esc(time(from).charAt(0).toUpperCase() + time(from).slice(1))}</dd></div></dl><p class="acts"><button type="button" class="btn btn-line" data-act="quote-brief" data-id="${esc(from.id)}">Export a buying brief for ${esc(from.name)} (PDF)</button><button type="button" class="link" data-act="pricing-vendor" data-id="${esc(from.id)}">See its customer results and sources</button></p></section>`
        : ''
    }
    <h3 id="guard-title">Settle these before you sign</h3>
    ${settleHtml(s.contract)}
    <div id="calc-slot"></div>
    ${askHtml(ask)}
    <h3>How these vendors charge</h3>
    <ul class="charges">${vs.map((v) => `<li><button type="button" class="link" data-act="pricing-vendor" data-id="${esc(v.id)}">${esc(v.name)}</button><span>${esc(v.pricing)}${v.pricingCheck ? ' This price is being rechecked.' : ''}</span></li>`).join('')}</ul>`;
}

// Published prices only, multiplied out. Nothing for a vendor that prices by quote.
const atSizeHtml = (v) =>
  v.listPrice ? `<dl class="at-size">${yearly(v.listPrice).map((x) => `<div><dt>${esc(x.size)}</dt><dd>${esc(x.cost)}</dd></div>`).join('')}</dl><p class="note">${esc(basis(v.listPrice))}</p>` : '';

// Some questions are for the vendor and some for an auditor, never for the board to ask alone.
function boardAsk(s) {
  const n = s && problemNotes([{ notesSub: s.name }], notesFor)[0];
  return n?.ask ? { ...n, askLabel: n.askLabel === 'Ask the vendor' ? 'Have management ask the vendor' : n.askLabel } : null;
}

// A director may not know the category, so the questions never wait for it.
function renderBoard() {
  const box = $('pricing-inner');
  const s = buyingOf(buying);
  const ask = boardAsk(s);
  box.innerHTML = `
    <header class="panel-head"><h2 id="pricing-title" tabindex="-1">Before you approve it</h2><button type="button" class="ctl ctl-close" data-act="panel-close" aria-label="Close">${ICON.close}</button></header>
    <p>Management has picked a vendor. You don’t have to pick a better one. You need to know how hard they tested their choice.</p>
    <h3 id="guard-title">Ask management</h3>
    ${boardHtml()}
    <div class="field quote-from board-pick"><label for="board-buying">What do they want to buy?</label><select id="board-buying"><option value="">Choose one for a question about that purchase</option>${atlas.functions.map((f) => `<optgroup label="${esc(f.name)}">${f.subs.map((x) => `<option value="${esc(x.name)}"${x.name === s?.name ? ' selected' : ''}>${esc(x.buying)}</option>`).join('')}</optgroup>`).join('')}</select></div>
    ${
      s
        ? `${askHtml(ask)}
    <p class="board-more"><button type="button" class="link" data-act="board-contract">See what the contract has to settle</button></p>`
        : ''
    }
    <p class="acts"><button type="button" class="btn btn-main" data-act="board-print">Print these on one page</button></p>
    ${inviteHtml({ placement: 'board', sub: s?.name, brief: true, title: 'Want a second opinion before you vote?', lead: 'I’m Liat Ben-Zur, a former Microsoft CVP, and I serve on company boards. In a 30-minute conversation we’ll look at where management’s case is thin and what to ask for before you approve it.', label: 'Talk it through with me' })}`;
  watchAdvisory(box);
}

function renderPricing(context = {}) {
  if (forBoard) return renderBoard();
  const box = $('pricing-inner');
  const s = buyingOf(buying);
  calc ||= Object.assign(document.createElement('div'), { innerHTML: calculatorHtml() }).firstElementChild;
  box.innerHTML = `
    <header class="panel-head"><h2 id="pricing-title" tabindex="-1">What could this AI contract cost you?</h2><button type="button" class="ctl ctl-close" data-act="panel-close" aria-label="Close">${ICON.close}</button></header>
    ${buying ? `<p class="buying-now">You’re buying: <strong>${esc(s ? s.buying : 'something the Atlas doesn’t cover yet')}</strong> <button type="button" class="link" data-act="rebuy">Change</button></p>` : ''}
    ${
      s
        ? guideHtml(s)
        : buying
          ? `<p>The Atlas doesn’t cover HR, software development or AI built for one industry yet, so I can’t compare those vendors or show you what they charge. These checks will still help with the quote in front of you.</p>
    <section class="ask"><h3 class="eyebrow">If it helps decide who gets hired, promoted or paid</h3><p class="ask-q">Ask the vendor how it tested for bias.</p><p class="ask-why">Bring in your employment lawyer before the pilot starts, not after.</p></section>
    <h3 id="guard-title">Settle these before you sign</h3>${settleHtml(ANY_CONTRACT)}`
          : askBuyingHtml(context)
    }
    ${inviteHtml({ placement: 'contracts', sub: s?.name })}
    ${buying === 'other' ? '' : `<details class="all-models"><summary>See every way AI vendors charge</summary>${guardsHtml()}</details>`}`;
  // The calculator prices resolved conversations, so only those purchases get it.
  if (RESOLUTIONS.includes(s?.name)) $('calc-slot').replaceWith(calc);
  else $('calc-slot')?.remove();
  watchAdvisory(box);
}

const RESOLUTIONS = ['Autonomous Support Agents', 'Helpdesk & CRM-Native CX'];
const buyingCode = () => (buyingOf(buying) ? filterDetail('sub', buying, buyingOf(buying)).value : 'unknown');

function openPricing(via, asked = '', board = via === 'board') {
  if (els.pricing.open) return;
  forBoard = board;
  const context = pricingContext();
  asking = via === 'quote';
  quoted = '';
  buying = asked || (asking || board ? '' : context.sub) || '';
  renderPricing(context);
  els.pricing.showModal();
  els.pricing.scrollTop = 0;
  syncHash();
  if (via !== 'link') track('guardrail_opened', { placement: via, problem: buyingCode() });
}

function chooseBuying(sub, vendor = '') {
  dropQuoteBrief();
  buying = sub;
  quoted = vendor;
  renderPricing(pricingContext());
  els.pricing.scrollTop = 0;
  $('pricing-title').focus({ preventScroll: true });
  syncHash();
  if (buyingOf(sub)) track('problem_selected', { problem: buyingCode(), placement: 'pricing' });
}

// ---- Events --------------------------------------------------------------------------------------------

function wire() {
  document.addEventListener('click', (e) => {
    if (e.target.closest('#saved-open,#finder-cta,#start-find,#tab-finder,.compare .pick,[data-act="similar"],[data-act="relax"],[data-act="own-list"]')) compareIntent();
  });
  $('tab-atlas').addEventListener('click', () => setView('atlas'));
  $('tab-finder').addEventListener('click', () => setView('finder', { mode: 'matches' }));
  $('start-find').addEventListener('click', () => {
    setView('finder', { mode: 'matches' });
    nextStep();
  });
  $('start-compare').addEventListener('click', () => {
    state.shared = null;
    setView('finder', { mode: 'choose' });
    nextStep();
  });
  $('start-quote').addEventListener('click', () => openPricing('quote'));
  $('start-board').addEventListener('click', () => openPricing('board'));
  els.savedOpen.addEventListener('click', () => {
    state.shared = null;
    setView('finder', { mode: 'saved' });
    scrollToTool();
  });
  els.filters.addEventListener('submit', (e) => e.preventDefault());
  els.filters.addEventListener('change', (e) => {
    const slot = e.target.dataset.slot;
    if (slot) { setQuery({ [slot]: e.target.value }); compareIntent(); }
  });
  els.reset.addEventListener('click', () => {
    setQuery(emptyQuery());
    $('f-fn').focus({ preventScroll: true });
  });
  els.cta.addEventListener('click', () => {
    setView('finder', { mode: 'matches' });
    scrollToTool();
  });

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act="save"]');
    if (b) toggleSaved(b.dataset.id);
  });
  document.querySelector('.next [data-cta]').href = contactUrl('page');
  wirePrint();

  $('zoom-in').addEventListener('click', () => map.step(1));
  $('zoom-out').addEventListener('click', () => map.step(-1));
  $('zoom-home').addEventListener('click', () => (state.q.fn ? setQuery({ fn: '', sub: '' }) : closeFunction()));

  els.index.addEventListener('click', (e) => {
    const row = e.target.closest('.index-row');
    if (row) return openVendor(row.dataset.id);
    if (e.target.closest('[data-act="overview"]')) $('zoom-home').click();
  });
  els.index.addEventListener('pointerover', (e) => {
    if (!canHover.matches) return;
    map.setHotSector(state.focusFn, e.target.closest('.index-sub')?.dataset.sub || null);
    map.setHot(e.target.closest('.index-row')?.dataset.id || null);
  });
  els.index.addEventListener('pointerleave', () => {
    map.setHotSector(null, null);
    map.setHot(null);
  });

  els.dossier.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    const v = atlas.byId.get(state.vendorId);
    if (!b || !v) return;
    const act = b.dataset.act;
    if (act === 'close') closeVendor();
    if (act === 'prev') stepVendor(-1);
    if (act === 'next') stepVendor(1);
    if (act === 'locate') showOnMap(v.id);
    if (act === 'pricing') openPricing('profile');
    if (act === 'copy') copyLink(b, pageUrl(v.id), els.dossier.querySelector('.copy-status'));
    if (act === 'similar') {
      closeVendor({ refocus: false });
      const own = state.q.own;
      Object.assign(state.q, emptyQuery(), { own });
      setQuery({ sub: v.sub });
      setView('finder', { mode: 'matches' });
      scrollToTool();
    }
  });
  els.scrim.addEventListener('click', () => closeVendor());

  els.compare.addEventListener('change', (e) => {
    if (e.target.id !== 'share-names') return;
    const ids = state.shared || saved.ids();
    els.compare.querySelector('.invite [data-cta]').href = contactUrl('shortlist', e.target.checked ? ids.map((id) => atlas.byId.get(id).name) : []);
  });
  els.compare.addEventListener('click', async (e) => {
    const pick = e.target.closest('.pick');
    if (pick) {
      setQuery(pick.dataset.fn ? { fn: pick.dataset.fn, sub: '' } : { sub: pick.dataset.sub });
      return nextStep();
    }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'dossier') openVendor(b.dataset.id);
    if (act === 'jump') return stopCompare?.show(Number(b.dataset.i));
    if (act === 'restart') setQuery({ fn: '', sub: '' });
    if (act === 'back-fn') setQuery({ sub: '' });
    if (act === 'relax') setQuery({ [b.dataset.key]: '' });
    if (act === 'find') setView('finder', { mode: 'matches' });
    if (act === 'choose') setView('finder', { mode: 'choose' });
    if (act === 'see-compare') setView('finder', { mode: 'saved' });
    if (act === 'uncovered') return openPricing('page', 'other');
    if (['restart', 'back-fn', 'relax', 'find', 'choose', 'see-compare'].includes(act)) nextStep();
    if (act === 'export') exportBrief();
    if (act === 'share') {
      const ids = state.shared || saved.ids();
      await copyLink(b, pageUrl(`shortlist=${ids.join(',')}`), $('share-status'));
    }
    if (act === 'clear') {
      lastCleared = saved.ids();
      replaceSaved([], 'clear');
      nextStep();
    }
    if (act === 'undo-clear') {
      const back = lastCleared;
      lastCleared = null;
      replaceSaved(back, 'undo');
      nextStep();
    }
    if (act === 'adopt') {
      const ids = [...saved.ids(), ...state.shared];
      state.shared = null;
      replaceSaved(ids, 'adopt');
      compareIntent();
      syncHash();
      nextStep();
    }
    if (act === 'own-list') {
      state.shared = null;
      renderCompare();
      syncHash();
      nextStep();
    }
  });

  for (const d of [els.about, els.pricing])
    d.addEventListener('click', (e) => {
      if (e.target === d || e.target.closest('[data-act="panel-close"]')) d.close();
    });
  $('about-open').addEventListener('click', () => els.about.showModal());
  $('pricing-open').addEventListener('click', () => openPricing('tool'));
  $('pricing-card').addEventListener('click', () => openPricing('page'));
  els.pricing.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act="buying"], [data-act="rebuy"]');
    if (b) return chooseBuying(b.dataset.sub || '');
    const print = e.target.closest('[data-act="quote-brief"]');
    if (print) return exportQuoteBrief(atlas.byId.get(print.dataset.id));
    if (e.target.closest('[data-act="board-print"]')) return printOnce(boardSheetHtml(buyingOf(buying), { ask: boardAsk(buyingOf(buying)), url: pageUrl(currentHash()) }));
    if (e.target.closest('[data-act="board-contract"]')) {
      forBoard = false;
      return chooseBuying(buying);
    }
    const pill = e.target.closest('[data-act="pricing-vendor"]');
    if (!pill) return;
    els.pricing.close();
    openVendor(pill.dataset.id, { via: 'pricing' });
  });
  els.pricing.addEventListener('change', (e) => {
    const v = e.target.id === 'quote-vendor' && atlas.byId.get(e.target.value);
    if (v) chooseBuying(v.notesSub, v.id);
    if (e.target.id !== 'board-buying') return;
    // Keep them at the menu: the question for this purchase appears right under it.
    const at = els.pricing.scrollTop;
    chooseBuying(e.target.value);
    els.pricing.scrollTop = at;
    $('board-buying').focus({ preventScroll: true });
  });
  els.pricing.addEventListener('close', () => {
    dropQuoteBrief();
    syncHash();
  });

  addEventListener('keydown', (e) => {
    if (els.about.open || els.pricing.open) return;
    if (e.key === 'Escape') {
      if (state.vendorId) return closeVendor();
      if (state.focusFn && state.view === 'atlas') $('zoom-home').click();
    }
    // Left and right arrows turn the pages of an open profile.
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (!state.vendorId || e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    stepVendor(e.key === 'ArrowRight' ? 1 : -1);
  });

  addEventListener('hashchange', () => {
    const r = readHash();
    if (r?.vendor) return r.vendor !== state.vendorId && openVendor(r.vendor, { via: 'link' });
    if (r?.pricing) {
      if (els.pricing.open && Boolean(r.board) !== forBoard) {
        forBoard = Boolean(r.board);
        return chooseBuying(r.buying || '');
      }
      if (!els.pricing.open) return openPricing('link', r.buying, Boolean(r.board));
      return r.buying && r.buying !== buying ? chooseBuying(r.buying) : syncHash();
    }
    closeVendor();
    applyRoute(r || { view: 'atlas' });
    setView(state.view);
  });

  new ResizeObserver(() => state.view === 'atlas' && syncMap({ instant: true })).observe(stage);
}

// After a step in the finder, take the reader to its new heading.
function nextStep() {
  const h = els.compare.querySelector('h2');
  h.tabIndex = -1;
  h.focus({ preventScroll: true });
  if (h.getBoundingClientRect().top < 0 || h.getBoundingClientRect().top > innerHeight * 0.6) h.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'center' });
}

window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
