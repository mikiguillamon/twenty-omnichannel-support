import test from 'node:test';
import assert from 'node:assert/strict';
import { builtinDashboardCatalog, fieldOptions, loadDashboardCatalog } from '../src/lib/dashboard-metadata.ts';
import { fetchWorkspaceDataset, formatMetric, summarize, workspaceDatasetFilter, workspaceWidgetFields } from '../src/lib/dashboard-analytics.ts';
import { createDashboard, makeWidget, normalizeWidget } from '../src/lib/dashboard-model.ts';
import { exportDashboard, importDashboard } from '../src/lib/dashboard-store.ts';

const field = (name, type, extra = {}) => ({ id: name, name, label: name, type, isActive: true, ...extra });
const recordType = (name, fieldsList) => ({
  id: name, namePlural: name, nameSingular: 'deal', labelPlural: 'Acuerdos', labelSingular: 'Acuerdo',
  isSystem: false, isActive: true, labelIdentifierFieldMetadataId: 'title', fieldsList,
});
const permission = (objectMetadataId, fields = {}) => ({ objectMetadataId, canReadObjectRecords: true, restrictedFields: fields });
const workspaceMetadata = {
  currentUser: { currentUserWorkspace: { objectPermissions: [permission('deals',{privateNote:{canRead:false}}), permission('nextDeals'), permission('supportSettings')] } },
  objects: {
    edges: [
      { node: recordType('deals', [
        field('id','UUID'), field('createdAt','DATE_TIME'), field('title','TEXT'),
        field('labels','ARRAY',{label:'Etiquetas'}), field('closed','BOOLEAN'),
        field('status','SELECT',{options:[{value:'WON',label:'Ganado'}]}),
        field('amount','NUMERIC'), field('personName','FULL_NAME',{label:'Cliente'}),
        field('secretText','TEXT'), field('privateNote','TEXT'), field('configJson','TEXT'),
      ]) },
      { node: recordType('hiddenDeals', [field('id','UUID'),field('title','TEXT')]) },
      { node: recordType('supportSettings', [field('id','UUID'),field('valueText','TEXT')]) },
    ],
    pageInfo: { hasNextPage: true, endCursor: 'next' },
  },
};

test('workspace catalog reads paginated metadata and includes the readable analytic fields', async () => {
  const requests = [];
  const catalog = await loadDashboardCatalog({ async query(input) {
    requests.push(input);
    if (!input.objects.__args.paging.after) return workspaceMetadata;
    return { objects: { edges: [{ node: recordType('nextDeals',[field('id','UUID')]) }], pageInfo: { hasNextPage: false } } };
  } });
  assert.deepEqual(requests.map(r => r.objects.__args.paging.after), [undefined, 'next']);
  assert.equal(catalog.get('deals').label, 'Acuerdos');
  assert.equal(catalog.get('deals').fields.get('labels').label, 'Etiquetas');
  assert.deepEqual(catalog.get('deals').fields.get('status').options, [{value:'WON',label:'Ganado'}]);
  assert.equal(catalog.get('deals').fields.get('amount').kind, 'number');
  assert.equal(catalog.get('deals').fields.get('closed').kind, 'boolean');
  assert(!catalog.get('deals').fields.has('secretText'));
  assert(!catalog.get('deals').fields.has('configJson'));
  assert(!catalog.get('deals').fields.has('privateNote'));
  assert(catalog.has('nextDeals'));
  assert(!catalog.has('hiddenDeals'));
  assert(!catalog.has('supportSettings'));
});

test('a dashboard imports and exports workspace fields without catalog access', () => {
  const dashboard = createDashboard();
  dashboard.widgets.push(normalizeWidget({
    source: 'deals', id: 'deals-by-label', groupBy: 'labels',
    aggregation: 'ratio', ratioField: 'labels', ratioValue: 'priority',
    dateField: 'createdAt', filters: [{field:'status', operator:'eq', value:'WON'}],
  }));
  const [widget] = importDashboard(exportDashboard(dashboard)).widgets;
  assert.equal(widget.source, 'deals');
  assert.equal(widget.groupBy, 'labels');
  assert.equal(widget.ratioField, 'labels');
  assert.equal(widget.filters[0]?.field, 'status');
});

test('projected columns come from readable workspace metadata rather than saved configuration', async () => {
  const catalog = await loadDashboardCatalog({ async query() {
    return { ...workspaceMetadata, objects:{ ...workspaceMetadata.objects, pageInfo:{hasNextPage:false} } };
  }});
  const source = catalog.get('deals');
  const signals = [];
  const api = { async get(path,{query}) {
    signals.push([path,query.fields,query.depth]);
    return { data: { deals: [{id:'one',labels:['priority'],personName:{firstName:'Ana',lastName:'Pérez'}}] } };
  }};
  const widget = normalizeWidget({kind:'table',source:'deals',groupBy:'labels',
    filters:[{field:'personName',operator:'eq',value:'Ana Pérez'}],dateField:'createdAt'});
  const data = await fetchWorkspaceDataset(source, workspaceWidgetFields(widget), api);
  assert.deepEqual(signals,[['/rest/deals','id,createdAt,labels,personName',0]]);
  assert.equal(data.rows[0].personName,'Ana Pérez');
  await assert.rejects(fetchWorkspaceDataset(source, ['secretText'], api), /DASHBOARD_FIELD_UNAVAILABLE/);
  assert.equal(signals.length, 1);
});

test('buckets de-duplicate array values per record and KPI, ratio and distinct count records or values correctly', () => {
  const rows = [
    { id:'c1', labels:['priority','enterprise','enterprise'] },
    { id:'c2', labels:['priority'] },
    { id:'c3', labels:[] },
    { id:'c4', labels:null },
  ];
  const data = { rows, complete:true, total:4 };
  const base = { ...makeWidget('bar'), source:'deals', groupBy:'labels' };
  const all = { key:'all' };
  const chart = summarize(data,base,all);
  assert.equal(chart.value,4);
  assert.equal(chart.overlappingGroups,true);
  assert.equal(chart.points.find(p => p.name==='enterprise')?.value,1);
  assert.equal(chart.points.find(p => p.name==='priority')?.value,2);
  assert.equal(summarize(data,{ ...base, filters:[{field:'labels',operator:'eq',value:'enterprise'}] },all).value,1);
  assert.equal(summarize(data,{ ...base, aggregation:'ratio', ratioField:'labels', ratioValue:'priority' },all).value,50);
  assert.equal(summarize(data,{ ...base, aggregation:'distinct', valueField:'labels' },all).value,2);
});

test('groups conversations by individual custom tags using the same spelling equivalence as the inbox', async () => {
  const catalog = await loadDashboardCatalog({ async query() {
    return {
      currentUser: { currentUserWorkspace: { objectPermissions: [permission('supportCases')] } },
      objects: { edges: [{ node: recordType('supportCases', [field('id', 'UUID'), field('customTags', 'ARRAY', { label: 'Etiquetas propias' })]) }], pageInfo: { hasNextPage: false } },
    };
  } });
  const source = catalog.get('supportCases');
  assert.equal(source.fields.get('customTags').label, 'Etiquetas propias');
  const widget = normalizeWidget({ kind: 'table', source: 'supportCases', groupBy: 'customTags', dateField: '' });
  const data = await fetchWorkspaceDataset(source, workspaceWidgetFields(widget), { async get(path, { query }) {
    assert.equal(path, '/rest/supportCases');
    assert.equal(query.fields, 'id,customTags');
    return { data: { supportCases: [
      { id: 'one', customTags: ['Atención', 'ATENCIÓN', 'Campus'] },
      { id: 'two', customTags: [' atencio\u0301n '] },
      { id: 'three', customTags: [] },
    ] } };
  } });
  const summary = summarize(data, widget, { key: 'all' });
  assert.equal(summary.value, 3);
  assert.deepEqual(summary.points, [{ name: 'Atención', value: 2 }, { name: 'Campus', value: 1 }, { name: 'Uncategorized', value: 1 }]);
  const filters = [{ field: 'customTags', operator: 'eq', value: 'ATENCIÓN' }];
  assert.equal(summarize(data, { ...widget, filters }, { key: 'all' }).value, 2);
});

test('displays conversation status labels in groups and filter options even when Twenty omits option metadata', async () => {
  const catalog = await loadDashboardCatalog({ async query() {
    return {
      currentUser: { currentUserWorkspace: { objectPermissions: [permission('supportCases')] } },
      objects: { edges: [{ node: recordType('supportCases', [
        field('id', 'UUID'), field('status', 'SELECT', { options: [] }),
        field('automation', 'SELECT'),
        field('channel', 'SELECT', { options: [{ value: 'EMAIL', label: 'Buzón de soporte' }] }),
      ]) }], pageInfo: { hasNextPage: false } },
    };
  } });
  const api = { async get() {
    return { data: { supportCases: [
      { id: 'a', status: 'AUTOMATED', channel: 'EMAIL' },
      { id: 'b', status: 'IN_PROGRESS', channel: 'EMAIL' },
    ] } };
  } };
  const widget = normalizeWidget({ kind: 'bar', source: 'supportCases', groupBy: 'status', dateField: '' });
  for (const available of [catalog, builtinDashboardCatalog]) {
    const source = available.get('supportCases');
    assert.deepEqual(fieldOptions(source.fields.get('status')).find(option => option.value === 'IN_PROGRESS'), {
      value: 'IN_PROGRESS', label: 'In progress',
    });
    assert.deepEqual(fieldOptions(source.fields.get('automation')).find(option => option.value === 'FULL'), {
      value: 'FULL', label: 'Full',
    });
    const data = await fetchWorkspaceDataset(source, ['status', 'channel'], api);
    assert.deepEqual(summarize(data, widget, { key: 'all' }).points, [
      { name: 'Automatic', value: 1 }, { name: 'In progress', value: 1 },
    ]);
    const channelLabel = available === catalog ? 'Buzón de soporte' : 'Email';
    assert.deepEqual(summarize(data, { ...widget, groupBy: 'channel' }, { key: 'all' }).points, [{ name: channelLabel, value: 2 }]);
  }
});

test('saved exclusion filters combine with inclusion filters for scalar and array values', () => {
  const dashboard = createDashboard();
  dashboard.widgets = [normalizeWidget({ kind: 'bar', source: 'supportCases', dateField: '', groupBy: 'status', filters: [
    { field: 'channel', operator: 'eq', value: 'EMAIL' },
    { field: 'automation', operator: 'neq', value: 'FULL' },
    { field: 'customTags', operator: 'neq', value: 'verano' },
  ] })];
  const [widget] = importDashboard(exportDashboard(dashboard)).widgets;
  assert.deepEqual(widget.filters, dashboard.widgets[0].filters);
  const rows = [
    { id: '1', channel: 'EMAIL', automation: 'FULL', customTags: [] },
    { id: '2', channel: 'EMAIL', automation: 'NONE', customTags: ['VERANO', 'Campus'] },
    { id: '3', channel: 'EMAIL', automation: null, customTags: null },
    { id: '4', channel: 'WHATSAPP', automation: 'NONE', customTags: ['Campus'] },
    { id: '5', channel: 'EMAIL', automation: 'NONE', customTags: ['Verano Plus'] },
  ];
  assert.equal(summarize({ rows, complete: true, total: rows.length }, widget, { key: 'all' }).value, 2);
});

test('dataset page overlaps never inflate record count or hide missing records', async () => {
  const catalog = await loadDashboardCatalog({ async query() {
    return { ...workspaceMetadata, objects:{ ...workspaceMetadata.objects, pageInfo:{hasNextPage:false} } };
  }});
  const api = { async get(path,{query}) {
    return query.starting_after
      ? { data:{ deals:[{id:'second'},{id:'third'}] }, totalCount:4, pageInfo:{hasNextPage:false} }
      : { data:{ deals:[{id:'first'},{id:'second'}] }, totalCount:4, pageInfo:{hasNextPage:true,endCursor:'next'} };
  }};
  const data = await fetchWorkspaceDataset(catalog.get('deals'), [], api);
  assert.deepEqual(data.rows.map(row => row.id), ['first','second','third']);
  assert.equal(data.complete, false);
  assert.equal(data.total, 4);
});

const sourceForRecords={key:'deals',fields:new Map([
  ['createdAt',{key:'createdAt',column:'createdAt',kind:'dateTime',metadataType:'DATE_TIME'}],
  ['day',{key:'day',column:'day',kind:'date',metadataType:'DATE'}],
  ['status',{key:'status',column:'status',kind:'select',metadataType:'SELECT'}],
  ['labels',{key:'labels',column:'labels',kind:'array',metadataType:'ARRAY'}],
])};
const period={key:'custom',start:'2026-03-29',end:'2026-03-31'};
const won={field:'status',operator:'eq',value:'WON'};
const series={...makeWidget('line','deals'),dateField:'createdAt',compare:true,filters:[won]};

test('record queries share a calendar window that includes previous periods and per-widget overrides',()=>{
  const second={...series,compare:false,filters:[],periodOverride:{key:'custom',start:'2026-03-30',end:'2026-04-04'}};
  const from=new Date(2026,2,26).toISOString(),to=new Date(2026,3,5).toISOString();
  assert.equal(workspaceDatasetFilter(sourceForRecords,[series,second],period),
    'and(createdAt[gte]:'+from+',createdAt[lt]:'+to+')');
  assert.equal(workspaceDatasetFilter(sourceForRecords,[{...series,dateField:'day'}],period),
    'and(day[gte]:2026-03-26,day[lt]:2026-04-01,status[eq]:WON)');
  for(const other of [{dateField:'day'},{dateField:''},{periodOverride:{key:'all'}}]){
    assert.equal(workspaceDatasetFilter(sourceForRecords,[series,{...second,...other}],period),'');
  }
});

test('only readable, equivalent scalar filters shared by every widget are sent with record reads',()=>{
  const unsafe=[
    {...won,field:'secretText'},{...won,operator:'neq'},{...won,value:'WON),or(status[eq]:LOST)'},
    {...won,field:'labels'},{...won,field:'customTags'},
  ];
  const widget={...series,filters:[...unsafe,won]};
  assert.equal(workspaceDatasetFilter(sourceForRecords,[widget,series],{key:'all'}),'and(status[eq]:WON)');
  assert.equal(workspaceDatasetFilter(sourceForRecords,[{...series,filters:unsafe}],{key:'all'}),'');
  assert.equal(workspaceDatasetFilter(sourceForRecords,[widget,{...widget,source:'unreadable'}],period),'');
});

test('an oversized filtered dataset stops after one page and never exposes partial results',async()=>{
  const filter=workspaceDatasetFilter(sourceForRecords,[series],period);
  let requests=0;
  const data=await fetchWorkspaceDataset(sourceForRecords,workspaceWidgetFields(series),{async get(_path,{query}){
    requests++;
    assert.equal(query.filter,filter);
    return {data:{deals:[{id:'one'}]},totalCount:'3001',pageInfo:{hasNextPage:true,endCursor:'next'}};
  }},undefined,filter);
  assert.equal(requests,1);
  assert.equal(data.complete,false);
  assert.equal(data.total,3001);
  assert.deepEqual(data.rows,[]);
});

test('a complete narrow 3000-row dataset takes 15 reads while array projections keep small pages',async()=>{
  const calls=[];
  const api={async get(_path,{query}){
    calls.push(query.limit);
    const start=Number(query.starting_after??0),end=start+query.limit;
    const deals=Array.from({length:query.limit},(_,i)=>({id:String(start+i)}));
    return {data:{deals},totalCount:3000,pageInfo:{hasNextPage:end<3000,endCursor:String(end)}};
  }};
  const data=await fetchWorkspaceDataset(sourceForRecords,['status','createdAt'],api);
  assert.equal(data.complete,true);
  assert.equal(data.rows.length,3000);
  assert.deepEqual(calls,Array(15).fill(200));
  calls.length=0;
  assert.equal((await fetchWorkspaceDataset(sourceForRecords,['labels'],api)).complete,true);
  assert.deepEqual(calls,Array(50).fill(60));
});

test('all cursor reads keep the same filter and cancellation prevents another page',async()=>{
  const filter=workspaceDatasetFilter(sourceForRecords,[series],period);
  const controller=new AbortController();
  const cursors=[];
  const loading=fetchWorkspaceDataset(sourceForRecords,workspaceWidgetFields(series),{async get(_path,{query,signal}){
    assert.equal(query.filter,filter);
    assert.equal(signal,controller.signal);
    cursors.push(query.starting_after);
    if(cursors.length===2)controller.abort();
    return {data:{deals:[{id:String(cursors.length)}]},pageInfo:{hasNextPage:true,endCursor:'next'+cursors.length}};
  }},{cancelled:false,signal:controller.signal},filter);
  await assert.rejects(loading,/CANCELLED/);
  assert.deepEqual(cursors,[undefined,'next1']);
});

test('overlapping pages without totalCount cannot be reported as a complete sample',async()=>{
  const data=await fetchWorkspaceDataset(sourceForRecords,[],{async get(_path,{query}){
    return {data:{deals:[{id:'one'}]},pageInfo:{hasNextPage:!query.starting_after,endCursor:'next'}};
  }});
  assert.equal(data.complete,false);
});

test('switching locale or precision never reuses a stale metric formatter',()=>{
  for(const locale of ['es','ca','en','es']){
    const format=digits=>new Intl.NumberFormat(locale,{maximumFractionDigits:digits}).format(12.4);
    assert.equal(formatMetric(12.4,'avg',locale),format(1));
    assert.equal(formatMetric(12.4,'count',locale),format(0));
    assert.equal(formatMetric(12.4,'ratio',locale),format(1)+' %');
  }
});

test('a published dashboard starts metadata alongside its definition and skips unrelated catalog pages', async () => {
  const sources = Promise.withResolvers();
  let calls = 0;
  const catalog = loadDashboardCatalog({ async query() {
    calls++;
    assert.equal(calls, 1);
    return workspaceMetadata;
  }}, {sources:sources.promise});
  assert.equal(calls, 1);
  sources.resolve(new Set(['deals','hiddenDeals']));
  const visible = await catalog;
  assert.deepEqual([...visible.keys()], ['deals']);
  assert.ok(!visible.get('deals').fields.has('privateNote'));
  assert.equal(calls, 1);
});

test('scoped metadata follows cursors to find later objects and honours cancellation', async () => {
  const controller = new AbortController();
  const sources = Promise.resolve(new Set(['nextDeals']));
  const cursors = [];
  const client = { async query(request) {
    const after = request.objects.__args.paging.after;
    cursors.push(after);
    if (!after) return workspaceMetadata;
    return { objects: { edges: [{ node: recordType('nextDeals',[field('id','UUID')]) }], pageInfo:{hasNextPage:true,endCursor:'unnecessary'} } };
  }};
  const catalog = await loadDashboardCatalog(client, {sources});
  assert.deepEqual(cursors, [undefined,'next']);
  assert.deepEqual([...catalog.keys()], ['nextDeals']);
  const cancelled = loadDashboardCatalog(client, {sources,signal:controller.signal});
  controller.abort();
  await assert.rejects(cancelled, {name:'AbortError'});
  assert.equal(cursors.length, 3);
});

test('leaving the dashboard aborts the SDK metadata request already in flight', async t => {
  const controller = new AbortController();
  const started = Promise.withResolvers();
  t.mock.method(globalThis, 'fetch', (_url, init) => {
    started.resolve(init.signal);
    return new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(init.signal.reason), {once:true});
    });
  });
  const result = loadDashboardCatalog(undefined, {signal:controller.signal});
  assert.equal(await started.promise, controller.signal);
  controller.abort();
  await assert.rejects(result, {name:'AbortError'});
});

test('published support dashboards request just the standard sources, with live field permissions', async () => {
  const calls = [];
  const catalog = await loadDashboardCatalog({ async query(input) {
    calls.push(input);
    return {
      currentUser:{currentUserWorkspace:{objectPermissions:[permission('supportCases',{privateNote:{canRead:false}})]}},
      objects:{edges:['supportCases','supportMessages','supportEvaluations'].map(key=>({
        node:recordType(key,[field('id','UUID'),field('status','SELECT'),field('privateNote','TEXT')]),
      })),pageInfo:{hasNextPage:false}},
    };
  }}, {sources:Promise.resolve(new Set(['supportCases','supportMessages']))});
  assert.equal(calls.length,1);
  assert.equal(calls[0].objects.__args.filter.universalIdentifier.in.length,3);
  assert.deepEqual([...catalog.keys()],['supportCases']);
  assert.deepEqual([...catalog.get('supportCases').fields.keys()],['status']);
});

test('a custom dashboard widens only the unresolved metadata lookup and retains restrictions', async () => {
  const calls = [];
  const catalog = await loadDashboardCatalog({async query(input){
    calls.push(input);
    if(calls.length===1)return {...workspaceMetadata,objects:{edges:[],pageInfo:{hasNextPage:false}}};
    return workspaceMetadata;
  }},{sources:Promise.resolve(new Set(['deals','hiddenDeals']))});
  assert.equal(calls.length,2);
  assert.equal(calls[1].objects.__args.filter.universalIdentifier,undefined);
  assert.equal(calls[1].currentUser,undefined);
  assert.deepEqual([...catalog.keys()],['deals']);
  assert.ok(!catalog.get('deals').fields.has('privateNote'));
});
