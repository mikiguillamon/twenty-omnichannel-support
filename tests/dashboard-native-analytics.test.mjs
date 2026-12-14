import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyNativeFailure, createNativePlan } from '../src/lib/dashboard-native-analytics.ts';
import { summarize } from '../src/lib/dashboard-analytics.ts';
import { makeWidget } from '../src/lib/dashboard-model.ts';
import { defaultAnalysisQuery } from '../src/lib/dashboard-advanced-config.ts';

const source={key:'submissions',label:'Encuestas',fields:new Map([
  ['createdAt',{key:'createdAt',column:'createdAt',label:'Fecha',kind:'dateTime',metadataType:'DATE_TIME'}],
  ['score',{key:'score',column:'score',label:'Nota',kind:'number',metadataType:'NUMBER'}],
  ['quality',{key:'quality',column:'quality',label:'Calidad',kind:'rating',metadataType:'RATING'}],
  ['branch',{key:'branch',column:'branch',label:'Sede',kind:'select',metadataType:'SELECT',options:[{value:'NORTH',label:'Norte'},{value:'SOUTH',label:'Sur'}]}],
  ['tags',{key:'tags',column:'tags',label:'Etiquetas',kind:'array',metadataType:'ARRAY'}],
])};
const all={key:'all'};
const base=(kind='kpi')=>({...makeWidget(kind,'submissions'),dateField:'',compare:false});
const row=(tuple,count,values={})=>({groupByDimensionValues:tuple,totalCount:String(count),...values});
const metrics=[{aggregation:'avg',field:'score',label:'Atención'},{aggregation:'avg',field:'quality',label:'Calidad'}];

test('native analysis uses the same label preference and invalidates the resolved result',async()=>{
  const widget={...base('analysis'),query:{...defaultAnalysisQuery(),metrics:[{...metrics[0],label:''},metrics[1]]}};
  const visible=createNativePlan(source,widget,all);
  const hidden=createNativePlan(source,{...widget,query:{...widget.query,showMetricOperation:false}},all);
  assert(visible&&hidden);
  assert.notEqual(hidden.signature,visible.signature);
  const api={async get(){return [row([],2,{avgScore:8,avgQuality:4})];}};
  assert.deepEqual((await visible.execute(api)).analysis.rows.map(row=>row.label),['Mean: Nota','Calidad']);
  assert.deepEqual((await hidden.execute(api)).analysis.rows.map(row=>row.label),['Nota','Calidad']);
});

test('the answers widget uses the complete native partition and excludes empty answers',async()=>{
  const plan=createNativePlan(source,{...base('answers'),groupBy:'branch',aggregation:'avg',valueField:'score'},all);
  assert(plan);
  const result=await plan.execute({async get(_path,{query}){
    assert.deepEqual(JSON.parse(query.aggregate),['totalCount']);
    return JSON.parse(query.group_by).length?[row(['SOUTH'],3),row([null],1),row(['NORTH'],2)]:[row([],6)];
  }});
  assert.deepEqual(result.summary.points,[{name:'Norte',value:null},{name:'Sur',value:null}]);
});

test('a summary chart starts its grouped read before the independent total returns',async()=>{
  const plan=createNativePlan(source,{...base('donut'),groupBy:'branch'},all);
  const calls=[];
  let releaseTotal;
  const total=new Promise(resolve=>{releaseTotal=resolve;});
  const running=plan.execute({get(_path,{query}){
    const grouped=JSON.parse(query.group_by).length>0;
    calls.push(grouped?'groups':'total');
    return grouped?Promise.resolve([row(['NORTH'],4),row(['SOUTH'],2)]):total;
  }});
  const started=[...calls];
  releaseTotal([row([],6)]);
  const {summary}=await running;
  assert.deepEqual(started,['total','groups']);
  assert.equal(summary.total,6);
  assert.deepEqual(summary.points,[{name:'Norte',value:4},{name:'Sur',value:2}]);
});

test('an optional grouped response cannot turn an empty chart into an error',async()=>{
  const plan=createNativePlan(source,{...base('donut'),groupBy:'branch'},all);
  const {summary}=await plan.execute({async get(_path,{query}){
    if(JSON.parse(query.group_by).length)throw Error('group request failed');
    return [row([],0)];
  }});
  assert.equal(summary.total,0);
  assert.deepEqual(summary.points,[]);
});

test('multiple survey averages run in Twenty across more than 3000 records without record reads',async()=>{
  const plan=createNativePlan(source,{...base('analysis'),query:{...defaultAnalysisQuery(),metrics}},all);
  assert(plan);
  let calls=0;
  const result=await plan.execute({async get(path,{query}){
    calls++;
    assert.equal(path,'/rest/submissions/groupBy');
    assert.deepEqual(JSON.parse(query.group_by),[]);
    assert.deepEqual(JSON.parse(query.aggregate),['totalCount','avgScore','avgQuality']);
    assert.equal(query.limit,1);
    return [row([],120000,{avgScore:'8.4',avgQuality:'4.25'})];
  }});
  assert.equal(calls,1);
  assert.equal(result.kind,'analysis');
  assert.equal(result.analysis.recordCount,120000);
  assert.deepEqual(result.analysis.rows.map(r=>r.values),[[8.4],[4.25]]);
});
test('native grouped query verifies complete partitions and preserves missing means',async()=>{
  const w={...base('analysis'),query:{...defaultAnalysisQuery(),mode:'grouped',dimensions:['branch'],metrics,includeEmpty:true}};
  const plan=createNativePlan(source,w,all);
  const api={async get(path,{query}){
    const dimensions=JSON.parse(query.group_by);
    if(!dimensions.length)return [row([],15000,{avgScore:'8',avgQuality:'4'})];
    assert.deepEqual(dimensions,[{branch:true}]);
    return [row(['NORTH'],10000,{avgScore:'9',avgQuality:'4.5'}),row(['SOUTH'],4000,{avgScore:'6',avgQuality:'3'}),row([null],1000,{avgScore:null,avgQuality:null})];
  }};
  const result=await plan.execute(api);
  assert.equal(result.analysis.recordCount,15000);
  assert.deepEqual(result.analysis.rows.map(r=>[r.label,r.values]),[['Norte',[9,4.5]],['Sur',[6,3]],['Unanswered',[null,null]]]);
  await assert.rejects(plan.execute({async get(path,opts){const rows=await api.get(path,opts);return rows.length>1?rows.slice(0,1):rows;}}),/INCOMPLETE_GROUPS/);
});
test('scalar response distribution uses filtered records, not the sum of displayed rows',async()=>{
  const plan=createNativePlan(source,{...base('analysis'),query:{...defaultAnalysisQuery(),mode:'distribution',dimensions:['branch'],distributionValue:'percent',includeEmpty:false}},all);
  const result=await plan.execute({async get(path,{query}){
    return JSON.parse(query.group_by).length?[row(['NORTH'],4000),row(['SOUTH'],5000),row([null],1000)]:[row([],10000)];
  }});
  assert.deepEqual(result.analysis.rows.map(r=>[r.label,r.values]),[['Sede · Sur',[50]],['Sede · Norte',[40]]]);
});
test('ratio and date boundaries are sent using safe delegated REST requests',async()=>{
  const plan=createNativePlan(source,{...base(),dateField:'createdAt',aggregation:'ratio',ratioField:'branch',ratioValue:'NORTH',compare:true}, {key:'today'},new Date(2026,10,20,12));
  assert(plan);
  const filters=[];
  const result=await plan.execute({async get(path,{query}){
    filters.push(query.filter);
    return [row([],query.filter.includes('branch[eq]:NORTH')?4000:10000)];
  }});
  assert.equal(result.summary.value,40);
  assert.equal(result.summary.previous,40);
  assert.equal(filters.length,4);
  assert(filters.every(filter=>filter.includes('createdAt[gte]:')&&filter.includes('createdAt[lt]:')));
});
test('unreadable fields, arrays, incompatible distinct operations and unsafe filters stay off native execution',()=>{
  const w=base();
  assert.equal(createNativePlan(source,{...w,aggregation:'avg',valueField:'private'},all),null);
  assert.equal(createNativePlan(source,{...base('bar'),groupBy:'tags'},all),null);
  assert.equal(createNativePlan(source,{...w,aggregation:'distinct',valueField:'tags'},all),null);
  assert.equal(createNativePlan(source,{...w,filters:[{field:'branch',operator:'eq',value:'NORTH),or(secret[eq]:yes)'}]},all),null);
  assert.equal(createNativePlan(source,{...w,filters:[{field:'branch',operator:'neq',value:'NORTH'}]},all),null);
  assert.equal(createNativePlan(source,{...base('analysis'),query:{...defaultAnalysisQuery(),mode:'union',dimensions:['branch','quality']}},all),null);
});
test('native response errors and ambiguous blank groups never become plausible numbers',async()=>{
  const plan=createNativePlan(source,{...base(),aggregation:'avg',valueField:'score'},all);
  await assert.rejects(plan.execute({async get(){return [row([],10000,{})];}}),/MISSING_METRIC/);
  await assert.rejects(plan.execute({async get(){return [row([],10000,{avgScore:'NaN'})];}}),/INVALID_NUMBER/);
  const grouped=createNativePlan(source,{...base('bar'),groupBy:'branch'},all);
  await assert.rejects(grouped.execute({async get(path,{query}){return JSON.parse(query.group_by).length?[row([''],5000),row([null],5000)]:[row([],10000)];}}),/DUPLICATE_GROUP/);
  await assert.rejects(plan.execute({async get(){throw Object.assign(Error('forbidden'),{status:403});}}),/forbidden/);
});
test('shared request cache deduplicates identical native queries and cancellation prevents new requests',async()=>{
  const plan=createNativePlan(source,base(),all),cache=new Map();
  let requests=0;
  const api={async get(){requests++;return [row([],50000)];}};
  await Promise.all([plan.execute(api,undefined,cache),plan.execute(api,undefined,cache)]);
  assert.equal(requests,1);
  await assert.rejects(plan.execute(api,{cancelled:true},cache),/CANCELLED/);
  assert.equal(requests,1);
});

test('a count KPI and grouped analysis share the control total while the partition is in flight',async()=>{
  const analysis={...base('analysis'),query:{...defaultAnalysisQuery(),mode:'grouped',dimensions:['branch'],metrics}};
  const total=Promise.withResolvers(),cache=new Map(),reads=[];
  const api={get(_path,{query}){
    reads.push(JSON.parse(query.aggregate));
    if(!JSON.parse(query.group_by).length)return total.promise;
    return Promise.resolve([row(['SOUTH'],6000,{avgScore:'8',avgQuality:'4'})]);
  }};
  const running=[analysis,base()].map(widget=>createNativePlan(source,widget,all).execute(api,undefined,cache));
  assert.deepEqual(reads,[['totalCount'],['totalCount','avgScore','avgQuality']]);
  total.resolve([row([],6000)]);
  const [result,kpi]=await Promise.all(running);
  assert.deepEqual(result.analysis.rows[0].values,[8,4]);
  assert.equal(kpi.summary.value,6000);
  assert.equal(reads.length,2);
});

test('equivalent filters and named aggregate sets share reads while retaining presentation order',async()=>{
  const filters=[{field:'branch',operator:'eq',value:'NORTH'},{field:'quality',operator:'eq',value:'RATING_4'}];
  const cache=new Map();
  let requests=0;
  const values=await Promise.all([false,true].map(async reverse=>{
    const query={...defaultAnalysisQuery(),metrics:reverse?metrics.toReversed():metrics};
    const plan=createNativePlan(source,{...base('analysis'),query,filters:reverse?filters.toReversed():filters},all);
    const result=await plan.execute({async get(){requests++;return [row([],50,{avgScore:'8',avgQuality:'4'})];}},undefined,cache);
    return result.analysis.rows.map(row=>row.values[0]);
  }));
  assert.deepEqual(values,[[8,4],[4,8]]);
  assert.equal(requests,1);
});

test('comparative ratios start both denominators together and only read nonempty numerators',async()=>{
  const now=new Date(2026,10,20,12);
  const plan=createNativePlan(source,{...base(),dateField:'createdAt',aggregation:'ratio',ratioField:'branch',ratioValue:'NORTH',compare:true},{key:'today'},now);
  const reads=[],gate=Promise.withResolvers();
  const running=plan.execute({async get(_path,{query}){
    reads.push(query.filter);
    await gate.promise;
    const isToday=query.filter.includes('[gte]:'+new Date(2026,10,20).toISOString());
    const numerator=query.filter.includes('branch[eq]:NORTH');
    return [row([],isToday?numerator?30:40:0)];
  }});
  assert.equal(reads.length,2);
  assert.ok(reads.every(filter=>!filter.includes('branch')));
  gate.resolve();
  const {summary}=await running;
  assert.equal(reads.length,3);
  assert.equal(summary.value,75);
  assert.equal(summary.previous,null);
});

test('a four-field distribution limits parallel reads and validates even the last partition',async()=>{
  const dimensions=['branch','score','quality','city'];
  const fields=new Map(source.fields).set('city',{key:'city',column:'city',label:'Ciudad',kind:'text',metadataType:'TEXT'});
  const widget={...base('analysis'),query:{...defaultAnalysisQuery(),mode:'distribution',dimensions}};
  const plan=createNativePlan({...source,fields},widget,all);
  let active=0,peak=0,calls=0,truncated=false;
  const api={async get(_path,{query}){
    calls++;
    peak=Math.max(peak,++active);
    await new Promise(resolve=>setImmediate(resolve));
    active--;
    const [dimension]=JSON.parse(query.group_by);
    return [row(dimension?['one']:[],truncated&&dimension?.city?99:100)];
  }};
  const result=await plan.execute(api);
  assert.equal(calls,5);
  assert.equal(peak,2);
  assert.equal(result.analysis.rows.length,4);
  truncated=true;
  await assert.rejects(plan.execute(api),/INCOMPLETE_GROUPS/);
});

test('transport or permission failures do not start a record fallback, even when another read fails first',async()=>{
  for(const status of [401,403])assert.equal(classifyNativeFailure({status}),'denied');
  for(const status of [408,429,500,502,503,504])assert.equal(classifyNativeFailure({status}),'retry');
  for(const error of [new TypeError('Failed to fetch'),new Error('timeout'),new Error('DASHBOARD_CANCELLED')])
    assert.equal(classifyNativeFailure(error),'retry');
  assert.equal(classifyNativeFailure({status:400}),'fallback');
  assert.equal(classifyNativeFailure(new Error('DASHBOARD_NATIVE_INCOMPLETE_GROUPS')),'fallback');
  const plan=createNativePlan(source,{...base('donut'),groupBy:'branch'},all);
  for(const status of [403,429]){
    await assert.rejects(plan.execute({async get(_path,{query}){
      if(JSON.parse(query.group_by).length===0)throw Object.assign(Error(),{status:400});
      await Promise.resolve();
      throw Object.assign(Error(),{status});
    }}),error=>error.status===status);
  }
});

test('a cancelled distribution propagates the signal and starts no further partitions',async()=>{
  const controller=new AbortController();
  const plan=createNativePlan(source,{...base('analysis'),query:{...defaultAnalysisQuery(),mode:'distribution',dimensions:['branch','score','quality']}},all);
  let reads=0;
  const running=plan.execute({async get(_path,{signal,query}){
    assert.equal(signal,controller.signal);
    reads++;
    return [row(JSON.parse(query.group_by).length?['NORTH']:[],100)];
  }},{cancelled:false,signal:controller.signal});
  controller.abort();
  await assert.rejects(running,/CANCELLED/);
  assert.equal(reads,2);
});

// Model Twenty 2.50's filtered control count and calendar dimensions separately
// from the local renderer. Its DAY and MONTH expressions emit YYYY-MM-DD.
function dateClient(rows,field,granularity,requests){
  return {async get(path,{query}){
    requests.push(query);
    assert.equal(path,'/rest/submissions/groupBy');
    assert.deepEqual(JSON.parse(query.aggregate),['totalCount']);
    const [from,to]=query.filter.slice(4,-1).split(',');
    assert.ok(from.startsWith(field+'[gte]:')&&to.startsWith(field+'[lt]:'));
    const selected=rows.filter(record=>record[field]>=from.slice(field.length+6)&&record[field]<to.slice(field.length+5));
    const dimensions=JSON.parse(query.group_by);
    if(!dimensions.length)return [row([],selected.length)];
    const timeZone=field==='day'?undefined:Intl.DateTimeFormat().resolvedOptions().timeZone;
    assert.deepEqual(dimensions,[{[field]:{granularity,...(timeZone?{timeZone}:{})}}]);
    const format=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone});
    const groups=new Map();
    for(const record of selected){
      const date=field==='day'?record[field]:format.format(new Date(record[field]));
      const key=granularity==='DAY'?date:date.slice(0,7)+'-01';
      groups.set(key,(groups.get(key)??0)+1);
    }
    return [...groups].map(([key,count])=>row([key],count));
  }};
}

test('daily count lines match local DST boundaries, empty days and the previous calendar window',async()=>{
  const widget={...base('line'),dateField:'createdAt',compare:true};
  for(const [month,day] of [[2,29],[9,25]]){
    const now=new Date(2026,month,day+2,12);
    const rows=[
      new Date(2026,month,day-10,23,59),new Date(2026,month,day-9),new Date(2026,month,day-5,8),
      new Date(2026,month,day-4),new Date(2026,month,day,0,15),
      new Date(Date.UTC(2026,month,day,0,30)),new Date(Date.UTC(2026,month,day,1,30)),
      new Date(2026,month,day+2,23,59),new Date(2026,month,day+3),
    ].map(date=>({createdAt:date.toISOString()}));
    const requests=[],period={key:'7d'};
    const plan=createNativePlan(source,widget,period,now);
    const {summary}=await plan.execute(dateClient(rows,'createdAt','DAY',requests));
    const local=summarize({rows,total:rows.length,complete:true},widget,period,now);
    assert.deepEqual(summary,{...local,total:local.value});
    assert.equal(requests.length,4);
    assert.ok(summary.points.some(point=>point.value===0));
    assert.equal(summary.previousPoints.length,7);
    assert.equal(requests[0].filter,'and(createdAt[gte]:'+new Date(2026,month,day-4).toISOString()+',createdAt[lt]:'+new Date(2026,month,day+3).toISOString()+')');
  }
});

test('DATE areas group partial months without timezone conversion or uneven previous points',async()=>{
  const fields=new Map(source.fields).set('day',{key:'day',column:'day',label:'Fecha',kind:'date',metadataType:'DATE'});
  const widget={...base('area'),dateField:'day',compare:true,periodOverride:{key:'custom',start:'2026-02-14',end:'2026-07-12'}};
  const rows=['2026-02-13','2026-02-14','2026-03-01','2026-03-31','2026-07-12','2026-07-13'].map(day=>({day}));
  const requests=[];
  const plan=createNativePlan({...source,fields},widget,all);
  const {summary}=await plan.execute(dateClient(rows,'day','MONTH',requests));
  const local=summarize({rows,total:rows.length,complete:true},widget,all);
  assert.deepEqual(summary,{...local,total:local.value});
  assert.equal(summary.previous,1);
  assert.equal(summary.previousPoints,undefined);
  assert.deepEqual(summary.points.map(point=>point.value),[1,2,0,0,0,1]);
  assert.equal(requests.length,3);
});

test('a bounded high-volume line uses two aggregate reads and refuses incomplete or malformed days',async()=>{
  const widget={...base('line'),dateField:'createdAt'};
  const period={key:'today'},now=new Date(2026,10,20,12),requests=[];
  const rows=Array(12000).fill({createdAt:now.toISOString()});
  const plan=createNativePlan(source,widget,period,now);
  const {summary}=await plan.execute(dateClient(rows,'createdAt','DAY',requests));
  assert.equal(requests.length,2);
  assert.deepEqual(summary.points,[{name:'2026-11-20',value:12000}]);
  for(const invalid of [row(['2026-11-21'],2),row(['2026-11-20'],1),row([null],2),row(['2026-11-20T01:00:00Z'],2)]){
    await assert.rejects(plan.execute({async get(_path,{query}){
      return JSON.parse(query.group_by).length?[invalid]:[row([],2)];
    }}),/DASHBOARD_NATIVE_/);
  }
  assert.equal(createNativePlan(source,widget,all),null);
  assert.equal(createNativePlan(source,{...widget,kind:'hour'},period),null);
  assert.equal(createNativePlan(source,{...widget,aggregation:'avg',valueField:'score'},period),null);
});

test('grouped charts request both periods in one round trip and keep their totals separate',async()=>{
  for(const kind of ['donut','line']){
    const today=new Date(2026,10,20);
    const plan=createNativePlan(source,{...base(kind),dateField:'createdAt',groupBy:'branch',compare:true},{key:'today'},today);
    const gate=Promise.withResolvers(),reads=[];
    const result=plan.execute({async get(_path,{query}){
      const current=query.filter.includes('[gte]:'+today.toISOString());
      const grouped=JSON.parse(query.group_by).length>0;
      reads.push([current,grouped]);
      await gate.promise;
      return grouped?[row(['NORTH'],5)]:[row([],current?5:3)];
    }});
    const started=reads.length;
    gate.resolve();
    if(kind==='line'){
      // The previous partition is deliberately incomplete and must be rejected.
      await assert.rejects(result,/INCOMPLETE_GROUPS/);
      assert.equal(started,4);
    }else{
      const {summary}=await result;
      assert.deepEqual([summary.value,summary.previous],[5,3]);
      assert.equal(started,3);
    }
  }
});

test('a permission denial in the comparison overrides a failed current partition',async()=>{
  const plan=createNativePlan(source,{...base('bar'),dateField:'createdAt',groupBy:'branch',compare:true},{key:'today'},new Date(2026,10,20));
  await assert.rejects(plan.execute({async get(_path,{query}){
    if(query.filter.includes('[gte]:'+new Date(2026,10,19).toISOString()))throw Object.assign(Error('forbidden'),{status:403});
    return [];
  }}),/forbidden/);
});
