// Fixed codes and counts only. lbz-measure.js owns consent, attribution,
// delivery and duplicates, and is switched off on every public address.
export function track(event, props = {}) {
  try { return window.LBZ?.track(event, props) || false; } catch { return false; }
}

export function watchAdvisory(root) {
  for (const link of root.querySelectorAll('[data-cta]')) {
    try {
      window.LBZ?.watch(link, { placement: 'atlas_' + link.dataset.cta });
    } catch { /* never block navigation */ }
  }
}

export function sharedLink(url) {
  try { return window.LBZ?.shared(url) || url; } catch { return url; }
}

// Codes for each filter. Software a reader already owns is only ever "selected".
export function filterDetail(key, value, problem) {
  const filter = { fn: 'department', sub: 'problem', lift: 'effort', size: 'size', own: 'software', reset: 'reset' }[key];
  if (!value) return { filter, value: 'all' };
  if (key === 'own') return { filter, value: 'selected' };
  if (key === 'sub') return { filter, value: problem.slug.replaceAll('-', '_') };
  const codes = {
    'Finance & Accounting': 'finance', 'Marketing & AI Search': 'marketing',
    'Sales & Revenue': 'sales', 'Customer Support': 'support',
    'Legal & Compliance': 'legal', 'Product & Operations': 'operations',
    'Plug & Play': 'plug_play', 'Light IT': 'light_it', 'Moderate Integration': 'moderate',
    SMB: 'smb', 'Mid-Market': 'mid_market', Enterprise: 'enterprise',
  };
  return { filter, value: codes[value] };
}
