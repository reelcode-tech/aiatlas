/* LBZ Performance 1.0.0. Measurement is disabled on every distributed host.
 * No SDK, network calls, storage, DOM scraping, arbitrary payloads or clipboard reads.
 * The local QA bridge accepts only synthetic traffic. A new signed-off build is
 * required to enable a real adapter. The host must also opt in per event. */
(() => {
  'use strict';
  if (window.LBZ) return;
  const product = document.currentScript?.dataset.lbzProduct;
  const sites = {atlas:'aiatlas.liatbenzur.com', superskills:'superskills.liatbenzur.com'};
  if (!Object.hasOwn(sites, product)) return;
  const local = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  const productionApproved = false;
  const words = str => str.split(' ');
  const discoveries = words('shop cash review deck rewind credit friday briefing market attention bracken_quay board workshop');
  const path = location.pathname.replace(/\/index\.html$/,'/').replace(/^\/|\/$/g,'');
  const page = product === 'atlas' ? 'atlas' : !path ? 'home' :
    path === 'investigations/attention' ? 'attention' :
    path === 'investigations/bracken-quay' ? 'bracken_quay' :
    discoveries.includes(path) ? path : null;
  const inert = Object.freeze({track:()=>false,watch:()=>{},shared:u=>u,health:()=>({state:'disabled'})});
  if (!page || (!local && (!productionApproved || location.hostname!==sites[product]))) {
    window.LBZ = inert;
    return;
  }
  const problems = words('spend_ap_automation financial_close_ar fp_a_planning aio_geo_search_visibility brand_content_video_ops abm_predictive_intent revenue_deal_intelligence outbound_data_enrichment inbound_ai_sdr_crm_agents autonomous_support_agents voice_ai_agent_assist helpdesk_crm_native_cx legal_ai_research_drafting contract_lifecycle_clm security_compliance_grc enterprise_search_workspace_ai workflow_agentic_automation procurement_it_service_ops');
  const placements=words('featured collection hype changes inline related team header footer guide investigation hero practice map finder shortlist link step pricing tool page profile advisory_page advisory_shortlist advisory_finder_gap advisory_contracts');
  const destinations=words('newsletter advisory board_advisory workshop speaking book leadership_lab essay discovery vendor_evaluation');
  const fields={
    discovery:discoveries,position:5,placement:placements,destination:destinations,
    kind:words('saved simulation calculator share team prompt sample checklist'), mode:words('map finder shortlist'),
    filter:words('department problem effort size software reset'), value:[...problems,...words('finance marketing sales support legal operations plug_play light_it moderate smb mid_market enterprise selected all')],problem:problems,
    match_count:47,count:47,action:words('add remove clear undo adopt'),format:['print'],stage:['comparison','brief','result','investigation']
  };
  const defs = {
    cta_impression:'placement destination discovery position',cta_click:'placement destination discovery position',
    discovery_selected:'discovery position placement',example_interaction:'discovery',result_viewed:'discovery kind',
    instructions_opened:'discovery',sample_requested:'discovery',investigation_completed:'discovery',
    experience_start:'discovery',experience_complete:'discovery stage',
    share_initiated:'discovery kind placement',copy_succeeded:'discovery kind placement',copy_manual:'discovery kind placement',
    atlas_entry:'mode',view_selected:'mode',filter_applied:'filter value match_count',problem_selected:'problem',
    zero_results:'filter',dossier_opened:'placement',shortlist_changed:'count action',
    comparison_opened:'count placement',comparison_navigated:'placement',
    guardrail_opened:'placement',calculator_used:'',calculator_invalid:'',brief_export_requested:'format count'
  };
  const categories={acquisition:'eligible_arrival return_arrival atlas_entry',distribution:'share_initiated copy_succeeded copy_manual shared_arrival recipient_engaged recipient_completed',commercial:'cta_impression cta_click',journey:'meaningful_engagement active_time journey_exit experience_start experience_complete investigation_completed',adoption:'instructions_opened sample_requested brief_export_requested'};
  const category=name=>Object.keys(categories).find(k=>words(categories[k]).includes(name))||'interaction';
  const dimension=(v,allowed)=>allowed.includes(v)?v:'unknown';
  const channels=words('organic_search linkedin email direct referral paid ai shared');
  const referrers={'linkedin.com':'linkedin','lnkd.in':'linkedin','google.com':'organic_search','bing.com':'organic_search','duckduckgo.com':'organic_search','chatgpt.com':'ai','chat.openai.com':'ai','claude.ai':'ai','gemini.google.com':'ai','perplexity.ai':'ai'};
  const safeRef=()=>{
    try{
      const host=new URL(document.referrer).hostname;
      if (host==='liatbenzur.com'||host.endsWith('.liatbenzur.com')||host===location.hostname)return 'internal';
      return Object.keys(referrers).sort((a,b)=>b.length-a.length).find(r=>host===r || host.endsWith('.'+r)) || 'other';
    }catch{return 'unknown'}
  };
  const registry={
    campaign:words('vendor-costs-27q1 finance-model-27q1 promotion-27q1 vendor-costs-2027q1 discovery-test lbz-qa'),creative:words('price finder delayed baseline choose resolution-v1 letter-v1 test-a'),
    entry_placement:words('tools_atlas tools_superskills services_vendor post newsletter hero'),
    source:words('linkedin newsletter kit google bing chatgpt claude gemini perplexity direct referral shared'),
    medium:words('organic_social email organic referral cpc paid_social paid direct')
  };
  const safeCode=(value,key)=>dimension(value,registry[key]);
  function acquisition(context){
    const q=new URLSearchParams(location.search), ref=safeRef(),shared=q.get('via')==='share';
    const src=safeCode(q.get('utm_source')?.toLowerCase(),'source'),medium=safeCode(q.get('utm_medium')?.toLowerCase(),'medium');
    const external=src!=='unknown' && ref!=='internal';
    let session=dimension(context.session_source,channels);
    if(shared)session='shared';
    else if(external && ['paid','paid_social','cpc'].includes(medium))session='paid';
    else if(external && src==='linkedin')session='linkedin';
    else if(external && medium==='organic' && ['google','bing'].includes(src))session='organic_search';
    else if(external && ['newsletter','kit'].includes(src))session='email';
    else if(external && ['chatgpt','claude','gemini','perplexity'].includes(src))session='ai';
    else if(ref!=='unknown'&&ref!=='internal')session=referrers[ref]||'referral';
    const source=shared?'shared':external?src:safeCode(context.source,'source');
    const sessionCampaign=shared?'unknown':external?safeCode(q.get('utm_campaign'),'campaign'):safeCode(context.campaign,'campaign');
    const creative=shared?'unknown':external?safeCode(q.get('utm_content'),'creative'):safeCode(context.creative,'creative');
    const cleanFirst = (k,localValue)=>context.first_touch_known===true?safeCode(context['original_'+k],k):context.new_session===true&&context.visitor_type==='new'?localValue:'unknown';
    return {
      original_source:context.first_touch_known===true?dimension(context.original_source,channels):context.new_session===true&&context.visitor_type==='new'?session:'unknown',
      original_campaign:cleanFirst('campaign',sessionCampaign),original_creative:cleanFirst('creative',creative),
      original_medium:cleanFirst('medium',shared?'referral':external?medium:safeCode(context.medium,'medium')),
      session_source:session,source,medium:shared?'referral':external?medium:safeCode(context.medium,'medium'),
      referring_domain:ref,campaign:sessionCampaign,creative,
      entry_placement:shared?'unknown':safeCode(q.get('placement')||context.entry_placement,'entry_placement'),
      landing_page:dimension(context.landing_page,[...discoveries,'home','atlas','essay','services','speaking','tools','lab'])!=='unknown'?context.landing_page:context.new_session===true?page:'unknown',
      visitor_type:dimension(context.visitor_type,['new','returning']),
      device:innerWidth<600?'phone':innerWidth<=1024?'tablet':'desktop',
      country:dimension(context.country,words('US CA GB IN AU FR DE ES NL IL SG JP BR MX IT')),
      geography:dimension(context.geography,words('north_america europe asia_pacific middle_east africa latin_america')),
      shared
    };
  }
  let active=null, issue='', watchers=new WeakMap(), observer=null, timer;
  const stop=()=>{active=null;clearInterval(timer);observer?.disconnect();observer=null};
  function read(){
    try{
      const bridge=window.LBZBridge;
      if (!bridge || bridge.version!==1 || typeof bridge.emit!=='function')return null;
      const c=bridge.context();
      if(c?.consent!=='granted'||c.internal!==false||c.bot!==false||navigator.globalPrivacyControl===true||navigator.doNotTrack==='1')return null;
      if(local ? c.classification!=='test' : c.classification!=='production'||navigator.webdriver)return null;
      return {bridge,c};
    }catch{issue='context_error';return null}
  }
  const localDay=dt=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(dt);
  function send(name,props={}){
    const live=read(), a=active;
    if(!live||!a||a.bridge!==live.bridge){stop();return false}
    const dt=new Date();
    const record=Object.freeze({
      schema:'lbz_1',event_id:crypto.randomUUID(),timestamp:dt.toISOString(),reporting_date:localDay(dt),
      website:sites[product],product,page_id:page,event_name:name,event_category:category(name),
      classification:local?'test':'production',consent:'granted',...a.meta,
      stage:a.step, ...props
    });
    const fail=()=>{if(active===a)issue='delivery_unconfirmed'};
    try{
      const ack=a.bridge.emit(record);
      if(ack===true)return true;
      if(ack && typeof ack.then==='function'){ack.then(v=>{if(v!==true)fail()},fail);return true}
    }catch{}
    fail();return false;
  }
  function once(name,props={},key=name){
    if(!active||active.seen.has(key))return false;
    active.seen.add(key);return send(name,props);
  }
  function engage(){
    if(!active||active.engaged)return;
    active.engaged=true;
    once('meaningful_engagement');
    if(active?.meta.shared)once('recipient_engaged');
  }
  function tick(){
    if(!active)return;
    if(!read()){stop();return}
    const now=performance.now(),a=active;
    if(a.visible)a.ms+=Math.max(0,Math.min(now-a.last,5000));
    a.visible=document.visibilityState==='visible' && document.hasFocus();a.last=now;
    if(a.ms>=10000)engage();
    if(a.ms>=a.sent+30000)flush();
  }
  function flush(){
    const a=active;if(!a)return;
    const secs=Math.floor((a.ms-a.sent)/1000);if(secs>=1){a.sent+=secs*1000;send('active_time',{active_seconds:secs})}
  }
  function end(){
    tick();flush();
    if(active)once('journey_exit',{completed:active.complete});
    stop()
  }
  const oncePerPage=new Set(words('experience_start experience_complete investigation_completed atlas_entry calculator_used calculator_invalid'));
  const steps={discovery_selected:'selected',experience_start:'started',example_interaction:'example',result_viewed:'result',instructions_opened:'instructions',sample_requested:'sample',share_initiated:'share',experience_complete:'completed',investigation_completed:'completed',cta_click:'outbound',shortlist_changed:'shortlist',comparison_opened:'comparison',guardrail_opened:'pricing',calculator_used:'calculator',calculator_invalid:'calculator',dossier_opened:'dossier',problem_selected:'problem',view_selected:'view',filter_applied:'filter',brief_export_requested:'brief'};
  function track(name,data={}){
    try{
      if(!active||!Object.hasOwn(defs,name)||typeof name!=='string'||!data||typeof data!=='object')return false;
      const safe={};
      for(const key of words(defs[name])){
        if(!key||!Object.hasOwn(data,key))continue;
        const spec=fields[key],value=data[key];
        if(typeof spec==='number' ? Number.isInteger(value)&&value>=(key==='position'?1:0)&&value<=spec : spec.includes(value))safe[key]=value;
      }
      if(product==='superskills'&&discoveries.includes(page)&&!safe.discovery)safe.discovery=page;
      if(oncePerPage.has(name)&&active.seen.has(name))return false;
      if(steps[name])active.step=steps[name];
      const ok=oncePerPage.has(name)?once(name,safe):send(name,safe);
      if(!active)return false;
      if(!['atlas_entry','cta_impression','view_selected','copy_manual','calculator_invalid','zero_results','result_viewed'].includes(name))engage();
      if(active && name==='experience_complete'){
        active.complete=true;if(active.meta.shared)once('recipient_completed');
      }
      return ok
    }catch{issue='event_rejected';return false}
  }
  function watch(el,props){
    if(!el || !fields.destination.includes(props?.destination)||!fields.placement.includes(props?.placement))return;
    if(!watchers.has(el))el.addEventListener('click',()=>{if(watchers.has(el))track('cta_click',watchers.get(el))},{capture:true});
    watchers.set(el,{placement:props.placement,destination:props.destination,discovery:props.discovery,position:props.position});
    observer?.observe(el);
  }
  function start(){
    const live=read();
    if(!live){stop();return}
    if(active && live.bridge===active.bridge)return;
    stop();issue='';
    active={meta:acquisition(live.c),bridge:live.bridge,seen:new Set(),step:'arrival',ms:0,last:performance.now(),sent:0,visible:document.visibilityState==='visible'&&document.hasFocus(),complete:false,engaged:false};
    once('eligible_arrival');
    if(active?.meta.shared)once('shared_arrival');
    if(active?.meta.visitor_type==='returning')once('return_arrival');
    if(!active)return;
    if(typeof IntersectionObserver!=='undefined'){
      observer=new IntersectionObserver(entries=>{
        for(const x of entries){
          const p=watchers.get(x.target);
          if(p&&x.isIntersecting&&x.intersectionRatio>=.5&&document.visibilityState==='visible'){
            const k=[p.placement,p.destination,p.discovery,p.position].join('/');
            if(!active||active.seen.has(k))continue;
            active.seen.add(k);track('cta_impression',p)
          }
        }
      },{threshold:[.5]});
      document.querySelectorAll('a,button').forEach(el=>{if(watchers.has(el))observer.observe(el)});
    }
    timer=setInterval(tick,2000);
  }
  function shared(url){
    try{
      if(typeof url!=='string'||!active||!read())return url;
      const u=new URL(url,location.href);
      if(u.origin!==location.origin)return url;
      u.search='?via=share';return u.href
    }catch{return url}
  }
  window.LBZ=Object.freeze({track,watch,shared,health:()=>({state:issue|| (active?'active':'disabled')})});
  window.addEventListener('lbz:consent',start);
  window.addEventListener('pageshow',start);
  window.addEventListener('pagehide',end);
  document.addEventListener('visibilitychange',()=>{tick();if(document.hidden)flush()});
  window.addEventListener('focus',tick);window.addEventListener('blur',tick);
  start();
})();
