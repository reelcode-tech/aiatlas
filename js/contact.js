// The advisory link. It opens the contact form on liatbenzur.com and says which
// tool and which invitation the reader came from. `lab_inquiry` picks the matching
// option in the form's "What can I help with?" list. There are no utm_ tags: on a
// link between our own sites they would replace the source that brought the reader.

const FORM = 'https://liatbenzur.com/contact-lbz-advisory/';

// The form reads its fields from the web address, and that page's analytics record
// the address. Until liatbenzur.com removes the names before its analytics load,
// they stay out of the link and the reader pastes the shortlist link instead.
export const NAMES_IN_LINK = false;

// `category` is one of the Atlas's own problem codes, or nothing. It is never a vendor.
export function contactUrl(placement, vendorNames = [], category = '') {
  const q = new URLSearchParams({
    lab_source: 'executive-ai-vendor-atlas',
    lab_topic: 'ai-vendor-evaluation',
    lab_inquiry: 'AI vendor evaluation',
    placement: `atlas_${placement}`,
  });
  if (category) q.set('lab_category', category);
  if (NAMES_IN_LINK && vendorNames.length) q.set('lab_scenario', `Shortlist: ${vendorNames.join(', ')}`);
  return `${FORM}?${q}#lab-session`;
}
