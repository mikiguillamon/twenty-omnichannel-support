import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativePlan } from '../src/lib/dashboard-native-analytics.ts';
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
