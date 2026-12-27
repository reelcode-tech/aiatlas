// Loads vendors.json and derives everything the atlas draws.
// Nothing about a vendor, function, sub-category or lift level is written
// anywhere else: replace vendors.json and the map, finder and dossiers follow.

// Lightest to heaviest. A lift level in the data that is not listed here is
// added after these, in the order it first appears.
const LIFT_ORDER = ['Plug & Play', 'Light IT', 'Moderate Integration'];
const SIZE_ORDER = ['SMB', 'Mid-Market', 'Enterprise'];

// Plain-language gloss for the lift levels this atlas knows about.
const LIFT_GLOSS = {
  'Plug & Play': 'A business team switches it on. No IT ticket.',
  'Light IT': 'An admin connects a few systems, then the team runs it.',
  'Moderate Integration': 'A scoped project with IT and the vendor’s engineers.',
};
// Where each level sits on an island, lightest at the shore.
const TERRAIN = ['Shore', 'Slopes', 'Summit', 'Peak', 'Ridge'];

const asList = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const text = (x) => (typeof x === 'string' ? x.trim() : x == null ? '' : String(x));

function orderBy(values, known) {
  const seen = [...new Set(values)];
  return [...known.filter((k) => seen.includes(k)), ...seen.filter((s) => !known.includes(s))];
}

export function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function safeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch {
    return '';
  }
}

// "Vendor-reported: 97% of transactions auto-coded" -> who says so, and what.
function splitOutcome(s) {
  const m = /^([A-Z][A-Za-z\- ]{2,38}):\s+(.+)$/s.exec(s);
  if (!m) return { attribution: '', statement: s };
  const statement = m[2].charAt(0).toUpperCase() + m[2].slice(1);
  return { attribution: m[1], statement };
}

// "4–6 months (G2 user average: ~5 months)" -> headline and footnote.
function splitNote(s) {
  const m = /^(.*?)\s*\((.+)\)\s*$/.exec(s);
  return m && m[1] ? { main: m[1], note: m[2] } : { main: s, note: '' };
}

function parseRating(s) {
  const parts = s.split(/;\s*/).filter(Boolean);
  const m = /(\d(?:\.\d+)?)\s*\/\s*5(?!\.\d)/.exec(parts[0] || '');
  const reviews = /\(([\d,]+)\+?/.exec(parts[0] || '');
  return {
    score: m ? Number(m[1]) : null,
    reviews: reviews ? Number(reviews[1].replace(/,/g, '')) : 0,
    // The words after the score, e.g. "on G2 (2,611 reviews, Dec 2026)".
    lead: m ? parts[0].replace(m[0], '').trim() : parts[0] || '',
    more: parts.slice(1),
  };
}

// Rough weeks-to-live, used only to summarise a lift level in the key.
function weeksRange(s) {
  const head = s.split('(')[0];
  const unit = /month/i.test(head) ? 4.345 : 1;
  const nums = (head.match(/\d+(?:\.\d+)?/g) || []).map((n) => Number(n) * unit);
  if (/under/i.test(head) && nums.length) return [0, nums[0]];
  if (!nums.length) return null;
  return [Math.min(...nums), Math.max(...nums)];
}

function describeWeeks(lo, hi) {
  const fmt = (w) => {
    if (w >= 8.6) return `${Math.round(w / 4.345)} months`;
    const n = Math.max(1, Math.round(w));
    return `${n} ${n === 1 ? 'week' : 'weeks'}`;
  };
  return lo <= 0 ? `${fmt(hi)} or less` : `${fmt(lo)} to ${fmt(hi)}`;
}

export async function loadAtlas(url = 'vendors.json') {
  let res;
  try {
    res = await fetch(url, { cache: 'no-cache' });
  } catch {
    throw new Error(`Could not reach ${url}. Check that the file sits next to index.html.`);
  }
  if (!res.ok) throw new Error(`Could not load ${url} (HTTP ${res.status}).`);
  let raw;
  try {
    raw = await res.json();
  } catch {
    throw new Error(`${url} is not valid JSON. Run it through a JSON validator and reload.`);
  }
  return derive(raw);
}

export function derive(raw) {
  // Accept either { metadata, pricing_guardrails, vendors } or a bare array.
  const meta = (!Array.isArray(raw) && raw.metadata) || {};
  const rows = Array.isArray(raw) ? raw : asList(raw.vendors);
  const guardrails = Array.isArray(raw) ? [] : asList(raw.pricing_guardrails);

  const skipped = [];
  const vendors = [];
  for (const r of rows) {
    const proofs = asList(r.proof_points)
      .map((p) => {
        const url = safeUrl(text(p.source_url));
        const { attribution, statement } = splitOutcome(text(p.measurable_outcome));
        return {
          customer: text(p.customer_name),
          useCase: text(p.use_case),
          outcome: statement,
          attribution,
          url,
          domain: domainOf(url),
        };
      })
      .filter((p) => p.customer && p.outcome && p.url);
    // The atlas is proof-first: a vendor with no sourced proof point is not drawn.
    if (!text(r.id) || !text(r.name) || !text(r.primary_function) || !proofs.length) {
      skipped.push(text(r.name) || text(r.id) || '(unnamed row)');
      continue;
    }
    const ttv = splitNote(text(r.time_to_value));
    vendors.push({
      id: text(r.id),
      name: text(r.name),
      url: safeUrl(text(r.website_url)),
      domain: domainOf(text(r.website_url)) || text(r.logo_domain),
      fn: text(r.primary_function),
      sub: text(r.sub_category) || 'General',
      type: text(r.vendor_type),
      maturity: text(r.stage_or_maturity),
      problem: text(r.one_line_problem_solved),
      sizes: asList(r.target_company_size).map(text),
      lift: text(r.no_dev_team_lift) || 'Unspecified',
      ttv,
      weeks: weeksRange(text(r.time_to_value)),
      ratingText: text(r.public_rating),
      rating: parseRating(text(r.public_rating)),
      pricing: text(r.pricing_model),
      proofs,
      watchout: text(r.advisor_watchout),
      // Optional mark at assets/marks/<id>.png; the monogram stands in without one.
      mark: `assets/marks/${encodeURIComponent(text(r.id))}.png`,
      mono: monogram(text(r.name)),
      tone: [...text(r.id)].reduce((n, c) => n + c.charCodeAt(0), 0) % 3,
    });
  }

  const lifts = orderBy(vendors.map((v) => v.lift), LIFT_ORDER);
  const sizes = orderBy(vendors.flatMap((v) => v.sizes), SIZE_ORDER);
  const types = orderBy(vendors.map((v) => v.type), ['AI-Native Specialist', 'Incumbent Giant']);

  // Function and sub-category order comes from metadata when it is there.
  const fnNames = orderBy(vendors.map((v) => v.fn), asList(meta.functions).map((f) => text(f.name)));
  const functions = fnNames.map((name) => {
    const mine = vendors.filter((v) => v.fn === name);
    const declared = asList(asList(meta.functions).find((f) => text(f.name) === name)?.sub_categories).map(text);
    const subs = orderBy(mine.map((v) => v.sub), declared).map((sub) => ({
      name: sub,
      vendors: mine.filter((v) => v.sub === sub),
    }));
    return { name, vendors: mine, subs };
  });

  for (const v of vendors) {
    v.liftIndex = lifts.indexOf(v.lift);
    v.guardrails = guardrails
      .filter((g) => asList(g.representative_vendors).map(text).includes(v.name))
      .map((g) => ({ model: text(g.commercial_model), check: text(g.advisor_check), benefit: text(g.primary_benefit) }));
  }

  const liftInfo = lifts.map((name, i) => {
    const mine = vendors.filter((v) => v.lift === name);
    const ranges = mine.map((v) => v.weeks).filter(Boolean);
    const lo = ranges.length ? Math.min(...ranges.map((r) => r[0])) : null;
    const hi = ranges.length ? Math.max(...ranges.map((r) => r[1])) : null;
    return {
      name,
      index: i,
      count: mine.length,
      terrain: TERRAIN[i] || `Level ${i + 1}`,
      gloss: LIFT_GLOSS[name] || '',
      typical: lo == null ? '' : describeWeeks(lo, hi),
    };
  });

  const proofCount = vendors.reduce((n, v) => n + v.proofs.length, 0);
  const title = text(meta.title) || 'Executive AI Vendor Atlas';

  return {
    meta: {
      title: /^the\s/i.test(title) ? title : `The ${title}`,
      subtitle: text(meta.subtitle),
      edition: formatEdition(text(meta.version)),
      updated: formatMonth(text(meta.last_updated)),
      method: text(meta.methodology_note),
    },
    vendors,
    byId: new Map(vendors.map((v) => [v.id, v])),
    functions,
    lifts: liftInfo,
    sizes,
    types: types.map((name) => ({ name, count: vendors.filter((v) => v.type === name).length })),
    guardrails: guardrails.map((g) => ({
      model: text(g.commercial_model),
      vendors: asList(g.representative_vendors).map(text),
      // Names that match a vendor in this edition link to its dossier.
      members: asList(g.representative_vendors).map((n) => ({ name: text(n), vendor: vendors.find((v) => v.name === text(n)) || null })),
      benefit: text(g.primary_benefit),
      check: text(g.advisor_check),
    })),
    proofCount,
    skipped,
  };
}

// Two characters to stand in for a missing mark: "Thomson Reuters CoCounsel"
// gives TR, "Vic.ai" gives VA, "Ramp" gives RA.
function monogram(name) {
  const words = name.replace(/\(.*?\)/g, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!words.length) return '?';
  const pick = words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2);
  return pick.toUpperCase();
}

function formatEdition(v) {
  const m = /^(\d{4})-Q([1-4])$/i.exec(v);
  if (/^\d{4}-\d{2}$/.test(v)) return `${formatMonth(v)} edition`;
  return m ? `Q${m[2]} ${m[1]} edition` : v ? `${v} edition` : '';
}

function formatMonth(v) {
  const m = /^(\d{4})-(\d{2})$/.exec(v);
  if (!m) return v;
  const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${names[Number(m[2]) - 1] || ''} ${m[1]}`.trim();
}

// ---- Finder -----------------------------------------------------------

export const emptyQuery = () => ({ fn: '', sub: '', lift: '', size: '' });
export const hasQuery = (q) => Boolean(q.fn || q.sub || q.lift || q.size);

// Strict test used to narrow the map.
export function matches(v, q) {
  return (
    (!q.fn || v.fn === q.fn) &&
    (!q.sub || v.sub === q.sub) &&
    (!q.lift || v.lift === q.lift) &&
    (!q.size || v.sizes.includes(q.size))
  );
}

// Ranked shortlist for the side-by-side view: strict matches first, then the
// nearest options, each carrying an honest note on where it departs from the ask.
export function shortlist(atlas, q, max = 5, min = 3) {
  const wantLift = q.lift ? atlas.lifts.findIndex((l) => l.name === q.lift) : -1;
  const pool = atlas.vendors.filter((v) => !q.fn || v.fn === q.fn);
  const scored = pool.map((v) => {
    const notes = [];
    let score = 0;
    if (q.sub) {
      if (v.sub === q.sub) score += 100;
      else notes.push(`A neighbouring category: ${v.sub}`);
    }
    if (wantLift >= 0) {
      const d = v.liftIndex - wantLift;
      if (d === 0) score += 40;
      else if (d < 0) {
        score += 26;
        notes.push(`Lighter lift than you asked for (${v.lift})`);
      } else {
        score += Math.max(0, 14 - 10 * (d - 1));
        notes.push(`Heavier lift than you asked for (${v.lift})`);
      }
    }
    if (q.size) {
      if (v.sizes.includes(q.size)) score += 30;
      else notes.push(`Built for ${v.sizes.join(' and ')}, not ${q.size}`);
    }
    // Public rating leads; review volume only breaks near-ties.
    score += (v.rating.score || 4) * 6 + Math.min(3, Math.log10(v.rating.reviews + 1));
    return { vendor: v, score, notes, strict: matches(v, q) };
  });
  scored.sort((a, b) => Number(b.strict) - Number(a.strict) || b.score - a.score || a.vendor.name.localeCompare(b.vendor.name));
  const strictCount = scored.filter((s) => s.strict).length;
  const take = Math.min(scored.length, Math.max(min, Math.min(max, strictCount)));
  return { items: scored.slice(0, take), strictCount, total: scored.length };
}
