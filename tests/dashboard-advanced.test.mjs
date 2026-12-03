import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWidget, normalizeWidget, normalizeDashboard, createDashboard } from '../src/lib/dashboard-model.ts';
import { defaultAnalysisQuery, normalizeAppearance, safeDashboardUrl } from '../src/lib/dashboard-advanced-config.ts';
import { summarizeAdvanced, validateAnalysis } from '../src/lib/dashboard-advanced-analytics.ts';
import { workspaceWidgetFields } from '../src/lib/dashboard-analytics.ts';
const fields=new Map([['q1',{key:'q1',column:'q1',label:'Atención',kind:'number'}],['q2',{key:'q2',column:'q2',label:'Instalaciones',kind:'rating'}],['branch',{key:'branch',column:'branch',label:'Sede',kind:'text'}],['answers',{key:'answers',column:'answers',label:'Respuestas',kind:'array'}],['other',{key:'other',column:'other',label:'Otro',kind:'text'}]]);
const data={complete:true,total:3,fields,rows:[{id:'a',q1:0,q2:'RATING_5',branch:'Norte',answers:['a','a','b'],other:'a'},{id:'b',q1:8,q2:'RATING_1',branch:'Sur',answers:['b'],other:'c'},{id:'c',q1:null,q2:null,branch:'Norte',answers:[],other:null}]};
const widget=(query)=>({...makeWidget('analysis','submissions'),dateField:'',query:{...defaultAnalysisQuery(),...query}});
const all={key:'all'};
const metrics=[{field:'q1',aggregation:'avg',label:'Atención'},{field:'q2',aggregation:'avg',label:'Instalaciones'}];
test('compares means, includes zero and excludes nulls; rating mapped only by metadata',()=>{
  const w=widget({metrics});
  assert.deepEqual(workspaceWidgetFields(w),['q1','q2']);
  assert.deepEqual(summarizeAdvanced(data,w,all).rows.map(row=>row.values),[[4],[3]]);
});
test('hiding the operation in automatic labels preserves custom names and survives saving',()=>{
  const items=[{...metrics[0],label:''},{...metrics[1],label:'Media personalizada'},{field:'',aggregation:'count',label:''}];
  const before=widget({metrics:items});
  const saved=normalizeWidget({...before,query:{...before.query,showMetricOperation:false}});
  assert.equal(saved.query.showMetricOperation,false);
  assert.deepEqual(summarizeAdvanced(data,before,all).rows.map(row=>row.label),['Media: Atención','Media personalizada','Recuento']);
  assert.deepEqual(summarizeAdvanced(data,saved,all).rows.map(row=>row.label),['Atención','Media personalizada','Recuento']);
});
test('groups by more than one field; counts unique memberships and preserves missing means',()=>{
  const w=widget({mode:'grouped',dimensions:['branch','answers'],includeEmpty:true,metrics});
  const r=summarizeAdvanced(data,w,all);
  assert.equal(r.overlap,true);
  assert.equal(r.rows.length,4);
  assert.deepEqual(r.rows.find(row=>row.label==='Norte · Sin respuesta').values,[null,null]);
  assert.deepEqual(r.rows.find(row=>row.label==='Norte · a').values,[0,5]);
});
test('distribution uses the record denominator and union deduplicates across fields',()=>{
  const r=summarizeAdvanced(data,widget({mode:'distribution',dimensions:['answers','other'],distributionValue:'percent'}),all);
  assert.equal(r.rows.find(row=>row.label==='Respuestas · b').values[0],200/3);
  const union=summarizeAdvanced(data,widget({mode:'union',dimensions:['answers','other']}),all);
  assert.equal(union.rows.find(row=>row.label==='a').values[0],1);
  assert.equal(union.rows.find(row=>row.label==='b').values[0],2);
});
test('metadata permissions, incomplete data, invalid numeric type and filters are respected',()=>{
  const w=widget({metrics:[{field:'private',aggregation:'avg',label:''}]});
  assert(validateAnalysis(w.query,{key:'submissions',label:'Submissions',fields}));
  assert.throws(()=>summarizeAdvanced(data,w,all),/ANALYSIS_INVALID/);
  assert.throws(()=>summarizeAdvanced({...data,complete:false},widget({metrics}),all),/INCOMPLETE/);
  assert.deepEqual(summarizeAdvanced(data,{...widget({metrics}),filters:[{field:'branch',operator:'eq',value:'Sur'}]},all).rows.map(row=>row.values),[[8],[1]]);
});
test('new JSON fields survive normalization; styles and links are bounded',()=>{
  const d=createDashboard();d.widgets=[{...widget({metrics}),appearance:{background:'#112233',radius:99,valueSize:500,accent:'url(evil)'}}];
  const w=normalizeDashboard(d).widgets[0];
  assert.deepEqual(w.query.metrics,metrics);
  assert.equal(w.appearance.background,'#112233');
  assert.equal(w.appearance.accent,'');
  assert.equal(w.appearance.radius,24);
  assert.equal(w.appearance.valueSize,64);
  assert.equal(normalizeAppearance({decimals:30}).decimals,6);
  assert.equal(normalizeWidget(makeWidget('bar')).query,undefined);
  for(const url of ['javascript:alert(1)','//example.com','/\\evil.com','/%2fexample.com','https://user:pass@example.com','/../admin'])assert.equal(safeDashboardUrl(url),'');
  assert.equal(safeDashboardUrl('https://example.com/docs'),'https://example.com/docs');
  assert.equal(safeDashboardUrl('/page/abc?omniDashboard=123'),'/page/abc?omniDashboard=123');
});
