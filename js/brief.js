// The buying brief: the shortlist as a document to take into the meeting where
// the decision is made. It is drawn into #print-sheet, which only the print
// stylesheet shows.

import { markHtml } from './marks.js';
import { mixedMeasures, questionsFor } from './data.js';
import { contactUrl } from './contact.js';
import { differences, gaps, problemNotes } from './insight.js';

const RUNNING_LINE = 'Executive AI Vendor Shortlist · Curated by Liat Ben-Zur (aiatlas.liatbenzur.com)';
const HOME = 'https://aiatlas.liatbenzur.com/';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const bare = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const lower = (s) => s.replace(/^Under/, 'under');
const mark = (v) => markHtml(v).replace('decoding="async"', 'decoding="sync"');
const rating = (v) => (v.rating.score != null ? `${v.rating.score.toFixed(1)}/5 ${v.rating.lead}` : v.ratingText);
const blank = (label) => `<p class="ps-blank"><span>${label}</span></p>`;

function compareTable(vs) {
  const row = (label, cell) => `<tr><th scope="row">${label}</th>${vs.map((v) => `<td>${cell(v)}</td>`).join('')}</tr>`;
  return `
    <table class="ps-compare">
      <thead><tr><td></td>${vs.map((v) => `<th scope="col">${esc(v.name)}</th>`).join('')}</tr></thead>
      <tbody>
        ${row('Built for', (v) => esc(v.sub))}
        ${row('Effort', (v) => `${esc(v.lift)}, ${esc(lower(v.ttv.main))}`)}
        ${row('Pricing', (v) => esc(v.pricing) + (v.pricingCheck ? ' <em>Being rechecked.</em>' : ''))}
        ${row('Rating', (v) => esc(rating(v)))}
      </tbody>
    </table>`;
}

const points = (rows) => `<dl>${rows.map(([t, x]) => `<div class="ps-row"><dt>${esc(t)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>`;

function candidate(v, i) {
  const row = (label, inner, cls = '') => `<div class="ps-row ${cls}"><dt>${label}</dt><dd>${inner}</dd></div>`;
  return `
    <article class="ps-vendor">
      <header class="ps-head">${mark(v)}<div><h3>${i + 1}. ${esc(v.name)}</h3><p>${esc(v.problem)}</p></div></header>
      <dl>
        ${v.ownership ? row('Ownership', esc(v.ownership)) : ''}
        ${row(
          'Reported results',
          v.proofs
            .map(
              (p) => `<div class="ps-proof"><p><strong>${esc(p.customer)}.</strong> ${esc(p.outcome)}</p>
            <p class="ps-src">${p.attribution ? `${esc(p.attribution)}. ` : ''}Source: <a href="${esc(p.url)}">${esc(bare(p.url))}</a></p></div>`,
            )
            .join(''),
        )}
        ${row('Watch for', esc(v.watchout), 'ps-watch')}
        ${v.guardrails.length ? row('Contract risk', v.guardrails.map((g) => `<p>${esc(g.check)}</p>`).join('')) : ''}
        ${row('Ask them', `<ul>${questionsFor(v).map((q) => `<li>${esc(q)}</li>`).join('')}</ul>`)}
      </dl>
    </article>`;
}

// A one-column table, because table headers and footers are what every
// browser repeats on each printed page.
export function briefHtml(vs, atlas, { goal = '', url = HOME, notesFor = () => null } = {}) {
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const asks = problemNotes(vs, notesFor).filter((n) => !n.draft && n.ask);
  const goalOf = (sub) => atlas.subs.find((s) => s.name === sub)?.goal || sub;
  return `
    <table class="ps-table" role="presentation">
      <thead><tr><td><p class="ps-running">${esc(RUNNING_LINE)}</p></td></tr></thead>
      <tfoot><tr><td><p class="ps-running">${esc(RUNNING_LINE)}</p></td></tr></tfoot>
      <tbody><tr><td>
        <header class="ps-title">
          <h1>AI Vendor Buying Brief</h1>
          <p>${vs.length} ${vs.length === 1 ? 'vendor' : 'vendors'} from ${esc(atlas.meta.title)}, ${esc(atlas.meta.edition)}. Prepared ${esc(today)}.</p>
        </header>
        <section class="ps-sec">
          <h2>The problem</h2>
          ${goal ? `<p class="ps-goal">${esc(goal)}.</p>` : blank('What we need to fix')}
          ${blank('What it costs us today')}
          ${blank('Who decides, and by when')}
        </section>
        <section class="ps-sec">
          <h2>The candidates</h2>
          ${compareTable(vs.slice(0, 5))}
          ${vs.length > 5 ? `<p>${vs.length - 5} more on the pages that follow.</p>` : ''}
          ${mixedMeasures(vs) ? '<p><strong>Don’t compare containment with resolution.</strong> A 61% containment rate may be worse than a 51% resolution rate. Ask what happened to the customers who never got an answer.</p>' : ''}
        </section>
        ${vs.length > 1 ? `<section class="ps-sec"><h2>What separates them</h2>${points(differences(vs))}</section>` : ''}
        <section class="ps-sec"><h2>What you still don’t know</h2>${points(gaps(vs))}</section>
        ${
          asks.length
            ? `<section class="ps-sec"><h2>${asks.length === 1 ? 'The question to ask' : 'The questions to ask'}</h2>${asks
                .map(
                  (n) => `<div class="ps-ask">${asks.length > 1 ? `<p class="ps-src">${esc(goalOf(n.sub))}</p>` : ''}
              <p class="ps-goal">${n.askLabel === 'Ask the vendor' ? '' : `${esc(n.askLabel)}: `}${esc(n.ask)}</p>${n.why ? `<p>${esc(n.why)}</p>` : ''}
              ${points(n.rows.map(([k, x]) => [{ 'What to test in a pilot': 'In a pilot', 'When to look elsewhere': 'Look elsewhere' }[k] || k, x]))}</div>`,
                )
                .join('')}</section>`
            : ''
        }
        ${vs.map(candidate).join('')}
        <section class="ps-sec ps-pilot">
          <h2>What the pilot has to prove</h2>
          <p>Agree on these before anyone starts. A pilot without a number to beat tends to get extended, not judged.</p>
          ${blank('The number to beat, and today’s baseline')}
          ${blank('Whose real work we will test it on')}
          ${blank('What would make us stop')}
          <ul>${vs.map((v) => `<li>${esc(v.name)}: can it get close to the result reported at ${esc(v.proofs[0].customer)}, using your data and your people?</li>`).join('')}</ul>
        </section>
        <section class="ps-sec ps-end">
          <p>Most customer results here were published by the vendors. Ratings, prices and timelines change, so confirm them before you sign.</p>
          <p><strong>Have two proposals you can’t compare?</strong> Bring them to a 30-minute conversation. We’ll identify the assumptions most likely to change your decision. <a href="${esc(contactUrl('brief'))}">Review it with Liat</a>, or <a href="${esc(url)}">open this shortlist in the Atlas</a>.</p>
        </section>
      </td></tr></tbody>
    </table>`;
}
