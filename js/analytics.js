// Analytics hook. The atlas reports four events, and only when PostHog has
// been switched on in index.html; without it every call here does nothing.
//
//   dossier_opened         vendor_id, vendor, function, via
//   finder_used            function, problem, lift, size, matches
//   shortlist_exported     count, vendor_ids
//   advisory_cta_clicked   placement

export function track(event, props = {}) {
  try {
    window.posthog?.capture?.(event, props);
  } catch {
    /* analytics must never get in the reader's way */
  }
}
