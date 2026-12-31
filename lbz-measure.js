/* Atlas measurement, version 2. Switched off on every public address.
 * It loads no analytics library, sends nothing by itself, and hands fixed codes
 * and counts to a bridge that only a local test provides. Vendor names, shortlists,
 * amounts, typed text and page addresses are never read into an event. */
(() => {
  'use strict';
  if (window.LBZ) return;
  const APPROVED = false;
  const SITE = 'aiatlas.liatbenzur.com';
  const PAGE = `https://${SITE}/`;
  const TEST_HOSTS = ['localhost', '127.0.0.1', '[::1]', 'aiatlas.liatbenzur.test'];
  const testing = TEST_HOSTS.includes(location.hostname);
  const off = Object.freeze({ track: () => false, watch() {}, shared: (u) => u, health: () => ({ state: 'disabled', issue: '' }) });
  window.LBZ = off;
  if (!testing && !(APPROVED && location.hostname === SITE)) return;

  const words = (s) => s.split(' ');
  const pick = (value, allowed, other = 'unknown') => (allowed.includes(value) ? value : other);

  // ---- The only values an event can carry -----------------------------------
  const REFERRERS = {
    'chatgpt.com': 'chatgpt', 'chat.openai.com': 'chatgpt', 'claude.ai': 'claude', 'gemini.google.com': 'gemini',
    'perplexity.ai': 'perplexity', 'copilot.microsoft.com': 'copilot', 'google.com': 'google', 'bing.com': 'bing',
    'duckduckgo.com': 'duckduckgo', 'linkedin.com': 'linkedin', 'lnkd.in': 'linkedin', 'x.com': 'x', 't.co': 'x', 'substack.com': 'substack',
  };
  const SOURCES = [...new Set([...Object.values(REFERRERS), ...words('newsletter kit direct referral shared internal unknown')])];
  const MEDIA = words('organic organic_social social ai_referral referral email direct cpc paid paid_social unknown');
  const CAMPAIGNS = words('vendor-costs-27q1 finance-model-27q1 promotion-27q1 discovery-test qa_verify unknown');
  const CREATIVES = words('price finder delayed baseline choose letter-v1 post_a test-a unknown');
  const ARRIVALS = words('tools_atlas tools_pricing services_vendor services_strategy home_tools nav_atlas post newsletter hero header footer related none');
  const OUR_LINKS = /^(tools_|services_|home_tools|nav_)/;
  const MARKERS = { shortlist: 'sh_at000001', profile: 'sh_at000002' };
  const PROBLEMS = words('spend_ap_automation financial_close_ar fp_a_planning aio_geo_search_visibility brand_content_video_ops abm_predictive_intent revenue_deal_intelligence outbound_data_enrichment inbound_ai_sdr_crm_agents autonomous_support_agents voice_ai_agent_assist helpdesk_crm_native_cx legal_ai_research_drafting contract_lifecycle_clm security_compliance_grc enterprise_search_workspace_ai workflow_agentic_automation procurement_it_service_ops');
  const CTAS = words('atlas_page atlas_shortlist atlas_finder_gap atlas_contracts atlas_comparison atlas_brief atlas_board');
  const MODES = words('map finder shortlist');
  const FIELDS = {
    mode: MODES, problem: PROBLEMS, filter: words('department problem effort size software reset'),
    value: [...PROBLEMS, ...words('finance marketing sales support legal operations plug_play light_it moderate smb mid_market enterprise selected all')],
    match_count: 47, count: 47, action: words('add remove clear undo adopt'), format: ['print'],
    placement: words('map finder shortlist link step pricing tool page profile'), kind: ['share'],
  };

  // Page hook -> [shared event name, kind of event, how often, fields, step]
  const EVENTS = {
    atlas_entry: ['atlas_view', 'product', 'page', 'mode', ''],
    view_selected: ['atlas_view_change', 'product', '', 'mode', ''],
    problem_selected: ['atlas_problem_select', 'product', '', 'problem', 'problem'],
    filter_applied: ['atlas_filter_apply', 'product', '', 'filter value match_count', 'filter'],
    zero_results: ['atlas_zero_results', 'product', '', 'filter', 'filter'],
    dossier_opened: ['atlas_profile_open', 'product', '', 'placement', 'profile'],
    shortlist_changed: ['atlas_shortlist_change', 'product', '', 'count action', 'shortlist'],
    comparison_opened: ['atlas_compare_open', 'product', '', 'count placement', 'comparison'],
    comparison_navigated: ['atlas_compare_navigate', 'product', 'page', 'placement', 'comparison'],
    guardrail_opened: ['atlas_pricing_open', 'product', '', 'placement', 'pricing'],
    calculator_used: ['atlas_calculator_use', 'product', 'session', '', 'calculator'],
    calculator_invalid: ['atlas_calculator_invalid', 'product', 'session', '', 'calculator'],
    brief_export_requested: ['atlas_brief_print_request', 'product', '', 'count format', 'brief'],
    experience_start: ['experience_start', 'product', 'session', '', 'started'],
    experience_complete: ['experience_complete', 'product', 'session', '', 'completed'],
    share_initiated: ['share_click', 'sharing', '', 'placement', 'share'],
    copy_succeeded: ['share_link_copied', 'sharing', '', 'placement', 'share'],
    copy_manual: ['atlas_copy_manual', 'sharing', '', 'placement', 'share'],
  };

  // ---- Consent, first touch and session ---------------------------------------
  // Host-only on purpose: no Domain attribute, so these cookies stay on the Atlas and
  // no other liatbenzur.com site can read them. Consent has to be given here too.
  const cookie = (name) => {
    const hits = document.cookie.split('; ').filter((x) => x.startsWith(name + '='));
    return hits.length === 1 ? hits[0].slice(name.length + 1) : hits.length ? null : '';
  };
  const setCookie = (name, value, seconds) => {
    document.cookie = `${name}=${encodeURIComponent(JSON.stringify(value))}; Path=/; Secure; SameSite=Lax; Max-Age=${seconds}`;
  };
  const allowed = () => {
    try {
      return window.LBZBridge?.version === 2 && window.LBZBridge.eligible() === true &&
        cookie('cmplz_statistics') === 'allow' && navigator.globalPrivacyControl !== true && navigator.doNotTrack !== '1';
    } catch { return false; }
  };
  const STORE = 'atlas_measure_v2';
  const HALF_HOUR = 1800000;
  let a = null;
  let issue = '';
  let accepted = 0;
  let agreed = false;

  function session() {
    let s = null;
    try { s = JSON.parse(sessionStorage.getItem(STORE)); } catch { /* start again */ }
    const age = Date.now() - s?.time;
    return s?.seen && s.origin && age >= 0 && age < HALF_HOUR ? s : { seen: {}, fresh: true };
  }
  function keep() {
    if (!a) return;
    try { sessionStorage.setItem(STORE, JSON.stringify({ time: Date.now(), seen: a.seen, origin: a.origin, started: a.started })); } catch { issue = 'no_session_storage'; }
  }

  // The first recorded source is never replaced. A link between our own sites is
  // "internal", and an address or cookie we can't read stays "unknown".
  function arrival(s) {
    const q = new URLSearchParams(location.search);
    const utm = (k, list) => pick((q.get(k) || '').toLowerCase(), list);
    let host = '';
    try { host = new URL(document.referrer).hostname.replace(/\.test$/, '.com'); } catch { /* none */ }
    const ours = host === location.hostname.replace(/\.test$/, '.com') || host === 'liatbenzur.com' || host.endsWith('.liatbenzur.com');
    const known = Object.keys(REFERRERS).sort((x, y) => y.length - x.length).find((r) => host === r || host.endsWith('.' + r));
    const placement = pick(q.get('placement'), ARRIVALS, q.has('placement') ? 'unknown' : 'none');
    const marker = Object.values(MARKERS).find((m) => m === q.get('share_ref')) || (q.get('via') === 'share' ? MARKERS.shortlist : '');
    const internal = !marker && (ours || (!host && OUR_LINKS.test(placement)));
    const tagged = !internal && !marker && q.has('utm_source');
    const source = marker ? 'shared' : internal ? 'internal' : tagged ? utm('utm_source', SOURCES) : known ? REFERRERS[known] : host ? 'referral' : 'direct';
    const medium = marker ? 'referral' : internal ? 'unknown' : tagged ? utm('utm_medium', MEDIA)
      : words('chatgpt claude gemini perplexity copilot').includes(source) ? 'ai_referral'
        : words('google bing duckduckgo').includes(source) ? 'organic'
          : words('linkedin x').includes(source) ? 'social' : source === 'direct' ? 'direct' : 'referral';
    const now = {
      orig_source: source, orig_medium: medium,
      orig_campaign: tagged ? utm('utm_campaign', CAMPAIGNS) : 'unknown', orig_content: tagged ? utm('utm_content', CREATIVES) : 'unknown',
      orig_landing_page: SITE + '/',
    };
    let first = {};
    const saved = cookie('lbz_orig');
    if (saved) { try { first = JSON.parse(decodeURIComponent(saved)) || {}; } catch { issue = 'unreadable_first_touch'; } }
    else if (saved === null) issue = 'unreadable_first_touch';
    else if (source !== 'internal') { first = now; setCookie('lbz_orig', now, 7776000); }
    return {
      marker,
      again: !s.fresh && !marker && !tagged,
      params: {
        orig_source: pick(first.orig_source, SOURCES), session_source: source, campaign: pick(first.orig_campaign, CAMPAIGNS),
        creative: pick(first.orig_content, CREATIVES), placement,
      },
    };
  }

  // ---- Sending -------------------------------------------------------------------
  async function deliver(record, owner, key) {
    for (let tries = 0; tries < 2; tries++) {
      try {
        const r = await window.LBZBridge.emit(record, owner.stop.signal);
        if (r?.event_id === record.event_id && (r.status === 'accepted' || r.status === 'duplicate')) { accepted++; return; }
        break;
      } catch { /* one more try with the same id */ }
      if (a !== owner || !allowed()) return;
    }
    if (a !== owner) return;
    issue = 'delivery_unconfirmed';
    if (key) { delete owner.seen[key]; keep(); }
  }
  function send(name, category, params = {}, key = '') {
    if (!a) return false;
    if (!allowed()) { sync(); return false; }
    if (key && a.seen[key]) return false;
    if (key) a.seen[key] = 1;
    keep();
    deliver(Object.freeze({
      event_id: crypto.randomUUID(), name,
      params: Object.freeze({
        website: SITE, product: 'atlas', page_id: 'atlas_index', event_category: category, ...a.origin,
        completion_stage: a.stage, commercial_destination: 'none', consent_status: 'granted',
        traffic_env: testing ? 'test' : 'production', debug_mode: testing, page_location: PAGE, ...params,
      }),
    }), a, key);
    return true;
  }
  const seconds = (ms) => Math.min(86400, Math.max(0, Math.floor(ms / 1000)));
  const journey = () => ({ experience_id: 'vendor_decision', duration_seconds: seconds(Date.now() - (a.started || Date.now())), active_seconds: seconds(a.ms - a.before) });
  const recipient = (what) => a?.marker && send('share_recipient_' + what, 'sharing', { experience_id: 'vendor_decision', share_ref: a.marker }, 'recipient_' + what);

  function track(hook, data = {}) {
    try {
      if (!a || !Object.hasOwn(EVENTS, hook)) return false;
      const [name, category, once, fields, step] = EVENTS[hook];
      const params = {};
      for (const f of fields ? words(fields) : []) {
        const rule = FIELDS[f];
        const v = data[f];
        if (typeof rule === 'number' ? Number.isInteger(v) && v >= 0 && v <= rule : rule.includes(v)) params[f === 'placement' ? 'atlas_area' : f] = v;
      }
      if (hook === 'experience_start') { if (!a.started) { a.started = Date.now(); a.before = a.ms + (a.looking ? performance.now() - a.last : 0); } a.stage = a.done ? 'completed' : 'started'; params.experience_id = 'vendor_decision'; }
      if (hook === 'experience_complete') { a.done = true; a.stage = 'completed'; Object.assign(params, journey()); }
      if (category === 'sharing') Object.assign(params, { experience_id: 'vendor_decision', share_channel: 'copy_link' });
      if (hook === 'copy_succeeded') params.share_ref = MARKERS[data.placement] || MARKERS.shortlist;
      if (step) a.step = step;
      const ok = send(name, category, params, once === 'session' ? name : once === 'page' ? `${name}:${a.id}` : '');
      if (hook === 'experience_start') recipient('engaged');
      if (hook === 'experience_complete') recipient('completed');
      return ok || (once === 'session' && !!a?.seen[name]);
    } catch { issue = 'event_rejected'; return false; }
  }

  // ---- Attention, invitations and leaving -----------------------------------------
  const looking = () => document.visibilityState === 'visible' && document.hasFocus();
  function tick() {
    if (!a) return;
    if (!allowed()) return sync();
    const now = performance.now();
    if (a.looking) a.ms += Math.min(2000, Math.max(0, now - a.last));
    a.last = now;
    a.looking = looking();
    const room = document.documentElement.scrollHeight - innerHeight;
    if (a.looking && room > 0) a.depth = Math.max(a.depth, Math.min(100, Math.floor((scrollY / room) * 100)));
    if (a.looking && (a.ms >= 30000 || (a.depth >= 50 && a.acted)) &&
      send('meaningful_engagement', 'engagement', { active_seconds: seconds(a.ms), scroll_bucket: a.depth < 50 ? 'under_50' : a.depth < 75 ? '50_74' : a.depth < 100 ? '75_99' : '100' }, 'engaged')) recipient('engaged');
  }

  const links = new WeakMap();
  const waits = new Map();
  let io = null;
  function invite(id, name) {
    if (!a) return;
    const params = { cta_id: id, placement: id, commercial_destination: 'advisory' };
    if (name === 'cta_impression') return send(name, 'engagement', params, `${name}:${id}:${a.id}`);
    const now = performance.now();
    if (now - (a.clicks[id] ?? -Infinity) < 1000) return;
    a.clicks[id] = now;
    if (send(name, 'engagement', { ...params, dest_host: 'liatbenzur.com' })) setCookie('lbz_last', { last_product: 'atlas', last_page: SITE + '/', last_cta: id, placement: id }, 1800);
  }
  function watch(el, { placement } = {}) {
    if (!el || !CTAS.includes(placement)) return;
    if (!links.has(el)) el.addEventListener('click', (e) => { if (e.isTrusted) invite(links.get(el), 'cta_click'); }, { capture: true });
    links.set(el, placement);
    io?.observe(el);
  }
  function look() {
    io?.disconnect();
    waits.forEach(clearTimeout);
    waits.clear();
    if (!a) return;
    io = new IntersectionObserver((seen) => {
      for (const e of seen) {
        clearTimeout(waits.get(e.target));
        waits.delete(e.target);
        if (e.intersectionRatio >= 0.5) waits.set(e.target, setTimeout(() => { if (looking() && e.target.isConnected) invite(links.get(e.target), 'cta_impression'); }, 1000));
      }
    }, { threshold: [0, 0.5] });
    for (const el of document.querySelectorAll('a[data-cta]')) if (links.has(el)) io.observe(el);
  }

  let timer = 0;
  function stop() {
    a?.stop.abort();
    a = null;
    clearInterval(timer);
    look();
  }
  function start() {
    const s = session();
    const from = arrival(s);
    agreed = true;
    a = {
      id: crypto.randomUUID().slice(0, 8), seen: s.seen, started: s.started || 0, done: !!s.seen.experience_complete, marker: from.marker,
      origin: from.again ? s.origin : from.params, stage: 'arrival', step: 'arrival', stop: new AbortController(), clicks: {},
      // before: attention paid before the first real action, left out of the journey's time
      ms: 0, before: 0, depth: 0, acted: false, last: performance.now(), looking: looking(),
    };
    let host = '';
    try { host = new URL(document.referrer).hostname; } catch { /* none */ }
    const known = Object.keys(REFERRERS).find((r) => host === r || host.endsWith('.' + r));
    send('page_view', 'acquisition', { page_referrer: known ? `https://${known}/` : '' });
    send('page_eligible_arrival', 'acquisition', { landing_flag: !!s.fresh });
    if (from.marker) send('share_link_opened', 'sharing', { experience_id: 'vendor_decision', share_ref: from.marker });
    look();
    timer = setInterval(tick, 500);
  }
  // Consent decides everything. Nothing from before it is sent, and withdrawing it
  // stops collection and deletes what this script stored.
  function sync() {
    const was = !!a;
    if (!allowed()) {
      stop();
      if (agreed) {
        agreed = false;
        try { sessionStorage.removeItem(STORE); } catch { /* nothing kept */ }
        setCookie('lbz_orig', {}, 0);
        setCookie('lbz_last', {}, 0);
      }
    } else if (!a) start();
    if (was !== !!a) window.dispatchEvent(new Event('lbz:consent'));
  }
  function shared(url) {
    if (!a || !allowed()) return url;
    try {
      const u = new URL(url);
      if (u.origin !== location.origin) return url;
      u.search = '?share_ref=' + (u.hash.startsWith('#shortlist=') ? MARKERS.shortlist : MARKERS.profile);
      return u.href;
    } catch { return url; }
  }

  window.LBZ = Object.freeze({ track, watch, shared, health: () => ({ state: a ? 'active' : 'disabled', issue, accepted }) });
  window.addEventListener('lbz:consent', () => { if (!!a !== allowed()) sync(); });
  window.cookieStore?.addEventListener('change', (e) => { if ([...e.changed, ...e.deleted].some((c) => c.name === 'cmplz_statistics')) sync(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) sync(); });
  window.addEventListener('pagehide', () => {
    if (!a) return;
    tick();
    if (a?.started && !a.done) send('experience_abandon', 'product', { ...journey(), last_step: a.step }, 'abandon:' + a.id);
    // Leave the last request running. The page gets one chance to finish it.
    a = null;
    clearInterval(timer);
    look();
  });
  for (const t of ['click', 'change', 'input']) document.addEventListener(t, (e) => { if (a && e.isTrusted) { a.acted = true; tick(); } }, true);
  document.addEventListener('visibilitychange', tick);
  for (const t of ['focus', 'blur']) window.addEventListener(t, tick);
  sync();
})();
