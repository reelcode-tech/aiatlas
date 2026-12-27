// The advisory link. It opens the contact form on liatbenzur.com and tells it
// where the reader came from. The names of shortlisted vendors go along only
// when the reader ticks the box. `lab_inquiry` picks the matching option in
// the form's "What can I help with?" list, once that option exists there.

const FORM = 'https://liatbenzur.com/contact-lbz-advisory/';

export function contactUrl(placement, vendorNames = []) {
  const q = new URLSearchParams({
    lab_source: 'executive-ai-vendor-atlas',
    lab_topic: 'ai-vendor-evaluation',
    lab_inquiry: 'AI vendor evaluation',
    utm_source: 'aiatlas',
    utm_medium: 'tool',
    utm_campaign: 'vendor-atlas',
    utm_content: placement,
  });
  if (vendorNames.length) q.set('lab_scenario', `Shortlist: ${vendorNames.join(', ')}`);
  return `${FORM}?${q}#lab-session`;
}
