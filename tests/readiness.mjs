// Pure business logic and deployment safety, no installation or network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { derive, emptyQuery, shortlist, matches } from '../js/data.js';
import { briefHtml } from '../js/brief.js';
import { effort, differences, gaps } from '../js/insight.js';
import { annualCost, calculatorHtml, wireCalculator } from '../js/calculator.js';
import { filterDetail } from '../js/analytics.js';
import { contactUrl } from '../js/contact.js';
const read = p => fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const data=JSON.parse(read('vendors.json')), guide=JSON.parse(read('guidance.json')), atlas=derive(data,guide);
assert.equal(atlas.vendors.length,47);
const ids=atlas.vendors.map(v=>v.id);
assert.equal(new Set(ids).size,47);
assert.equal(atlas.subs.length,18);
const summary=new Map(), list=(names)=>names.length<2?names[0]:names.slice(0,-1).join(', ')+' and '+names.at(-1);
let permutations=0, mixed=0;
function test(vs) {
  const key=vs.map(v=>v.id).sort().join('/');
  if(vs.length===1){assert.deepEqual(differences(vs),[]);permutations++;return}
  const got=JSON.stringify([differences(vs),gaps(vs)]), line=effort(vs);
  assert.ok(!/undefined|NaN|null/.test(got),got);
  if(summary.has(key)) assert.equal(got,summary.get(key),key);
  else summary.set(key,got);
  const ratings=new Set(vs.map(v=>v.liftIndex));
  if(ratings.size===1)assert.ok(line.includes('effort alone won’t separate them.'));
  else {
    for (const [level,label] of [[Math.max(...ratings),'highest'],[Math.min(...ratings),'lowest']]) {
      const names=vs.filter(v=>v.liftIndex===level).sort((a,b)=>a.name.localeCompare(b.name,'en')).map(v=>`${v.name} (${v.ttv.main.replace(/^Under/,'under')})`);
      assert.ok(line.includes(list(names)+(names.length===1?' has':' tie for')+' the '+label+(label==='lowest'?' implementation effort rating':' (')),line);
      if(names.length>1)mixed++;
    }
  }
  permutations++;
}
for(const a of atlas.vendors) {
  test([a]);
  for(const b of atlas.vendors) if(b!==a) {
    test([a,b]);
    for(const c of atlas.vendors) if(c!==a&&c!==b)test([a,b,c]);
  }
}
assert.equal(permutations,47+47*46+47*46*45);
console.log('PASS every distinct ordered 1, 2 and 3 vendor selection',permutations,'including',mixed,'with unequal ratings and tied extremes.');
const pool=[...new Set(atlas.vendors.map(v=>v.liftIndex))].flatMap(n=>atlas.vendors.filter(v=>v.liftIndex===n).slice(0,2));
function all(vs,chosen=[]){
 if(!vs.length){test(chosen);return}
 for(const v of vs)all(vs.filter(w=>w!==v),[...chosen,v])
}
all(pool);test(atlas.vendors);test([...atlas.vendors].reverse());
console.log('PASS two of each rating in all 720 orders, plus full list forward/backward');
let tested=0,zeros=0;
for(const sub of atlas.subs)for(const lift of ['',...atlas.lifts.map(v=>v.name)])for(const size of ['',...atlas.sizes]){
  const q={...emptyQuery(),sub:sub.name,fn:sub.fn,lift,size}, got=shortlist(atlas,q);
  const expected=atlas.vendors.filter(v=>v.sub===q.sub&&(!size||v.sizes.includes(size))&&(!lift||lift===v.lift));
  assert.equal(got.total,expected.length);assert.equal(got.items.length,Math.min(expected.length,4));
  assert.ok(got.items.every(v=>matches(v,q)));
  assert.deepEqual(got.items.map(v=>v.id).filter(id=>!expected.some(v=>v.id===id)),[]);
  tested++;if(!got.total)zeros++;
}
console.log('PASS',tested,'problem/effort/size combinations incl',zeros,'zero results');
for(const key of ['fn','sub','lift','size','own'])for(const v of atlas.vendors){
 let val=key==='size'?v.sizes[0]:key==='own'?v.name:v[key];
 const detail=filterDetail(key,val,atlas.subs.find(s=>s.name===val));
 assert.ok(detail.value&&read('lbz-measure.js').includes(detail.value),JSON.stringify([key,detail]));
 if(key==='own')assert.equal(detail.value,'selected');
}
for(const placement of ['page','shortlist','contracts','finder_gap']){
 const normal=new URL(contactUrl(placement));
 assert.equal(normal.hostname,'liatbenzur.com');assert.equal(normal.hash,'#lab-session');
 assert.equal(normal.searchParams.get('utm_content'),placement);assert.equal(normal.searchParams.get('lab_inquiry'),'AI vendor evaluation');
 assert.equal(normal.searchParams.has('lab_scenario'),false);
}
assert.equal(new URL(contactUrl('shortlist',['Example A','Example B'])).searchParams.get('lab_scenario'),'Shortlist: Example A, Example B');
console.log('PASS all taxonomy codes and 4 advisory routes. No network requests, form dispatch or CRM writes.');
const baseline={volume:100000,rate:60,price:1};
assert.equal(annualCost(baseline),720000);
for(const [field,vec] of Object.entries({
 volume:[-1,0.01,100000001],rate:[-0.01,100.01,0.005],price:[-1,1000.01,0.001]
})){
 for(const value of [...vec,null,undefined,NaN,Infinity,'',false,'100'])assert.equal(annualCost({...baseline,[field]:value}),null);
 assert.equal(annualCost({...baseline,[field]:0}),0);
}
assert.equal(annualCost({volume:1e8,rate:100,price:1000}),1200000000000);
assert.ok(Math.abs(annualCost({volume:12345,rate:20.25,price:2.01})-12345*2025*201*12/1e6)<1e-9);
assert.match(calculatorHtml(),/AI customer support/);
const dom={},handlers={};
for(const q of [...calculatorHtml().matchAll(/id="([^"]+)"/g)].map(m=>'#'+m[1]).concat('.calc-out')){
 dom[q]={ hidden:false, textContent:'', valueAsNumber:baseline[q.split('-')[1]],validity:{valid:true}, setAttribute(k,v){this[k]=v}, getAttribute(k){return this[k]},matches:()=>true };
}
let use=0,bad=0;
wireCalculator({querySelector:q=>dom[q],addEventListener:(k,f)=>handlers[k]=f},()=>use++,()=>bad++);
assert.equal(dom['#calc-now'].textContent,'$720,000');
for(const [field,val]of [['volume',NaN],['price',Infinity],['rate',101],['volume',.25],['rate',-1],['price',.001]]){
 const target=dom['#calc-'+field];target.valueAsNumber=val;
 handlers.input({target});handlers.change({target});handlers.focusout({target});
 assert.equal(target['aria-invalid'],'true');assert.equal(dom['#calc-'+field+'-error'].hidden,false);
 assert.equal(dom['.calc-out'].hidden,true); for(const n of ['now','double','lost'])assert.equal(dom['#calc-'+n].textContent,'');
 target.valueAsNumber=baseline[field]; handlers.input({target});
 assert.equal(dom['.calc-out'].hidden,false);assert.equal(dom['#calc-now'].textContent,'$720,000');
}
assert.equal(bad,12);assert.equal(use,6);
console.log('PASS support usage calculator bounds/precision, zero, blank, nonfinite, stale-result suppression, accessible errors, recovery, callbacks before period deduplication.');
const fixes = [
 ['Prodigy Education',/86%.*previously took.*two to three days/,/eliminating/],
 ['Countsy',/78%.*95%.*under two minutes/,/84%|<2-week/],
 ['Panasonic Automotive',/four days.*expected.*about three weeks/,/saved/],
 ['Regal Rexnord',/one month.*2,000 employee inquiries/,/30 minutes/]
];
for(const [customer,included,excluded] of fixes){
 const v=atlas.vendors.find(v=>v.proofs.some(p=>p.customer===customer));
 const p=v.proofs.find(p=>p.customer===customer);
 assert.match(p.outcome,included);assert.doesNotMatch(p.outcome,excluded);
 assert.match(p.url,/^https:\/\//);
 const html=briefHtml([v],atlas,{goal:'',url:'https://aiatlas.liatbenzur.com/',notesFor:()=>null});
 assert.ok(html.includes(p.customer)&&html.includes(p.outcome)&&html.includes('Curated by Liat Ben-Zur'),customer);
}
for(const v of atlas.vendors)assert.ok(read(v.mark).length>0);
assert.equal(read('index.html').includes('phc_'),false);assert.equal(read('lbz-measure.js').includes('const productionApproved = false'),true);
assert.ok(read('index.html').indexOf('lbz-measure.js')<read('index.html').indexOf('js/main.js'));
console.log('PASS four corrected outcomes flow into brief HTML. All 47 marks present. No legacy activation snippet. Production telemetry off.');
