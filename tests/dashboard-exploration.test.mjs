import test from 'node:test';
import assert from 'node:assert/strict';
import { activeViewPeriod, analysisRowFilters, categoryFilter, dashboardCsv, mergeExplorationFilters, withExploration } from '../src/lib/dashboard-exploration.ts';
import { makeWidget, createDashboard } from '../src/lib/dashboard-model.ts';
import { summarize } from '../src/lib/dashboard-analytics.ts';
import { defaultAnalysisQuery } from '../src/lib/dashboard-advanced-config.ts';
import { loadDrilldown } from '../src/lib/dashboard-drilldown.ts';

const f=(key,kind,metadataType,options)=>({key,column:key,label:key,kind,metadataType,options});
const source={key:'submissions',label:'Encuestas',singular:'submission',labelField:'title',fields:new Map([
  ['title',f('title','text','TEXT')],['branch',f('branch','select','SELECT',[{value:'NORTH',label:'Norte'},{value:'SOUTH',label:'Norte'}])],['score',f('score','number','NUMBER')],['tags',f('tags','array','ARRAY')],
])};
const catalog=new Map([[source.key,source]]);
const base=(kind='bar')=>({...makeWidget(kind,'submissions'),dateField:'',groupBy:'branch',compare:false});
const all={key:'all'};
const dashboard={...createDashboard(),widgets:[base(),{...base(),source:'supportCases'}]};
const include=(value)=>({field:'branch',operator:'eq',value});

test('temporary filters combine with widget filters without persisting or affecting other objects',()=>{
  const existing={...base(),filters:[{field:'score',operator:'neq',value:'0'}]};
  const filters=mergeExplorationFilters([],source.key,[include('NORTH')],catalog,dashboard);
  assert.deepEqual(withExploration(existing,filters).filters,[...existing.filters,include('NORTH')]);
  assert.equal(existing.filters.length,1);
  assert.equal(withExploration(dashboard.widgets[1],filters),dashboard.widgets[1]);
  assert.deepEqual(mergeExplorationFilters(filters,source.key,[include('SOUTH')],catalog,dashboard).map(f=>f.value),['SOUTH']);
  assert.throws(()=>mergeExplorationFilters([],source.key,[{field:'private',operator:'eq',value:'secret'}],catalog,dashboard),/UNAVAILABLE/);
});
test('raw categories remain distinct even when displayed labels are identical',()=>{
  const result=summarize({complete:true,total:3,fields:source.fields,rows:[{id:'a',branch:'NORTH'},{id:'b',branch:'SOUTH'},{id:'c',branch:'SOUTH'}]},base(),all);
  assert.deepEqual(result.points,[{name:'Norte',value:2},{name:'Norte',value:1}]);
  assert.deepEqual(result.groupValues,['SOUTH','NORTH']);
  assert.deepEqual(categoryFilter('branch',result.groupValues[0]),[include('SOUTH')]);
  assert.equal(categoryFilter('branch',''),undefined);
});
test('advanced grouped and distribution actions use raw tuples and skip ambiguous unions and null buckets',()=>{
  const query={...defaultAnalysisQuery(),mode:'grouped',dimensions:['branch','score']};
  assert.deepEqual(analysisRowFilters(query,'["NORTH","0"]'),[include('NORTH'),{field:'score',operator:'eq',value:'0'}]);
  assert.equal(analysisRowFilters(query,'["NORTH",null]'),undefined);
  assert.deepEqual(analysisRowFilters({...query,mode:'distribution'},'["branch","NORTH"]'),[include('NORTH')]);
  assert.equal(analysisRowFilters({...query,mode:'union'},'"NORTH"'),undefined);
  assert.deepEqual(analysisRowFilters({...query,mode:'union',dimensions:['branch']},'"NORTH"'),[include('NORTH')]);
});
test('CSV preserves numerical signs, nulls and quotes and neutralizes spreadsheet formulas',()=>{
  const csv=dashboardCsv(['Name','Amount'],[['=HYPERLINK("https://example.com")',-10],[' +cmd',null],['normal, value',3]]);
  assert(csv.startsWith('\uFEFF'));
  assert(csv.includes("\"'=HYPERLINK(\"\"https://example.com\"\")\",-10"));
  assert(csv.includes("\"' +cmd\","));
  assert(csv.includes('"normal, value",3'));
});
test('drilldown uses scoped delegated queries and rejects broadened server results',async()=>{
  const request={dashboardId:dashboard.id,widget:{...base(),filters:[include('NORTH')]},period:all,now:new Date()};
  const api={async get(path,{query}){assert.equal(path,'/rest/submissions');assert(query.filter.includes('branch[eq]:NORTH'));assert(!query.fields.includes('private'));return {data:{submissions:[{id:'one',title:'Registro',branch:'NORTH'}]},totalCount:1,pageInfo:{hasNextPage:false}};}};
  const page=await loadDrilldown(source,request,api,null,0,{cancelled:false});
  assert.equal(page.total,1);assert.equal(page.rows[0].branch,'NORTH');
  await assert.rejects(loadDrilldown(source,request,{async get(){return {data:{submissions:[{id:'bad',branch:'SOUTH'}]},totalCount:1};}},null,0,{cancelled:false}),/MISMATCH/);
});

test('temporary periods are ignored before a dashboard loads, in edit mode and on other dashboards',()=>{
  const override={dashboardId:dashboard.id,period:{key:'7d'}};
  assert.equal(activeViewPeriod(null,undefined,false),undefined);
  assert.equal(activeViewPeriod(null,override,false),undefined);
  assert.equal(activeViewPeriod(dashboard,undefined,false),undefined);
  assert.equal(activeViewPeriod(dashboard,override,true),undefined);
  assert.equal(activeViewPeriod({...dashboard,id:'another-dashboard'},override,false),undefined);
  assert.equal(activeViewPeriod(dashboard,override,false),override);
});
