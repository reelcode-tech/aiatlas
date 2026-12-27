// Product events carry controlled taxonomy and counts only. The shared
// bridge owns eligibility, consent, attribution, delivery and deduplication.
export function track(event, props = {}) {
  try { return window.LBZ?.track(event, props) || false; } catch { return false; }
}

export function watchAdvisory(root) {
  for (const link of root.querySelectorAll('[data-cta]')) {
    try {
      window.LBZ?.watch(link, { placement: 'advisory_' + link.dataset.cta, destination: 'vendor_evaluation' });
    } catch { /* never block navigation */ }
  }
}

export function sharedLink(url) {
  try { return window.LBZ?.shared(url) || url; } catch { return url; }
}

// Do not use free text or vendor/software names in event properties.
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
