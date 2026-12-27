// The printed brief: the reader's shortlist set as a document for paper or
// PDF. It is drawn into #print-sheet, which only the print stylesheet shows.

import { markHtml } from './marks.js';

const RUNNING_LINE = 'Executive AI Vendor Shortlist · Curated by Liat Ben-Zur (atlas.liatbenzur.com)';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const bare = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const lower = (s) => s.replace(/^Under/, 'under');

function finalist(v, i) {
  const row = (label, inner, cls = '') => `<div class="ps-row ${cls}"><dt>${label}</dt><dd>${inner}</dd></div>`;
  const rating = v.rating.score != null ? `<strong>${v.rating.score.toFixed(1)}/5</strong> ${esc(v.rating.lead)}` : esc(v.ratingText);
  return `
    <article class="ps-vendor">
      <header class="ps-head">
        ${markHtml(v).replace('decoding="async"', 'decoding="sync"')}
        <div><h2>${i + 1}. ${esc(v.name)}</h2><p>${esc(v.fn)}, ${esc(v.sub)}. ${esc(v.type)}.</p></div>
      </header>
      <p class="ps-problem">${esc(v.problem)}</p>
      <dl>
        ${row(
          v.proofs.length > 1 ? 'Proof points' : 'Proof point',
          v.proofs
            .map(
              (p) => `
          <div class="ps-proof">
            <p><strong>${esc(p.customer)}.</strong> ${esc(p.outcome)}</p>
            <p class="ps-src">${p.attribution ? `${esc(p.attribution)}. ` : ''}Source: <a href="${esc(p.url)}">${esc(bare(p.url))}</a></p>
          </div>`,
            )
            .join(''),
        )}
        ${row('Lift', `<strong>${esc(v.lift)}</strong>, live in ${esc(lower(v.ttv.main))}`)}
        ${row('Rating', `${rating}. ${esc(v.maturity)}`)}
        ${row('Watch-out', esc(v.watchout), 'ps-watch')}
        ${row('Pricing', `${esc(v.pricing)}${v.guardrails.map((g) => `<p class="ps-guard"><strong>Pricing guardrail, ${esc(g.model)}:</strong> ${esc(g.check)}</p>`).join('')}`)}
      </dl>
    </article>`;
}

// A one-column table, because table headers and footers are what every
// browser repeats on each printed page.
export function briefHtml(vendors, meta) {
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return `
    <table class="ps-table" role="presentation">
      <thead><tr><td><p class="ps-running">${esc(RUNNING_LINE)}</p></td></tr></thead>
      <tfoot><tr><td><p class="ps-running">${esc(RUNNING_LINE)}</p></td></tr></tfoot>
      <tbody><tr><td>
        <header class="ps-title">
          <h1>Executive AI Vendor Shortlist</h1>
          <p>${vendors.length} ${vendors.length === 1 ? 'finalist' : 'finalists'} from ${esc(meta.title)}, ${esc(meta.edition)}. Prepared ${esc(today)}.</p>
        </header>
        ${vendors.map(finalist).join('')}
        ${meta.method ? `<p class="ps-method">${esc(meta.method)}</p>` : ''}
      </td></tr></tbody>
    </table>`;
}
