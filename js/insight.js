// What separates the vendors on a shortlist, and what nobody has shown yet.
// Every sentence is worked out from the profiles. Names are always listed
// alphabetically, so the order a reader picked them in never changes the advice.

import { sharedProblem } from './data.js';

const byName = (vs) => [...vs].sort((a, b) => a.name.localeCompare(b.name));
const listAnd = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const names = (vs) => listAnd(byName(vs).map((v) => v.name));
const live = (v) => v.ttv.main.replace(/^(Under|About)/, (w) => w.toLowerCase());
const withTimes = (vs) => listAnd(byName(vs).map((v) => `${v.name} (${live(v)})`));
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const word = (n) => WORDS[n] || String(n);
const hasHave = (vs) => (vs.length === 1 ? 'has' : 'have');
const extremes = (vs, get) => {
  const all = vs.map(get);
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  return { lo, hi, low: vs.filter((v) => get(v) === lo), high: vs.filter((v) => get(v) === hi) };
};

// A price in the profile is either listed somewhere a buyer can check, a third
// party's estimate, or missing. "Missing" is about the Atlas, not the vendor.
export function priceKind(v) {
  if (!/\$/.test(v.pricing)) return 'none';
  return /third-party|vendr|median|reported average/i.test(v.pricing) ? 'estimate' : 'listed';
}

// Ratings only. Launch times sit beside the names and never break a tie.
export function effort(vs) {
  const { lo, hi, low, high } = extremes(vs, (v) => v.liftIndex);
  if (lo === hi)
    return `${vs.length === 2 ? 'Both' : `All ${word(vs.length)}`} are rated ${vs[0].lift}, so effort alone won’t separate them. Typical launch times: ${withTimes(vs)}. Ask how much of your team’s time each one needs.`;
  const least = low.length === 1 ? `${withTimes(low)} has` : `${withTimes(low)} tie for`;
  const most = high.length === 1 ? `${withTimes(high)} has` : `${withTimes(high)} tie for`;
  return `${least} the lowest implementation effort rating (${low[0].lift}). ${most} the highest (${high[0].lift}). Ask each vendor how much staff time you’ll need before you compare license fees.`;
}

function price(vs) {
  const listed = vs.filter((v) => priceKind(v) === 'listed');
  const rest = vs.filter((v) => priceKind(v) !== 'listed');
  if (!rest.length) return `There is a listed price for ${vs.length === 2 ? 'both' : 'all of them'}. They don’t all charge for the same thing, so work out each annual bill at your volume.`;
  if (!listed.length) return 'There is no listed price for any of them. Ask for every quote at the same volume, or you won’t be able to compare them.';
  return `There is a listed price for ${names(listed)}, but check which plan and what size of company it’s for. It may not be the price you’ll pay. You’ll need a quote from ${names(rest)}. Ask for it at the same volume.`;
}

function ratings(vs) {
  const rated = vs.filter((v) => v.rating.score != null);
  if (rated.length < 2) return '';
  const { lo, hi, low, high } = extremes(rated, (v) => v.rating.score);
  const out = [];
  if (lo === hi) out.push(`${rated.length === vs.length ? (vs.length === 2 ? 'Both' : `All ${word(vs.length)}`) : names(rated)} are rated ${hi.toFixed(1)} out of 5. The ratings won’t decide this.`);
  else if (hi - lo < 0.25) out.push(`They run from ${lo.toFixed(1)} to ${hi.toFixed(1)} out of 5. A gap that small shouldn’t decide anything.`);
  else out.push(`${names(high)} ${hasHave(high)} the highest at ${hi.toFixed(1)} out of 5. ${names(low)} ${hasHave(low)} the lowest at ${lo.toFixed(1)}. Read the critical reviews before you act on it.`);
  const counted = rated.filter((v) => v.rating.reviews);
  if (counted.length > 1) {
    const n = extremes(counted, (v) => v.rating.reviews);
    if (n.hi >= n.lo * 10) out.push(`${names(n.high)} ${hasHave(n.high)} ${n.hi.toLocaleString('en-US')} reviews. ${names(n.low)} ${hasHave(n.low)} ${n.lo.toLocaleString('en-US')}.`);
  }
  return out.join(' ');
}

// [title, sentence] pairs, most useful first.
export function differences(vs) {
  if (vs.length < 2) return [];
  const problems = sharedProblem(vs) ? 1 : new Set(vs.map((v) => v.sub)).size;
  // Quotes and ratings only compare between vendors that solve the same problem.
  const same = problems === 1;
  return [
    problems > 1 ? ['This is more than one decision', `These vendors solve ${word(problems)} different problems. Decide which problem to pay for first, then compare the vendors that solve it.`] : null,
    ['Work for your team', effort(vs)],
    ['Price', same ? price(vs) : ''],
    ['Public ratings', same ? ratings(vs) : ''],
  ].filter((x) => x && x[1]);
}

export function gaps(vs) {
  const pick = (test) => vs.filter(test);
  const out = [];
  const say = (group, line) => group.length && out.push(line(group));
  const results = vs.flatMap((v) => v.proofs);
  if (results.every((p) => /^(vendor|partner)-reported/i.test(p.attribution)))
    out.push(['Independent results', `${results.length === 1 ? 'The customer result here was' : 'Every customer result here was'} published by the vendor or a partner. Ask for a customer you can call without the vendor on the line.`]);
  say(pick((v) => priceKind(v) === 'none'), (g) => ['A price', `The Atlas has no dollar figure for ${names(g)}. Get one in writing before the next demo.`]);
  say(pick((v) => priceKind(v) === 'estimate'), (g) => ['A price from the vendor', `The figure shown for ${names(g)} is a third party’s estimate. Don’t budget on it.`]);
  say(pick((v) => v.pricingCheck), (g) => ['A confirmed price', `The listed price for ${names(g)} is being rechecked.`]);
  say(pick((v) => v.rating.score == null), (g) => ['A public rating', `${names(g)} ${hasHave(g)} no public rating of ${g.length === 1 ? 'its' : 'their'} own.`]);
  say(pick((v) => v.rating.reviews > 0 && v.rating.reviews < 50), (g) => ['Enough reviews', `${listAnd(byName(g).map((v) => `${v.name} (${v.rating.reviews})`))} ${hasHave(g)} fewer than 50 public reviews. Rely on reference calls instead.`]);
  say(pick((v) => v.proofs.length === 1), (g) => ['A second customer', `The Atlas found one customer example for ${g.length > 1 ? 'each of ' : ''}${names(g)}. Ask for another at a company your size.`]);
  say(pick((v) => v.ownership), (g) => ['Who will own it', `${names(g)} ${hasHave(g)} a recent or pending ownership change. Ask who will run the product in a year, and what happens to your price.`]);
  return out;
}

// The one question to ask for each problem on the list, once per problem.
export function problemNotes(vs, notesFor) {
  const seen = new Map();
  for (const v of vs) if (!seen.has(v.notesSub)) seen.set(v.notesSub, notesFor(v));
  return [...seen].filter(([, n]) => n).map(([sub, n]) => ({ sub, ...n }));
}
