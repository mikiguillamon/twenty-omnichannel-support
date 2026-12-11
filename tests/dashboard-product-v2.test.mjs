import test from 'node:test';
import assert from 'node:assert/strict';
import * as config from '../src/lib/dashboard-advanced-config.ts';
import * as scale from '../src/lib/dashboard-chart-scale.ts';
import * as templates from '../src/lib/dashboard-template.ts';
import { makeWidget, createDashboard, layoutDashboard } from '../src/lib/dashboard-model.ts';
import { importDashboard } from '../src/lib/dashboard-store.ts';
import { readFileSync } from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('chart presentation is bounded, backward-compatible and cannot inject styles',()=>{
  const legacy=config.normalizeAppearance({});
  assert.equal(config.normalizeChartPresentation(legacy.chart).palette,'auto');
  const chart=config.normalizeChartPresentation({palette:'ocean',minimum:-5,maximum:5,target:4,barStyle:'lollipop',hourStyle:'heatmap',grid:false,values:false});
  assert.deepEqual(chart,{palette:'ocean',minimum:-5,maximum:5,target:4,barStyle:'lollipop',hourStyle:'heatmap',grid:false,values:false});
  const bad=config.normalizeChartPresentation({palette:'url(evil)',minimum:Infinity,maximum:-3,target:-1,barStyle:'script'});
  assert.equal(bad.palette,'auto');
  assert.equal(bad.minimum,null);
  assert.equal(bad.maximum,null);
  assert.equal(bad.target,null);
  assert.equal(bad.barStyle,'bar');
  assert.deepEqual(config.normalizeAppearance({chart}).chart,chart);
  assert.equal(config.normalizeAnalysisQuery({visual:'stackedPercent'}).visual,'stackedPercent');
});

test('explicit axis limits expand rather than crop a zero-inclusive scale',()=>{
  const axis=scale.chartScale([4.71,4.52,null],{maximum:5});
  assert.equal(axis.min,0);
  assert.equal(axis.max,5);
  assert(Math.abs(axis.position(4.71)-94.2)<1e-8);
  assert.equal(scale.chartScale([8],{maximum:5}).max,8);
  assert.equal(scale.chartScale([-10,5],{minimum:-20}).min,-20);
  assert.equal(scale.chartScale([-10,5],{minimum:-2}).min,-10);
});

test('stacking is permitted only for complete finite nonnegative additive series',()=>{
  const rows=[[2,3],[0,0]];
  assert.deepEqual(scale.stackChartValues(rows,true),[[{start:0,end:40},{start:40,end:100}],[{start:0,end:0},{start:0,end:0}]]);
  assert.deepEqual(scale.stackChartValues(rows,false)[0],[{start:0,end:2},{start:2,end:5}]);
  for(const invalid of [[[2,null]],[[2,-1]],[[Infinity,2]],[[Number.MAX_VALUE,Number.MAX_VALUE]]]){
    assert.equal(scale.stackChartValues(invalid,true),null);
  }
  assert.equal(scale.canStackMetrics(['sum','sum'],['a','b'],false),true);
  assert.equal(scale.canStackMetrics(['avg','avg'],['a','b'],false),false);
  assert.equal(scale.canStackMetrics(['sum','sum'],['a','a'],false),false);
  assert.equal(scale.canStackMetrics(['sum','sum'],['a','b'],true),false);
});

test('donut arc geometry preserves exact proportional segments and rejects invalid values',()=>{
  assert.deepEqual(scale.donutSegments([50,30,20]),[{start:0,size:50},{start:50,size:30},{start:80,size:20}]);
  assert.equal(scale.donutSegments([0,0]),null);
  assert.equal(scale.donutSegments([1,-1]),null);
  assert.equal(scale.donutSegments([1,Infinity]),null);
});

const field=(key,kind)=>({key,kind,label:key,column:key});
const catalog=new Map([
  ['forms',{key:'forms',label:'Forms',fields:new Map([['createdAt',field('createdAt','dateTime')],['rating',field('rating','number')],['location',field('location','text')],['wrong',field('wrong','text')]])}],
]);
const dashboard=()=>layoutDashboard({...createDashboard('Encuesta'),widgets:[
  {...makeWidget('bar','oldForms'),id:'widget-a',dateField:'createdAt',aggregation:'avg',valueField:'score',groupBy:'branch',filters:[{field:'branch',operator:'eq',value:'North'}]},
  {...makeWidget('shortcut'),id:'widget-b',url:'/page/old-workspace-id'},
]});
test('template preflight reports missing sources/fields and incompatible numeric types',()=>{
  const d=dashboard();
  assert(templates.inspectDashboardTemplate(d,catalog).some(issue=>issue.code==='source'));
  const remapped=templates.remapTemplateSource(d,'widget-a','forms');
  assert(templates.inspectDashboardTemplate(remapped,catalog).some(issue=>issue.field==='score'));
  const bad=templates.remapTemplateField(remapped,d.widgets[0],'score','wrong');
  assert(templates.inspectDashboardTemplate(bad,catalog).some(issue=>issue.code==='type'));
  const valid=templates.remapTemplateField(templates.remapTemplateField(remapped,d.widgets[0],'score','rating'),d.widgets[0],'branch','location');
  assert.equal(templates.inspectDashboardTemplate(valid,catalog).filter(issue=>issue.code!=='link').length,0);
  assert.equal(valid.widgets[0].filters[0].field,'location');
  assert.deepEqual(valid.widgets[0].position,d.widgets[0].position);
  assert.equal(d.widgets[0].source,'oldForms');
});
test('portable templates omit filter values and links by default, preserving widget layout and metrics',()=>{
  const original=dashboard();
  const copy=importDashboard(templates.exportDashboardTemplate(original));
  assert.deepEqual(copy.widgets[0].filters,[]);
  assert.equal(copy.widgets[1].url,'');
  assert.equal(copy.widgets[0].valueField,'score');
  assert.deepEqual(copy.widgets[0].position,original.widgets[0].position);
  assert.notEqual(copy.id,original.id);
  assert.equal(original.widgets[0].filters.length,1);
});
test('new product controls are connected to the existing Studio and admin entry points',()=>{
  const ui=read('src/ui/dashboard-page.tsx');
  assert.match(ui,/<DashboardPublishPanel/);
  assert.match(ui,/<DashboardTemplateReview/);
  assert.match(ui,/t\('Copy template'\)/);
  assert.match(read('src/front-components/dashboard-advanced-visualization.tsx'),/StackedChart/);
  assert.match(read('src/front-components/dashboard-visualization.tsx'),/pie<ChartRow>/);
  assert.match(read('src/front-components/admin-center.tsx'),/navigationGroups/);
});

test('mapping refuses duplicate dimensions and portable copies preserve the original',()=>{
  const base=createDashboard('Analysis');
  const w={...makeWidget('analysis','forms'),id:'widget-test',query:{mode:'grouped',dimensions:['branch','location'],metrics:[{field:'score',aggregation:'avg',label:'Score'}],visual:'horizontal',includeEmpty:false,distributionValue:'count',maxRows:20}};
  const original={...base,widgets:[w]};
  const conflict=templates.remapTemplateField(original,w,'branch','location');
  assert(templates.inspectDashboardTemplate(conflict,catalog).some(issue=>issue.message==='Two dimensions point to the same field. Choose a different destination for each.'&&templates.isDashboardTemplateBlocker(issue)));
  const mapped=templates.remapTemplateField(original,w,'score','rating');
  assert.equal(mapped.widgets[0].query.metrics[0].field,'rating');
  assert.equal(original.widgets[0].query.metrics[0].field,'score');
  const unsafe=templates.remapTemplateLink(dashboard(),'widget-b','javascript:alert(1)');
  assert(templates.inspectDashboardTemplate(unsafe,catalog).some(issue=>issue.code==='link'));
});

test('successive assignments use the original fields, including repeated uses of one field',()=>{
  const widget={...makeWidget('analysis','forms'),id:'widget-map',dateField:'',
    filters:[{field:'oldCost',operator:'eq',value:'10'}],
    query:{...config.defaultAnalysisQuery(),metrics:[
      {field:'oldCost',aggregation:'sum',label:'Coste'},
      {field:'amountA',aggregation:'sum',label:'Ventas'},
      {field:'oldCost',aggregation:'avg',label:'Coste medio'},
    ]}};
  const original={...createDashboard('Import'),widgets:[widget]};
  let draft=templates.remapTemplateField(original,widget,'oldCost','amountA');
  const inputs=templates.dashboardTemplateFields(draft.widgets[0],widget);
  assert.deepEqual([...new Set(inputs.map(use=>use.originalField))],['oldCost','amountA']);
  draft=templates.remapTemplateField(draft,widget,'amountA','amountB');
  assert.deepEqual(draft.widgets[0].query.metrics.map(metric=>metric.field),['amountA','amountB','amountA']);
  assert.equal(draft.widgets[0].filters[0].field,'amountA');
  draft=templates.remapTemplateField(draft,widget,'oldCost','oldCost');
  assert.deepEqual(draft.widgets[0].query.metrics.map(metric=>metric.field),['oldCost','amountB','oldCost']);
});

test('preflight permits a two-step dimension swap and blocks incomplete collisions',()=>{
  const widget={...makeWidget('analysis','forms'),dateField:'',query:{
    ...config.defaultAnalysisQuery(),mode:'grouped',dimensions:['location','wrong'],
  }};
  const original={...createDashboard('Swap'),widgets:[widget]};
  const intermediate=templates.remapTemplateField(original,widget,'location','wrong');
  assert(templates.inspectDashboardTemplate(intermediate,catalog).some(templates.isDashboardTemplateBlocker));
  const result=templates.remapTemplateField(intermediate,widget,'wrong','location');
  assert.deepEqual(result.widgets[0].query.dimensions,['wrong','location']);
  assert.deepEqual(templates.inspectDashboardTemplate(result,catalog),[]);
});

test('preflight flags an imported ratio option that the destination does not offer',()=>{
  const widget={...makeWidget('kpi','forms'),dateField:'',aggregation:'ratio',ratioField:'status',ratioValue:'ACCEPTED'};
  const dashboard={...createDashboard('Ratio'),widgets:[widget]};
  const status={...field('status','select'),options:[{label:'Sí',value:'APPROVED'}]};
  const destination=new Map([['forms',{key:'forms',label:'Forms',fields:new Map([['status',status]])}]]);
  assert(templates.inspectDashboardTemplate(dashboard,destination).some(issue=>issue.field==='status'&&issue.message==='The percentage value is missing from the destination options. Choose an option from this workspace.'&&templates.isDashboardTemplateBlocker(issue)));
  const corrected=templates.remapTemplateRatioValue(dashboard,widget.id,'APPROVED');
  assert.deepEqual(templates.inspectDashboardTemplate(corrected,destination),[]);
});
