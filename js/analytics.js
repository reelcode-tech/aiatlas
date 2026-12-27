// Analytics hook. The atlas reports these events, and only when PostHog has
// been switched on in index.html; without it every call here does nothing.
// Which vendors a reader opens, saves or shares is never sent.
//
//   profile_opened         function, via
//   finder_used            function, problem, effort, size, matches
//   shortlist_started      count (once a visit, when a second vendor is saved)
//   shortlist_exported     count
//   shortlist_shared       count
//   pricing_opened         via
//   calculator_used
//   advisory_cta_clicked   placement, with_shortlist (true or false)

export function track(event, props = {}) {
  try {
    window.posthog?.capture?.(event, props);
  } catch {
    /* analytics must never get in the reader's way */
  }
}
