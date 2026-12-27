// The living atlas: one island per business function, one sector per
// sub-category, and one contour band per lift level (lightest at the shore).
// Shapes live in an SVG "world" that a spring-driven camera pans and zooms.
// Place markers (each vendor's own mark) and labels are HTML laid over it, so
// type stays crisp and labels can be re-seated around each other at every
// zoom level.

import { markHtml } from './marks.js';

const SVG = 'http://www.w3.org/2000/svg';
const TAU = Math.PI * 2;

const svg = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(SVG, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
};
const html = (tag, cls, parent) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (parent) parent.appendChild(n);
  return n;
};

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Closed Catmull-Rom spline through the points, written as cubic Béziers.
function smoothPath(pts) {
  const n = pts.length;
  const f = (v) => v.toFixed(1);
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)},${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)},${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])},${f(p2[1])}`;
  }
  return d + 'Z';
}

const SIDES = {
  E: (w, h, m, g) => [m + g, -h / 2],
  W: (w, h, m, g) => [-m - g - w, -h / 2],
  N: (w, h, m, g) => [-w / 2, -m - g - h + 3],
  S: (w, h, m, g) => [-w / 2, m + g - 3],
  NE: (w, h, m) => [m + 1, -h - m + 2],
  SE: (w, h, m) => [m + 1, m - 2],
  NW: (w, h, m) => [-w - m - 1, -h - m + 2],
  SW: (w, h, m) => [-w - m - 1, m - 2],
  // Farther out, for coastal places whose names belong in the water.
  EE: (w, h, m, g) => [m + g + 13, -h / 2],
  WW: (w, h, m, g) => [-m - g - 13 - w, -h / 2],
};
const PREFER_E = ['E', 'NE', 'SE', 'EE', 'N', 'S', 'W', 'NW', 'SW', 'WW'];
const PREFER_W = ['W', 'NW', 'SW', 'WW', 'N', 'S', 'E', 'NE', 'SE', 'EE'];

// Long product names are cut to their first part on a pin; the list, the hover
// card and the profile carry the whole name.
const pinName = (name) => (name.length <= 25 ? name : name.replace(/\s*\(.*\)$/, '').split(' & ')[0].replace(/^(Salesforce \S+) Service$/, '$1'));

export function createMap(root, atlas, on) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const L = atlas.lifts.length;
  // Contour radii as a share of the coast: 1 at the shore, stepping inward.
  const step = 0.9 / L;
  const bandOuter = (i) => 1 - i * step * (L === 3 ? 0.98 : 1);
  const bandInner = (i) => (i === L - 1 ? 0 : bandOuter(i + 1));

  root.innerHTML = '';
  const svgEl = svg('svg', { class: 'map-svg', 'aria-hidden': 'true' }, root);
  const world = svg('g', { class: 'world' }, svgEl);
  const labelLayer = html('div', 'map-labels', root);
  const placeLayer = html('div', 'map-places', root);

  let vw = 1;
  let vh = 1;
  let islands = [];
  let places = [];
  let cols = 0;
  let overviewK = 1;
  let detailK = 2;
  let namesAtOverview = true;
  let lod = -1;
  // Pin diameter in px at the resting zoom; 0 means a plain dot.
  let pin = 18;
  let focusFn = null;
  let selectedId = null;
  let savedIds = new Set();
  let filter = () => true;
  let ranks = new Map();
  let onlyFn = '';
  let insets = { top: 0, right: 0, bottom: 0, left: 0 };
  let lastScene = { type: 'overview' };

  // Camera: world point at the centre of the viewport, and scale (z = ln k).
  const cam = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  const target = { x: 0, y: 0, z: 0 };
  let raf = 0;
  let lastT = 0;
  let paused = false;

  // ---- World construction ------------------------------------------------

  function build() {
    world.innerHTML = '';
    labelLayer.innerHTML = '';
    placeLayer.innerHTML = '';
    islands = [];
    places = [];

    const n = atlas.functions.length;
    const landscape = vw / vh >= 1.15;
    cols = landscape ? Math.max(1, Math.ceil(Math.sqrt(n * 1.4))) : Math.min(2, n);
    const cellW = landscape ? 500 : 410;
    const cellH = landscape ? 392 : 446;
    const avg = atlas.vendors.length / n;

    const grat = svg('path', { class: 'graticule' }, world);
    let gd = '';
    const rows = Math.ceil(n / cols);
    for (let x = -1500; x <= cols * cellW + 1500; x += 125) gd += `M${x},-1500V${rows * cellH + 1500}`;
    for (let y = -1500; y <= rows * cellH + 1500; y += 125) gd += `M-1500,${y}H${cols * cellW + 1500}`;
    grat.setAttribute('d', gd);

    atlas.functions.forEach((fn, i) => {
      const rand = rng(hash(fn.key || fn.name));
      const col = i % cols;
      const row = Math.floor(i / cols);
      const size = Math.min(1.08, Math.max(0.92, Math.sqrt(fn.vendors.length / avg)));
      const rx = (landscape ? 182 : 168) * size;
      const ry = (landscape ? 138 : 150) * size;
      const cx = col * cellW + cellW / 2 + (landscape ? (row % 2 ? 34 : -34) : 0) + (rand() - 0.5) * 18;
      const cy = row * cellH + cellH / 2 + (landscape ? (col % 2 ? 16 : -10) : col % 2 ? 22 : -22) + (rand() - 0.5) * 12;

      // Coastline: a few low harmonics for the silhouette, two fine ones for grit.
      const waves = [2, 3, 4, 5, 8, 13].map((k, j) => ({
        k,
        amp: [0.075, 0.06, 0.04, 0.028, 0.014, 0.008][j] * (0.55 + rand() * 0.6),
        phase: rand() * TAU,
      }));
      const coast = (a) => 1 + waves.reduce((s, w) => s + w.amp * Math.sin(w.k * a + w.phase), 0);
      const at = (a, f) => {
        // Inner contours follow the coast, but more calmly.
        const c = 1 + (coast(a) - 1) * (0.3 + 0.7 * f);
        return [cx + Math.cos(a) * rx * f * c, cy + Math.sin(a) * ry * f * c];
      };
      const ring = (f, count = 84) => Array.from({ length: count }, (_, j) => at((j / count) * TAU, f));

      // Sectors, sized by how many vendors each sub-category holds.
      const weights = fn.subs.map((s) => Math.max(1.7, s.vendors.length));
      const totalW = weights.reduce((a, b) => a + b, 0);
      let a = -Math.PI / 2 - (weights[0] / totalW) * Math.PI + (rand() - 0.5) * 0.5;
      const sectors = fn.subs.map((s, j) => {
        const width = fn.subs.length === 1 ? TAU : (weights[j] / totalW) * TAU;
        const sec = { sub: s.name, vendors: s.vendors, a0: a, a1: a + width, mid: a + width / 2 };
        a += width;
        return sec;
      });

      const g = svg('g', { class: 'island', 'data-fn': fn.name }, world);
      [1.2, 1.125, 1.06].forEach((f, j) => svg('path', { class: `water water-${j}`, d: smoothPath(ring(f, 60)) }, g));
      const coastPts = ring(1, 120);
      const coastD = smoothPath(coastPts);
      svg('path', { class: 'land band-0', d: coastD }, g);
      for (let l = 1; l < L; l++) svg('path', { class: `land contour band-${Math.min(l, 4)}`, d: smoothPath(ring(bandOuter(l))) }, g);

      const wedges = sectors.map((sec) => {
        const pts = [[cx, cy]];
        const steps = Math.max(6, Math.round(((sec.a1 - sec.a0) / TAU) * 96));
        for (let s = 0; s <= steps; s++) pts.push(at(sec.a0 + ((sec.a1 - sec.a0) * s) / steps, 1));
        return svg('path', { class: 'wedge', d: 'M' + pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L') + 'Z' }, g);
      });
      if (sectors.length > 1) {
        const bd = sectors.map((sec) => {
          const p = at(sec.a0, 0.985);
          return `M${cx.toFixed(1)},${cy.toFixed(1)}L${p[0].toFixed(1)},${p[1].toFixed(1)}`;
        });
        svg('path', { class: 'border', d: bd.join('') }, g);
      }
      svg('path', { class: 'coast', d: coastD }, g);
      const hit = svg('path', { class: 'island-hit', d: smoothPath(ring(1.07, 60)) }, g);

      const ys = coastPts.map((p) => p[1]);
      const xs = coastPts.map((p) => p[0]);
      const island = {
        fn,
        name: fn.name,
        cx,
        cy,
        rx,
        ry,
        g,
        wedges,
        sectors,
        coastPts,
        top: Math.min(...ys),
        bbox: { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) },
      };

      hit.addEventListener('click', () => on.island(fn.name));
      hit.addEventListener('pointerenter', () => g.classList.add('is-hover'));
      hit.addEventListener('pointerleave', () => g.classList.remove('is-hover'));

      // Island title: also the keyboard way in.
      const title = html('button', 'island-title', labelLayer);
      title.type = 'button';
      title.innerHTML = `<span class="island-name"></span> <span class="island-count"></span>`;
      title.firstChild.textContent = fn.name;
      title.lastChild.textContent = `${fn.vendors.length} vendors`;
      title.setAttribute('aria-label', `${fn.name} ${fn.vendors.length} vendors. Zoom in`);
      title.addEventListener('click', () => on.island(fn.name));
      title.addEventListener('pointerenter', () => g.classList.add('is-hover'));
      title.addEventListener('pointerleave', () => g.classList.remove('is-hover'));
      island.title = { el: title, w: 0, h: 0 };

      // Sub-category names sit just off the coast of their sector.
      island.provinces = sectors.map((sec) => {
        const el = html('span', 'province', labelLayer);
        el.textContent = sec.sub;
        const p = at(sec.mid, 1.13);
        const c = Math.cos(sec.mid);
        const s = Math.sin(sec.mid);
        const anchor = c > 0.35 ? 'start' : c < -0.35 ? 'end' : 'middle';
        el.dataset.anchor = anchor;
        el.dataset.v = s < -0.5 ? 'above' : s > 0.5 ? 'below' : 'mid';
        return { el, wx: p[0], wy: p[1], anchor, v: el.dataset.v, w: 0, h: 0, sec };
      });

      // Seat each vendor in its sector (sub-category) and band (lift level).
      sectors.forEach((sec, si) => {
        const levelsUsed = new Set(sec.vendors.map((v) => v.liftIndex)).size;
        for (let l = 0; l < L; l++) {
          const group = sec.vendors.filter((v) => v.liftIndex === l);
          if (!group.length) continue;
          const outer = bandOuter(l) - (l === 0 ? 0.1 : l === L - 1 ? 0.04 : 0.07);
          const inner = bandInner(l) + (l === L - 1 ? 0.13 : 0.07);
          const mid = (outer + inner) / 2;
          const thick = outer - inner;
          const width = sec.a1 - sec.a0;
          const stagger = levelsUsed > 1 ? [-0.09, 0.1, -0.03, 0.06][l % 4] : 0;
          group.forEach((v, j) => {
            const spread = group.length === 1 ? 0 : ((j - (group.length - 1) / 2) / group.length) * 0.78;
            const angle = sec.a0 + width * (0.5 + spread + stagger) + (rand() - 0.5) * 0.05;
            const r = mid + (group.length > 1 ? (j % 2 ? 0.36 : -0.36) * thick : (rand() - 0.5) * 0.2 * thick);
            const p = at(angle, r);
            const el = html('button', 'place', placeLayer);
            el.type = 'button';
            el.dataset.id = v.id;
            el.dataset.type = v.type === 'Incumbent Giant' ? 'incumbent' : 'native';
            el.setAttribute('aria-label', `${v.name} Results at ${v.proofs.map((x) => x.customer).join(', ')}. ${v.sub}. Open vendor profile`);
            el.innerHTML = `<span class="place-dot">${markHtml(v)}</span><span class="place-flag"></span><span class="place-rank"></span><span class="place-label"><span class="place-name"></span> <span class="place-proof"></span></span>`;
            el.querySelector('.place-name').textContent = pinName(v.name);
            el.querySelector('.place-proof').textContent = `Results at ${v.proofs.map((x) => x.customer).join(', ')}`;
            const place = {
              v,
              island,
              sector: si,
              wx: p[0],
              wy: p[1],
              el,
              label: el.querySelector('.place-label'),
              rank: el.querySelector('.place-rank'),
              sizes: {},
              side: '',
              dim: false,
            };
            el.addEventListener('click', () => on.vendor(v.id));
            el.addEventListener('pointerenter', (e) => e.pointerType !== 'touch' && !quiet && on.hover(v.id));
            el.addEventListener('pointerleave', () => on.hover(null));
            el.addEventListener('focus', () => el.matches(':focus-visible') && on.hover(v.id));
            el.addEventListener('blur', () => on.hover(null));
            places.push(place);
          });
        }
      });

      islands.push(island);
    });

    applyFocus();
    applyFilter();
    applySaved();
    measure();
  }

  function measure() {
    const keep = root.dataset.lod;
    for (const l of [1, 2]) {
      root.dataset.lod = String(l);
      for (const p of places) p.sizes[l] = { w: p.label.offsetWidth, h: p.label.offsetHeight };
    }
    root.classList.add('is-brief');
    for (const p of places) p.sizes.brief = { w: p.label.offsetWidth, h: p.label.offsetHeight };
    root.classList.remove('is-brief');
    root.dataset.lod = keep ?? '1';
    for (const isl of islands) {
      isl.title.w = isl.title.el.offsetWidth;
      isl.title.h = isl.title.el.offsetHeight;
      for (const pr of isl.provinces) {
        pr.w = pr.el.offsetWidth;
        pr.h = pr.el.offsetHeight;
      }
    }
  }

  // ---- Camera ------------------------------------------------------------

  const narrow = () => vw < 720;

  function fit(b, pad) {
    const w = Math.max(40, vw - insets.left - insets.right - pad.l - pad.r);
    const h = Math.max(40, vh - insets.top - insets.bottom - pad.t - pad.b);
    const k = Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0));
    const sx = insets.left + pad.l + w / 2;
    const sy = insets.top + pad.t + h / 2;
    return {
      x: (b.x0 + b.x1) / 2 - (sx - vw / 2) / k,
      y: (b.y0 + b.y1) / 2 - (sy - vh / 2) / k,
      z: Math.log(k),
    };
  }

  function overviewBox() {
    return {
      x0: Math.min(...islands.map((i) => i.bbox.x0)),
      x1: Math.max(...islands.map((i) => i.bbox.x1)),
      y0: Math.min(...islands.map((i) => i.bbox.y0)),
      y1: Math.max(...islands.map((i) => i.bbox.y1)),
    };
  }
  const overviewPad = () => (narrow() ? { l: 16, r: 16, t: 56, b: 72 } : { l: 64, r: 64, t: 72, b: 32 });
  const islandPad = () => {
    if (narrow()) return { l: 26, r: 26, t: 30, b: 26 };
    // Room for sub-category names off the coast, scaled to the free width.
    const side = Math.max(48, Math.min(176, (vw - insets.left - insets.right) * 0.16));
    return { l: side, r: side, t: 96, b: 64 };
  };

  function sceneTarget(scene) {
    if (scene.type === 'island') {
      const isl = islands.find((i) => i.name === scene.id);
      if (isl) return fit(isl.bbox, islandPad());
    }
    if (scene.type === 'vendor') {
      const p = places.find((x) => x.v.id === scene.id);
      if (p) {
        // Keep the whole island in view where there is room, leaning toward the vendor.
        const base = fit(p.island.bbox, islandPad());
        const k = Math.exp(base.z) * (narrow() ? 1 : 1.06);
        const freeX = insets.left + (vw - insets.left - insets.right) / 2;
        const freeY = insets.top + (vh - insets.top - insets.bottom) / 2;
        const lean = 0.35;
        const fx = p.island.cx + (p.wx - p.island.cx) * lean;
        const fy = p.island.cy + (p.wy - p.island.cy) * lean;
        return { x: fx - (freeX - vw / 2) / k, y: fy - (freeY - vh / 2) / k, z: Math.log(k) };
      }
    }
    return fit(overviewBox(), overviewPad());
  }

  function calibrate() {
    const keep = insets;
    insets = { top: 0, right: 0, bottom: 0, left: 0 };
    const o = fit(overviewBox(), overviewPad());
    overviewK = Math.exp(o.z);
    namesAtOverview = overviewK * islands[0].rx >= 118;
    insets = keep;
  }

  function flyTo(scene, nextInsets, opts = {}) {
    if (nextInsets) insets = nextInsets;
    lastScene = scene;
    quiet = true;
    const t = sceneTarget(scene);
    // Detail labels switch on a little before an island fills the view.
    const anyIsland = islands[0] ? fit(islands[0].bbox, islandPad()) : t;
    detailK = Math.max(overviewK * 1.35, Math.exp(anyIsland.z) * 0.7);
    Object.assign(target, t);
    if (opts.instant || reduceMotion.matches) {
      Object.assign(cam, t, { vx: 0, vy: 0, vz: 0 });
    }
    seatLabels();
    wake();
  }

  function wake() {
    if (!raf && !paused) {
      lastT = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    raf = 0;
    const dt = now > lastT ? Math.min(0.034, (now - lastT) / 1000) : 0.016;
    lastT = now;
    // A slightly under-damped spring: settles in about half a second with a
    // whisper of overshoot, like an instrument needle coming to rest.
    const stiff = 120;
    const damp = 19;
    let moving = false;
    for (const [p, v] of [['x', 'vx'], ['y', 'vy'], ['z', 'vz']]) {
      const scale = p === 'z' ? 1 : Math.exp(cam.z);
      const d = cam[p] - target[p];
      cam[v] += (-stiff * d - damp * cam[v]) * dt;
      cam[p] += cam[v] * dt;
      if (Math.abs(d) * scale > 0.02 || Math.abs(cam[v]) * scale > 0.02) moving = true;
    }
    if (!moving) Object.assign(cam, target, { vx: 0, vy: 0, vz: 0 });
    render();
    // Keep the previous rAF timestamp. Sampling performance.now() after
    // every render used to subtract the paint work from the next spring step.
    if (moving && !paused && !raf) raf = requestAnimationFrame(tick);
  }

  const project = (wx, wy, c = cam) => {
    const k = Math.exp(c.z);
    return [(wx - c.x) * k + vw / 2, (wy - c.y) * k + vh / 2];
  };

  function lodFor(z) {
    const k = Math.exp(z);
    if (k >= detailK) return 2;
    return namesAtOverview || k >= overviewK * 1.3 ? 1 : 0;
  }

  function render() {
    const k = Math.exp(cam.z);
    const ox = vw / 2 - cam.x * k, oy = vh / 2 - cam.y * k;
    world.setAttribute('transform', `translate(${ox.toFixed(2)} ${oy.toFixed(2)}) scale(${k.toFixed(4)})`);
    for (const p of places) {
      const x = ox + p.wx * k, y = oy + p.wy * k;
      p.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    }
    for (const isl of islands) {
      const x = ox + isl.cx * k, y = oy + isl.top * k;
      isl.title.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`;
      for (const pr of isl.provinces) {
        const px = ox + pr.wx * k, py = oy + pr.wy * k;
        pr.el.style.transform = `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0)`;
      }
    }
  }

  // ---- Label seating -------------------------------------------------------

  const overlap = (a, b) => {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? w * h : 0;
  };

  // Chooses a side for every label at the camera's resting position, so
  // labels glide to their final seats while the camera is still in flight.
  function seatLabels() {
    const next = lodFor(target.z);
    if (next !== lod) {
      lod = next;
      root.dataset.lod = String(lod);
    }
    // Pins grow with the island: a tenth of its radius on screen, so marks
    // never crowd each other. Too small to read, they fall back to dots.
    const size = islands.length ? Math.exp(target.z) * islands[0].rx * 0.1 : 18;
    pin = size < 9.5 ? 0 : Math.round(Math.min(28, Math.max(12, size)));
    root.dataset.pins = pin ? 'mark' : 'dot';
    root.style.setProperty('--pin', `${pin || 6}px`);
    // Zoomed in on a small sheet there is room for names but not for the
    // proof line under each one.
    const brief = lod === 2 && size < 25;
    root.classList.toggle('is-brief', brief);

    const showProvinces = lod === 2 && !narrow();
    root.classList.toggle('show-provinces', showProvinces);
    if (lod === 0) {
      for (const isl of islands) isl.title.el.classList.remove('is-tucked');
      return;
    }

    const blocks = [];
    // Half a pin, plus its paper ring.
    const m = pin ? pin / 2 + 1.5 : 5;
    const gap = lod === 2 ? 6 : 3.5;
    // Panels that sit over the map are off limits.
    if (insets.left) blocks.push({ x: -999, y: -999, w: 999 + insets.left, h: vh + 1998 });
    if (insets.right) blocks.push({ x: vw - insets.right, y: -999, w: 999 + insets.right, h: vh + 1998 });
    if (insets.bottom) blocks.push({ x: -999, y: vh - insets.bottom, w: vw + 1998, h: insets.bottom + 999 });

    for (const isl of islands) {
      const [x, y] = project(isl.cx, isl.top, target);
      // Zoomed in, the index panel carries the island's name instead.
      let titled = !(lod === 2 && isl.name === focusFn);
      // A neighbour's name that would be cut by the frame, a panel or the key
      // reads as a stray fragment, so it steps aside until it fits whole.
      if (titled && focusFn && isl.name !== focusFn) {
        const bx = x - isl.title.w / 2;
        const by = y - isl.title.h;
        const barTop = vh - insets.bottom - (narrow() ? 0 : 84);
        titled = bx >= insets.left + 10 && bx + isl.title.w <= vw - insets.right - 10 && by >= insets.top + 8 && y <= barTop;
      }
      isl.title.el.classList.toggle('is-tucked', !titled);
      if (titled) blocks.push({ x: x - isl.title.w / 2, y: y - isl.title.h, w: isl.title.w, h: isl.title.h - 4 });
      if (showProvinces && isl.name === focusFn) {
        for (const pr of isl.provinces) {
          const [px, py] = project(pr.wx, pr.wy, target);
          const bx = pr.anchor === 'start' ? px : pr.anchor === 'end' ? px - pr.w : px - pr.w / 2;
          const by = pr.v === 'above' ? py - pr.h : pr.v === 'below' ? py : py - pr.h / 2;
          // A sub-category name the frame or a panel would cut is left out;
          // the index and the dossier both carry it.
          const fits = bx >= insets.left + 6 && bx + pr.w <= vw - insets.right - 6 && by >= insets.top + 4 && by + pr.h <= vh - insets.bottom - 4;
          pr.el.classList.toggle('is-cut', !fits);
          if (fits) blocks.push({ x: bx, y: by, w: pr.w, h: pr.h });
        }
      }
    }

    // Coastlines are soft obstacles: a name sits wholly on land or wholly in
    // the water wherever it can, as on a printed chart.
    const coast = [];
    for (const isl of islands) {
      const [ix, iy] = project(isl.cx, isl.cy, target);
      if (ix < -vw * 0.5 || ix > vw * 1.5 || iy < -vh * 0.5 || iy > vh * 1.5) continue;
      const every = Math.exp(target.z) > 1.4 ? 1 : 2;
      for (let i = 0; i < isl.coastPts.length; i += every) {
        const [x, y] = project(isl.coastPts[i][0], isl.coastPts[i][1], target);
        coast.push({ x: x - 2.5, y: y - 2.5, w: 5, h: 5 });
      }
    }

    const live = [];
    for (const p of places) {
      const [x, y] = project(p.wx, p.wy, target);
      p.tx = x;
      p.ty = y;
      const on = x > -60 && x < vw + 60 && y > -40 && y < vh + 40;
      if (on) blocks.push({ x: x - m, y: y - m, w: m * 2, h: m * 2, owner: p });
      if (on && !p.dim) live.push(p);
      else p.el.classList.add('no-label');
    }
    // Seat the focused island first, then ranked matches, then by position.
    live.sort(
      (a, b) =>
        Number(b.island.name === focusFn) - Number(a.island.name === focusFn) ||
        Number(ranks.has(b.v.id)) - Number(ranks.has(a.v.id)) ||
        a.ty - b.ty,
    );
    // Distance from a label's box to the centre of a pin.
    const reach = (r, o) => Math.hypot(Math.max(r.x - o.tx, 0, o.tx - r.x - r.w), Math.max(r.y - o.ty, 0, o.ty - r.y - r.h));
    // One pass over the pins in a given order. Nothing is drawn until the best
    // pass is known.
    const attempt = (order) => {
      const taken = [...blocks];
      const seats = new Map();
      const crowded = [];
      for (const p of order) {
        const { w, h } = p.sizes[brief ? 'brief' : lod];
        const [ix] = project(p.island.cx, p.island.cy, target);
        let sides = p.tx >= ix ? PREFER_E : PREFER_W;
        if (p.side) sides = [p.side, ...sides.filter((s) => s !== p.side)];
        let best = null;
        for (const side of sides) {
          const [dx, dy] = SIDES[side](w, h, m, gap);
          const rect = { x: p.tx + dx - 2, y: p.ty + dy - 1, w: w + 4, h: h + 2 };
          let cost = 0;
          for (const b of taken) if (b.owner !== p) cost += overlap(rect, b);
          // A name must read as its own pin's: nearer to it than to any other.
          // Use the label box itself for distance. The asymmetric collision
          // padding above made diagonal labels look closer to the wrong pin.
          const textBox = { x: p.tx + dx, y: p.ty + dy, w, h };
          const own = reach(textBox, p);
          if (live.some((o) => o !== p && reach(textBox, o) < own + 1)) cost += 80;
          if (rect.x < 0 || rect.x + rect.w > vw) cost += 80;
          const hard = cost;
          for (const c of coast) if (overlap(rect, c)) cost += 9;
          // Prefer staying inside the frame.
          if (rect.x < 4 || rect.x + rect.w > vw - 4 || rect.y < 4 || rect.y + rect.h > vh - 4) cost += 40;
          if (!best || cost < best.cost) best = { side, dx, dy, rect, cost, hard };
          if (cost === 0) break;
        }
        seats.set(p, best);
        // A label that cannot be seated cleanly steps aside until hover or zoom.
        if (best.hard > 60) crowded.push(p);
        else taken.push(best.rect);
      }
      return { seats, crowded };
    };
    // If a name is left without a seat, let it choose first and try again;
    // its neighbours usually have somewhere else to go.
    const matters = (r) => r.crowded.filter((p) => !focusFn || p.island.name === focusFn).length;
    let result = attempt(live);
    let order = live;
    for (let i = 0; i < 4 && matters(result); i++) {
      const first = result.crowded.filter((p) => !focusFn || p.island.name === focusFn);
      order = [...first, ...order.filter((p) => !first.includes(p))];
      const next = attempt(order);
      if (matters(next) < matters(result)) result = next;
      else if (matters(next)) order = [...next.crowded, ...order.filter((p) => !next.crowded.includes(p))];
    }
    for (const [p, best] of result.seats) {
      p.side = best.side;
      p.label.style.transform = `translate(${best.dx.toFixed(1)}px,${best.dy.toFixed(1)}px)`;
      p.label.dataset.side = best.side;
      p.el.classList.toggle('no-label', result.crowded.includes(p));
    }
  }

  // ---- State classes -------------------------------------------------------

  function applyFocus() {
    for (const isl of islands) {
      isl.g.classList.toggle('is-focus', isl.name === focusFn);
      isl.g.classList.toggle('is-away', Boolean(focusFn) && isl.name !== focusFn);
      isl.title.el.classList.toggle('is-away', Boolean(focusFn) && isl.name !== focusFn);
      isl.title.el.tabIndex = focusFn && isl.name !== focusFn ? -1 : 0;
      for (const pr of isl.provinces) pr.el.classList.toggle('is-on', isl.name === focusFn);
    }
    // Zoomed in, only this island's vendors are keyboard stops.
    for (const p of places) {
      p.el.classList.toggle('is-away', Boolean(focusFn) && p.island.name !== focusFn);
      p.el.tabIndex = focusFn && p.island.name !== focusFn ? -1 : 0;
    }
  }

  function applySaved() {
    for (const p of places) p.el.classList.toggle('is-saved', savedIds.has(p.v.id));
  }

  function applyFilter() {
    for (const isl of islands) isl.g.classList.toggle('is-out', Boolean(onlyFn) && isl.name !== onlyFn);
    for (const p of places) {
      p.dim = !filter(p.v);
      p.el.classList.toggle('is-dim', p.dim);
      const r = ranks.get(p.v.id);
      p.el.classList.toggle('is-ranked', Boolean(r));
      p.rank.textContent = r || '';
    }
    const lifted = root.dataset.lift;
    root.classList.toggle('has-lift', lifted !== undefined && lifted !== '');
  }

  // ---- Direct manipulation ---------------------------------------------------

  // After the camera moves under a resting pointer, wait for a real move
  // before showing any hover preview.
  let quiet = false;
  const pointers = new Map();
  let drag = null;
  let pinch = null;
  let suppressClick = false;

  root.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: target.z };
      drag = null;
    }
  });
  root.addEventListener('pointermove', (e) => {
    if (quiet && e.pointerType !== 'touch') {
      quiet = false;
      const el = e.target.closest?.('.place');
      if (el && !pointers.size) on.hover(el.dataset.id);
    }
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const rect = root.getBoundingClientRect();
      zoomAt((a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top, pinch.z + Math.log(Math.hypot(a.x - b.x, a.y - b.y) / pinch.d), true);
      suppressClick = true;
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      root.classList.add('is-dragging');
      try {
        root.setPointerCapture(e.pointerId);
      } catch {}
      on.hover(null);
    }
    const k = Math.exp(cam.z);
    const dx = (e.clientX - prev.x) / k;
    const dy = (e.clientY - prev.y) / k;
    cam.x = target.x = clampPan('x', target.x - dx);
    cam.y = target.y = clampPan('y', target.y - dy);
    cam.vx = cam.vy = 0;
    wake();
  });
  const endPointer = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (drag && drag.id === e.pointerId) {
      if (drag.moved) {
        suppressClick = true;
        root.classList.remove('is-dragging');
        seatLabels();
        setTimeout(() => (suppressClick = false), 0);
      }
      drag = null;
    }
    if (!pointers.size) setTimeout(() => (suppressClick = false), 0);
  };
  root.addEventListener('pointerup', endPointer);
  root.addEventListener('pointercancel', endPointer);
  root.addEventListener(
    'click',
    (e) => {
      if (suppressClick) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );

  function clampPan(axis, v) {
    const b = overviewBox();
    return axis === 'x' ? Math.min(b.x1 + 100, Math.max(b.x0 - 100, v)) : Math.min(b.y1 + 100, Math.max(b.y0 - 100, v));
  }

  function zoomAt(mx, my, z, direct = false) {
    const minZ = Math.log(overviewK * 0.85);
    const maxZ = Math.log(Math.max(detailK * 2.6, overviewK * 4));
    const nz = Math.min(maxZ, Math.max(minZ, z));
    const k0 = Math.exp(target.z);
    const k1 = Math.exp(nz);
    const wx = target.x + (mx - vw / 2) / k0;
    const wy = target.y + (my - vh / 2) / k0;
    target.x = clampPan('x', wx - (mx - vw / 2) / k1);
    target.y = clampPan('y', wy - (my - vh / 2) / k1);
    target.z = nz;
    if (direct) Object.assign(cam, target, { vx: 0, vy: 0, vz: 0 });
    if (focusFn && k1 < overviewK * 1.22) on.leaveFocus();
    else seatLabels();
    wake();
  }

  root.addEventListener(
    'wheel',
    (e) => {
      // A plain wheel scrolls the page. Ctrl or ⌘, or a trackpad pinch, zooms.
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      on.hover(null);
      const rect = root.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 16 : 1;
      const dz = -e.deltaY * unit * (Math.abs(e.deltaY) < 40 ? 0.012 : 0.0022);
      zoomAt(e.clientX - rect.left, e.clientY - rect.top, target.z + Math.max(-0.5, Math.min(0.5, dz)));
    },
    { passive: false },
  );

  // ---- Sizing ------------------------------------------------------------

  function resize() {
    const w = root.clientWidth;
    const h = root.clientHeight;
    if (!w || !h) return;
    const wasLandscape = vw / vh >= 1.15;
    const first = !islands.length;
    vw = w;
    vh = h;
    svgEl.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    if (first || wasLandscape !== vw / vh >= 1.15) build();
    calibrate();
    flyTo(lastScene, insets, { instant: true });
    render();
  }
  new ResizeObserver(resize).observe(root);

  return {
    flyTo,
    resize,
    step(dir) {
      zoomAt(insets.left + (vw - insets.left - insets.right) / 2, vh / 2, target.z + dir * 0.45);
    },
    setFocus(fn) {
      focusFn = fn;
      applyFocus();
    },
    setFilter(fn, nextRanks, liftName, nextOnlyFn) {
      filter = fn;
      ranks = nextRanks || new Map();
      onlyFn = nextOnlyFn || '';
      root.dataset.lift = liftName ? String(atlas.lifts.findIndex((l) => l.name === liftName)) : '';
      applyFilter();
      seatLabels();
    },
    setSaved(ids) {
      savedIds = new Set(ids);
      applySaved();
    },
    setSelected(id) {
      selectedId = id;
      for (const p of places) p.el.classList.toggle('is-selected', p.v.id === id);
    },
    setHot(id) {
      for (const p of places) p.el.classList.toggle('is-hot', p.v.id === id);
    },
    setHotSector(fn, sub) {
      for (const isl of islands) isl.sectors.forEach((sec, i) => isl.wedges[i].classList.toggle('is-hot', isl.name === fn && sec.sub === sub));
    },
    screenOf(id) {
      const p = places.find((x) => x.v.id === id);
      if (!p) return null;
      const [x, y] = project(p.wx, p.wy);
      return { x, y };
    },
    focusPlace(id) {
      places.find((x) => x.v.id === id)?.el.focus({ preventScroll: true });
    },
    // Label widths depend on the web fonts, which arrive after the first draw.
    refit() {
      measure();
      for (const p of places) p.side = '';
      resize();
      seatLabels();
    },
    pause(v) {
      paused = v;
      if (!v) {
        resize();
        wake();
      }
    },
    // One short entrance: the sheet settles from slightly too close.
    intro() {
      if (reduceMotion.matches) return;
      cam.z = target.z + 0.16;
      root.classList.add('is-intro');
      setTimeout(() => root.classList.remove('is-intro'), 1200);
      wake();
    },
    get lod() {
      return lod;
    },
    get dots() {
      return pin === 0;
    },
    get selected() {
      return selectedId;
    },
  };
}
