// What a published price adds up to at three sizes. Multiplication only: the amount,
// plan and sizes come from "list_price" in vendors.json, and the source is the
// vendor's own pricing page. A vendor that prices by quote gets no figure here.
// Never estimate one.

const usd = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const byUse = (p) => p.unit === 'resolved conversation';

export function yearly(p) {
  return p.sizes.map((n) => ({
    size: `${n.toLocaleString('en-US')} ${byUse(p) ? 'resolved a month' : `${p.unit}s`}`,
    cost: `${usd(p.amount * n * 12)} a year`,
  }));
}

const rate = (p) => (byUse(p) ? `$${p.amount} for each ${p.unit}` : `$${p.amount} a month for each ${p.unit}${p.billed === 'yearly' ? ', billed yearly' : ''}`);

export function basis(p) {
  const count = byUse(p) || p.unit === 'agent' ? '' : 'Count the people who’ll use it, not everyone you employ. ';
  return `${p.plan} at the published ${rate(p)}. It leaves out ${p.excludes}. ${count}Your quote may differ.`;
}

// The printed comparison has narrow columns.
export const briefBasis = (p) => `${p.plan}, ${rate(p)}. Leaves out ${p.excludes}.`;
