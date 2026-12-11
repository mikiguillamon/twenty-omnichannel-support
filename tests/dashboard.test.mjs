import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultDashboard,createDashboard,normalizeDashboard,normalizeWidget,makeWidget,periodFrom,MAX_WIDGETS,
  moveDashboardWidget,resizeDashboardWidget,resizeDashboardWidgetTo,MIN_WIDGET_HEIGHT,MAX_WIDGET_HEIGHT,
} from '../src/lib/dashboard-model.ts';
import {getRange,summarize,metricDelta,fetchDataset,workspaceWidgetFields} from '../src/lib/dashboard-analytics.ts';
import {importDashboard,exportDashboard} from '../src/lib/dashboard-store.ts';
import {getDashboardLink,readDashboardFromSearch} from '../src/lib/dashboard-links.ts';

test('starter dashboard provides configurable KPIs and visualizations',()=>{
  const dashboard=defaultDashboard();
  assert.equal(dashboard.isDefault,true);
  assert(dashboard.widgets.some(w=>w.kind==='kpi'&&w.aggregation==='ratio'));
  assert(dashboard.widgets.some(w=>w.kind==='line'));
  assert(dashboard.widgets.some(w=>w.kind==='hour'));
  assert.equal(normalizeDashboard(dashboard).widgets.length,dashboard.widgets.length);
});

test('a saved answers widget returns complete unique values for its field and honors dashboard filters',()=>{
  const widget=normalizeWidget({...makeWidget('answers','submissions'),dateField:'',groupBy:'comments',
    aggregation:'avg',valueField:'score',filters:[{field:'branch',operator:'eq',value:'Norte'}]});
  assert.equal(widget.kind,'answers');
  assert.deepEqual(workspaceWidgetFields(widget),['comments','branch']);
  const lines='Primera línea\nSegunda línea con el comentario completo.';
  const rows=[
    {comments:lines,branch:'Norte'},{comments:lines,branch:'Norte'},
    {comments:['Gracias','Hola','Gracias'],branch:'Norte'},{comments:'  ',branch:'Norte'},
    {comments:null,branch:'Norte'},{comments:'Excluida',branch:'Sur'},
  ];
  assert.deepEqual(summarize({rows,complete:true,total:rows.length},widget,{key:'all'}).points,
    ['Gracias','Hola',lines].map(name=>({name,value:null})));
});

test('FAQ widgets request the relation field and can group by the projected category ID', async () => {
  const api = {
    async get(path, { query }) {
      assert.equal(path, '/rest/supportFaqs');
      assert.equal(query.depth, 0);
      const fields = query.fields.split(',');
      assert(fields.includes('category'));
      assert(!fields.includes('categoryId'));
      return { data: { supportFaqs: [{ id: 'faq-1', categoryId: 'billing' }] } };
    },
  };
  const widget = makeWidget('bar', 'supportFaqs');
  widget.groupBy = 'categoryId';
  const dataset = await fetchDataset('supportFaqs', api);
  assert.deepEqual(summarize(dataset, widget, { key: 'all' }).points, [{ name: 'billing', value: 1 }]);
});
test('dashboard config validation blocks injection and excessive widgets',()=>{
  const dashboard=createDashboard();
  dashboard.widgets=Array.from({length:MAX_WIDGETS+1},()=>makeWidget());
  assert.throws(()=>normalizeDashboard(dashboard),/TOO_MANY_WIDGETS/);
  const malicious=normalizeWidget({
    kind:'shortcut',source:'https://attacker.invalid',title:'Valid',
    url:'javascript:alert(1)',groupBy:'body',dateField:'password',
    filters:[{field:'password',operator:'eq',value:'secret'}],
  });
  assert.equal(malicious.source,'supportCases');
  assert.equal(malicious.url,'');
  assert.equal(malicious.filters.length,0);
});
test('period presets and custom periods are stable',()=>{
  const period=periodFrom({key:'custom',start:'2026-11-14',end:'2026-11-20'});
  assert.equal(period.key,'custom');
  const range=getRange(period);
  assert.equal(range.from?.getDate(),14);
  assert.equal(range.to?.getDate(),21);
  assert.equal(periodFrom({key:'custom'}).key,'custom');
  assert.equal(getRange({key:'today'},new Date(2026,10,20,12)).from?.getDate(),20);
});
test('metrics apply date, structured filters, ratios and comparisons correctly',()=>{
  const widget=makeWidget('kpi','supportCases');
  widget.aggregation='ratio';widget.ratioField='status';widget.ratioValue='AUTOMATED';
  widget.filters=[{field:'channel',operator:'eq',value:'WHATSAPP'}];
  widget.dateField='firstMessageAt';widget.compare=true;
  const dataset={complete:true,total:4,rows:[
    {id:'1',firstMessageAt:'2026-11-20T10:00:00',channel:'WHATSAPP',status:'AUTOMATED'},
    {id:'2',firstMessageAt:'2026-11-20T11:00:00',channel:'WHATSAPP',status:'NEW'},
    {id:'3',firstMessageAt:'2026-11-19T11:00:00',channel:'WHATSAPP',status:'NEW'},
    {id:'4',firstMessageAt:'2026-11-20T13:00:00',channel:'EMAIL',status:'AUTOMATED'},
  ]};
  const value=summarize(dataset,widget,{key:'today'},new Date(2026,10,20,15));
  assert.equal(value.value,50);
  assert.equal(value.previous,0);
  assert.equal(metricDelta(50,0),'No baseline');
});
test('timelines compare equal calendar windows and preserve zeros, missing values and exact date labels',()=>{
  const w={...makeWidget('line','supportCases'),dateField:'firstMessageAt',compare:true};
  const records=[
    {id:'1',firstMessageAt:'2026-03-26T14:00:00',seconds:4},
    {id:'2',firstMessageAt:'2026-03-28T15:00:00',seconds:0},
    {id:'3',firstMessageAt:'2026-03-30T16:00:00',seconds:12},
    {id:'4',firstMessageAt:'2026-03-31T12:00:00',seconds:18},
  ];
  const dataset={complete:true,total:records.length,rows:records};
  const range={key:'custom',start:'2026-03-29',end:'2026-03-31'};
  const result=summarize(dataset,{...w,aggregation:'sum',valueField:'seconds'},range);
  assert.equal(result.value,30);
  assert.equal(result.previous,4);
  assert.deepEqual(result.points,[{name:'2026-03-29',value:null},{name:'2026-03-30',value:12},{name:'2026-03-31',value:18}]);
  assert.deepEqual(result.previousPoints,[{name:'2026-03-26',value:4},{name:'2026-03-27',value:null},{name:'2026-03-28',value:0}]);
  assert.equal(summarize(dataset,{...w,compare:false},range).previousPoints,undefined);
  assert.equal(summarize(dataset,w,{key:'all'}).previousPoints,undefined);
});
test('long period comparisons report aggregate changes without aligning unequal months',()=>{
  const widget={...makeWidget('area','supportCases'),dateField:'firstMessageAt',compare:true};
  const data={complete:true,total:2,rows:[{id:'current',firstMessageAt:'2026-08-14'},{id:'prior',firstMessageAt:'2026-02-14'}]};
  const result=summarize(data,widget,{key:'custom',start:'2026-07-01',end:'2026-11-30'});
  assert.equal(result.previous,1);
  assert.equal(result.previousPoints,undefined);
});

test('dashboard JSON roundtrip creates independent ID on import',()=>{
  const dashboard=defaultDashboard();
  const parsed=importDashboard(exportDashboard(dashboard));
  assert.notEqual(parsed.id,dashboard.id);
  assert.equal(parsed.widgets.length,dashboard.widgets.length);
  assert.equal(parsed.isDefault,false);
  assert.throws(()=>importDashboard('{"schemaVersion":1,"dashboard":{}}'),/IMPORT_VERSION/);
});

test('timeline preserves missing dates and hourly chart has 24 buckets',()=>{
  const w=makeWidget('line','supportCases');
  w.dateField='firstMessageAt';
  const data={complete:true,total:2,rows:[
    {id:'a',firstMessageAt:'2026-11-18T13:00:00'},
    {id:'b',firstMessageAt:'2026-11-20T13:00:00'},
  ]};
  const time=new Date(2026,10,20,15);
  const series=summarize(data,w,{key:'7d'},time);
  assert.equal(series.points.length,7);
  assert(series.points.some(p=>p.name==='2026-11-19'&&p.value===0));
  w.kind='hour';
  const hours=summarize(data,w,{key:'7d'},time);
  assert.equal(hours.points.length,24);
});

test('widget reordering is immutable and preserves dimensions and IDs',()=>{
  const dashboard=defaultDashboard();
  const first=dashboard.widgets[0].id;
  const last=dashboard.widgets[dashboard.widgets.length-1].id;
  const reordered=moveDashboardWidget(dashboard,first,last);
  assert.notStrictEqual(reordered,dashboard);
  assert.equal(reordered.widgets.at(-1).id,first);
  assert.equal(dashboard.widgets[0].id,first);
  assert.equal(moveDashboardWidget(dashboard,first,'unknown'),dashboard);
  assert.equal(new Set(reordered.widgets.map(w=>w.id)).size,dashboard.widgets.length);
  assert.deepEqual(reordered.widgets.find(w=>w.id===first),dashboard.widgets[0]);
});

test('widget resize uses valid widths without mutating saved layouts',()=>{
  const dashboard=defaultDashboard();
  const id=dashboard.widgets[0].id;
  const enlarged=resizeDashboardWidget(dashboard,id,1);
  assert.equal(enlarged.widgets[0].width,4);
  assert.equal(dashboard.widgets[0].width,3);
  assert.equal(resizeDashboardWidget(dashboard,id,-1).widgets[0].width,3);
  const max=resizeDashboardWidget(enlarged,id,1);
  assert.equal(max.widgets[0].width,6);
  assert.deepEqual([...new Set(enlarged.widgets.map(w=>w.id))].length,dashboard.widgets.length);
});

test('dashboard direct links select only validated IDs and remain on current workspace',()=>{
  const current={origin:'https://twenty.example.es',pathname:'/page-layout/123',search:'?other=kept&filter=1'};
  const link=getDashboardLink(current,'d123456');
  assert.equal(link,'/page-layout/123?other=kept&filter=1&omniDashboard=d123456');
  assert.equal(readDashboardFromSearch(new URL(link,'https://twenty.example.es').search),'d123456');
  assert.equal(readDashboardFromSearch('?omniDashboard=javascript:alert(1)'),null);
  assert.equal(getDashboardLink(current,'../../evil'),null);
  assert.equal(getDashboardLink({...current,origin:'javascript:evil'},'d123456'),null);
});

test('corner resizing preserves widget identity, filters, and numeric configuration',()=>{
  const dashboard=defaultDashboard();
  const first=dashboard.widgets[0];
  const taller=resizeDashboardWidgetTo(dashboard,first.id,8,8);
  assert.equal(taller.widgets[0].width,8);
  assert.equal(taller.widgets[0].height,8);
  assert.equal(dashboard.widgets[0].height,first.height);
  assert.equal(taller.widgets[0].id,first.id);
  assert.deepEqual(taller.widgets[0].filters,first.filters);
  assert.equal(resizeDashboardWidgetTo(taller,'does-not-exist',6,5),taller);
});

test('legacy dashboard layouts gain safe heights without changing IDs',()=>{
  const old=defaultDashboard();
  const id=old.widgets[0].id;
  const legacy={...old,widgets:old.widgets.map(w=>{
    const {height,...rest}=w;
    return rest;
  })};
  const loaded=normalizeDashboard(legacy);
  assert.equal(loaded.widgets[0].id,id);
  assert(loaded.widgets.every(w=>w.height>=MIN_WIDGET_HEIGHT&&w.height<=MAX_WIDGET_HEIGHT));
  const huge=resizeDashboardWidgetTo(loaded,id,900,999);
  assert.equal(huge.widgets[0].width,12);
  assert.equal(huge.widgets[0].height,MAX_WIDGET_HEIGHT);
  const small=resizeDashboardWidgetTo(loaded,id,0,-300);
  assert.equal(small.widgets[0].width,3);
  assert.equal(small.widgets[0].height,MIN_WIDGET_HEIGHT);
});
