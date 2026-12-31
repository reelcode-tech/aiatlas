// For a director asked to approve a vendor management has chosen. They won't run
// the comparison; they need to know whether management did. The panel and the
// one-page print share these questions.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// [the question, what sits behind it, when to press further]
export const BOARD_QUESTIONS = [
  ['Which number will this change, and by when?', 'You want today’s figure, the target and the date. A customer story from the vendor isn’t a forecast for your company.', 'the only evidence came from the vendor.'],
  ['Who else did you consider, and why did they lose?', 'One proposal is a recommendation. It isn’t a comparison.', 'nobody else was asked for a price.'],
  ['What will it cost over two years, including our own people?', 'Setup, add-ons and staff time often sit outside the quote.', 'the figure covers licenses only.'],
  ['What happens when it’s wrong, and who answers for it?', 'Ask what data the vendor will hold, who checks the AI’s work and who pays for a costly mistake.', 'the answer is “the vendor handles that.”'],
  ['What result would make us stop?', 'Agree on it before the pilot starts, while nobody has a project to defend.', 'the plan only says what happens if it works.'],
];

export function boardHtml() {
  return `<ol class="settle board-qs">${BOARD_QUESTIONS.map(([q, why, press]) => `<li><strong>${esc(q)}</strong><p>${esc(why)}</p><p>Press further if ${esc(press)}</p></li>`).join('')}</ol>`;
}

// One page for the board papers, with room to write the answers.
export function boardSheetHtml(s, { ask, url }) {
  const line = '<p class="ps-blank"><span>Management’s answer</span></p>';
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return `
    <div class="ps-board ps-sec">
      <header class="ps-title"><h1>Before the board approves it</h1><p>${s ? `${esc(s.buying)}. ` : ''}Questions for management, from the Executive AI Vendor Atlas. Prepared ${esc(today)}.</p></header>
      ${BOARD_QUESTIONS.map(([q, why, press], i) => `<section class="ps-ask"><p class="ps-goal">${i + 1}. ${esc(q)}</p><p>${esc(why)} Press further if ${esc(press)}</p>${line}</section>`).join('')}
      ${ask && !ask.draft ? `<section class="ps-ask"><p class="ps-goal">${BOARD_QUESTIONS.length + 1}. ${esc(ask.askLabel)}: ${esc(ask.ask)}</p>${ask.why ? `<p>${esc(ask.why)}</p>` : ''}${line}</section>` : ''}
      <p class="ps-src">Curated by Liat Ben-Zur. <a href="${esc(url)}">${esc(url.replace('https://', ''))}</a></p>
    </div>`;
}
