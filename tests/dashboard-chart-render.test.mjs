import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { makeWidget, normalizeWidget } from '../src/lib/dashboard-model.ts';
import { defaultAnalysisQuery } from '../src/lib/dashboard-advanced-config.ts';
import { withFrontComponentLocale } from './fixtures/front-component-locale.mjs';

const loader=registerHooks({load(url,context,next){
  if(!url.endsWith('.tsx'))return next(url,context);
  const source=ts.transpileModule(readFileSync(new URL(url),'utf8'),{compilerOptions:{
    jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,
  }}).outputText;
  return {format:'module',source,shortCircuit:true};
}});
const { DashboardVisualization }=await import('../src/front-components/dashboard-visualization.tsx');
loader.deregister();
const renderChart=(props,locale='es-ES')=>withFrontComponentLocale(locale,
  ()=>renderToStaticMarkup(createElement(DashboardVisualization,props)));
const render=(widget,native)=>renderChart({
  widget,native,period:{key:'all'},dark:false,actions:{filter(){}},
});
const summary=(points)=>({kind:'summary',summary:{points,value:9,previous:null,complete:true,total:4,
  overlappingGroups:false,groupValues:points.map(p=>p.name)}});
const noGrid=html=>assert.doesNotMatch(html,/<table\b|\bCSV\b|en tabla|Ver registros|View records/i);

test('the answers widget renders complete text in a paginated list without a chart',()=>{
  const content='Pregunta completa.\nUna segunda línea sin abreviar.';
  const points=[content,'Hola','Gracias','Buenos días','Todo bien','Excelente'].map(name=>({name,value:null}));
  const html=render({...makeWidget('answers','companies'),groupBy:'notes'},summary(points));
  assert.match(html,/<ul[^>]+aria-label="Respuestas únicas"/);
  assert(html.includes(content));
  assert.match(html,/1–5 de 6/);
  assert.doesNotMatch(html,/omni-chart-ranking|omni-chart-metric__value/);
});

test('saved columns compare questions from different fields on one scale, in both data paths',()=>{
  const metrics=[
    {field:'staff',aggregation:'avg',label:'Tracte del monitoratge amb les famílies',color:'#114488'},
    {field:'facilities',aggregation:'avg',label:'Qualitat de les instal·lacions'},
    {field:'timing',aggregation:'avg',label:'Puntualitat'},
    {field:'expectations',aggregation:'avg',label:'Satisfacció de les expectatives'},
  ];
  const widget={...makeWidget('analysis','companies'),query:{...defaultAnalysisQuery(),visual:'vertical',maxRows:2,metrics}};
  const values=[4.74,4.37,4.74,4.68];
  const native={kind:'analysis',analysis:{recordCount:1,overlap:false,columns:[{label:'Valor',aggregation:'avg'}],
    rows:metrics.map((metric,index)=>({key:String(index),label:metric.label,values:[values[index]]}))}};
  const data={complete:true,total:1,fields:new Map(metrics.map(metric=>[metric.field,{label:metric.label,kind:'number'}])),
    rows:[Object.fromEntries(metrics.map((metric,index)=>[metric.field,values[index]]))]};
  for(const props of [{native},{data}]) {
    const input={widget,...props,period:{key:'all'},dark:false};
    const html=renderChart(input);
    assert.equal((html.match(/aria-label="Gráfico de columnas"/g)??[]).length,1);
    assert.equal((html.match(/class="omni-chart-columns__value"/g)??[]).length,4);
    assert.match(html,/background:#114488/);
    assert.match(html,/Satisfacció de les expectatives/);
    assert.match(html,/>4,68</);
    const english=renderChart(input,'en');
    assert.match(english,/aria-label="Column chart"/);
    assert.match(english,/Satisfacció de les expectatives/);
    assert.match(english,/>4\.68</);
  }
});

test('different operations keep the chosen orientation and use independent scales',()=>{
  const metrics=[{field:'sales',aggregation:'sum',label:'Ventas (€)'},{field:'hours',aggregation:'avg',label:'Duración (h)'}];
  for(const mode of ['metrics','grouped']){
    const analysis={recordCount:8,overlap:false,columns:mode==='metrics'?[{label:'Valor',aggregation:'sum'}]:metrics,
      rows:mode==='metrics'?
        [{key:'0',label:'Ventas (€)',values:[1500]},{key:'1',label:'Duración (h)',values:[0.5]}]:
        [{key:'["Norte"]',label:'Norte',values:[1500,0.5]}]};
    const widget={...makeWidget('analysis','companies'),query:{...defaultAnalysisQuery(),metrics,mode,dimensions:['city'],visual:'vertical'}};
    const html=render(widget,{kind:'analysis',analysis});
    assert.match(html,/Escalas independientes/);
    assert.equal((html.match(/aria-label="Gráfico de columnas"/g)??[]).length,2);
    assert.match(html,/>0,5</);
    assert.doesNotMatch(html,/aria-label="Gráfico de barras"/);
  }
});

test('columns expose details on the marks, including zero and missing values when labels are hidden',()=>{
  const query={...defaultAnalysisQuery(),mode:'distribution',visual:'vertical'};
  const analysis={recordCount:2,overlap:false,columns:[{label:'Registros',aggregation:'count'}],
    rows:[{key:'a',label:'Cero',values:[0]},{key:'b',label:'Sin respuesta',values:[null]}]};
  const widget={...makeWidget('analysis'),query,appearance:{chart:{values:false}}};
  const html=render(widget,{kind:'analysis',analysis});
  assert.doesNotMatch(html,/class="omni-chart-columns__value"/);
  assert.doesNotMatch(html,/Consultar valores|<summary>/);
  assert.match(html,/data-chart-point="a"[^>]*aria-label="Cero · 0"/);
  assert.match(html,/data-chart-point="b"[^>]*aria-label="Sin respuesta · Sin valor"/);
});

test('a saved table renders a signed ranking, with category filters, null and zero preserved',()=>{
  const widget={...makeWidget('table','companies'),aggregation:'sum',valueField:'score',groupBy:'city'};
  const html=render(widget,summary([{name:'Norte',value:8},{name:'Sur',value:-3},{name:'Este',value:0},{name:'Oeste',value:null}]));
  noGrid(html);
  for(const label of ['Norte','Sur','Este','Oeste','Filtrar por Norte','Sin valor','-3'])assert(html.includes(label),label);
  assert.match(html,/Gráfico de barras|Ranking/);
});

test('legacy grouped analyses retain every series on independent scales, including an incompatible stack',()=>{
  const query={...defaultAnalysisQuery(),mode:'grouped',dimensions:['city'],metrics:[
    {field:'amount',aggregation:'sum',label:'Ventas (€)'},{field:'hours',aggregation:'avg',label:'Duración (h)'}]};
  const data={kind:'analysis',analysis:{recordCount:5,overlap:false,columns:query.metrics,rows:[
    {key:'["Norte"]',label:'Norte',values:[10000,2.5]},{key:'["Sur"]',label:'Sur',values:[-20,null]},
  ]}};
  for(const visual of ['table','stackedPercent']){
    const html=render({...makeWidget('analysis','companies'),query:{...query,visual}},data);
    noGrid(html);
    assert.match(html,/Ventas \(€\)/);assert.match(html,/Duración \(h\)/);
    assert.match(html,/10[.  ]?000/);assert.match(html,/2,5/);assert.match(html,/Sin valor/);
    assert.equal((html.match(/aria-label="Gráfico de barras"/g)??[]).length,2);
  }
});

test('timelines and donuts expose exact values without a table',()=>{
  const points=[{name:'2026-01-01',value:3},{name:'2026-01-02',value:null},{name:'2026-01-03',value:6}];
  for(const kind of ['line','area','donut']){
    const html=render(makeWidget(kind,'companies'),summary(points));
    noGrid(html);
    assert(html.includes('2026-01-01'));assert(html.includes('2026-01-03'));
  }
});

test('all 24 hours fit one column plot and offer exact values by hour',()=>{
  const points=Array.from({length:24},(_,i)=>({name:String(i).padStart(2,'0')+':00',value:i===0?null:i}));
  const html=render(makeWidget('hour','companies'),summary(points));
  assert.match(html,/repeat\(24,minmax\(0,1fr\)\)/);
  assert.doesNotMatch(html,/Consultar (punto|valor)|<select\b/);
  assert.match(html,/aria-label="Horas del día"[^>]+tabindex="0"/);
  assert.match(html,/00:00 · Sin valor/);
  assert.match(html,/23:00 · 23/);
  noGrid(html);
});

test('rankings, heatmaps, stacks, and unlabelled donut segments expose direct inspection targets',()=>{
  const grouped={...defaultAnalysisQuery(),mode:'grouped',dimensions:['city'],visual:'stackedPercent',metrics:[
    {field:'a',aggregation:'sum',label:'Entregadas'},{field:'b',aggregation:'sum',label:'Pendientes'}]};
  const charts=[
    render(makeWidget('bar','companies'),summary([{name:'Categoría larga',value:3}])),
    render({...makeWidget('hour','companies'),appearance:{chart:{hourStyle:'heatmap'}}},summary([{name:'00:00',value:3}])),
    render({...makeWidget('donut','companies'),appearance:{showLegend:false}},summary([{name:'LUNES',value:3}])),
    render({...makeWidget('analysis','companies'),query:grouped},{kind:'analysis',analysis:{recordCount:5,overlap:false,
      columns:grouped.metrics,rows:[{key:'["Norte"]',label:'Norte',values:[3,2]}]}}),
  ];
  for(const html of charts){
    assert.match(html,/data-chart-point=/);
    assert.doesNotMatch(html,/Consultar (punto|valores)/);
  }
  assert.match(charts[2],/<path[^>]+tabindex="0"[^>]+aria-label="LUNES · 3 · 100 %"/i);
  assert.match(charts[3],/Entregadas: 3 · 60 %/);
});

test('a high-cardinality ranking and an all-zero donut keep the individual categories reachable',()=>{
  const points=Array.from({length:11},(_,i)=>({name:'Grupo '+i,value:0}));
  for(const kind of ['table','donut']){
    const html=render(makeWidget(kind,'companies'),summary(points));
    assert.match(html,/1–5 de 11/);
    assert.match(html,/Siguiente/);
    noGrid(html);
  }
});

test('donut layout reserves only visible legend rows, independently of the number of sectors',()=>{
  const widget={...makeWidget('donut','companies'),groupBy:'city'};
  const labels=['Una categoría con un nombre largo que debe poder ocupar varias líneas','Sur','Este','Oeste','Centro','Otra','Final'];
  const points=labels.map((name,i)=>({name,value:labels.length-i}));
  const pagination={enabled:true,size:5};
  const plot=(rows,showLegend=true)=>render({...widget,appearance:{pagination,showLegend}},summary(rows));
  const page=plot(points);
  assert.match(page,/--omni-donut-rows:5/);
  assert.equal(page.match(/class="omni-chart-donut__key"/g)?.length,5);
  assert.equal(page.match(/class="omni-chart-donut__filter"/g)?.length,5);
  assert.equal(page.match(/<path [^>]+data-chart-point=/g)?.length,6); // Includes the remaining categories as a sector.
  assert(page.includes(labels[0]));
  const hidden=plot(points,false);
  assert.match(hidden,/--omni-donut-rows:0/);
  assert.doesNotMatch(hidden,/class="omni-chart-donut__legend"/);
  const zero=plot([points[0],{name:'Sin registros',value:0}]);
  assert.match(zero,/--omni-donut-rows:2/);
  assert.equal(zero.match(/<path [^>]+data-chart-point=/g)?.length,1);
});

test('a donut with overlapping groups uses a ranking to avoid presenting duplicates as parts of a total',()=>{
  const data=summary([{name:'Norte',value:7},{name:'Sur',value:5}]);
  data.summary.overlappingGroups=true;
  const html=render(makeWidget('donut','companies'),data);
  assert.doesNotMatch(html,/omni-chart-donut__figure/);
  assert.match(html,/Gráfico de barras/);
  assert.match(html,/Un registro puede aparecer en varios grupos/);
});

test('all-time KPIs omit previous-period feedback and null stays distinct from a measured zero',()=>{
  const html=render({...makeWidget('kpi'),compare:true},summary([]));
  assert.doesNotMatch(html,/período anterior|comparación disponible/);
  const data=summary([]);
  data.summary.value=null;
  assert.match(render(makeWidget('kpi'),data),/Sin valor/);
  data.summary.value=0;
  assert.doesNotMatch(render(makeWidget('kpi'),data),/Sin valor/);
});

test('moving a widget skips its chart, while data, query, appearance and filter actions invalidate it',()=>{
  const widget=makeWidget('bar','companies');
  const props={widget,period:{key:'7d'},dark:false,native:summary([{name:'Norte',value:1}]),actions:{filter(){}}};
  const moved={...props,widget:{...widget,position:{x:4,y:3},width:8,height:5},period:{key:'7d'}};
  assert.equal(DashboardVisualization.compare(props,moved),true);
  for(const changed of [
    {...moved,native:summary([{name:'Norte',value:2}])},
    {...moved,widget:{...widget,groupBy:'category'}},
    {...moved,widget:{...widget,appearance:{accent:'#112233'}}},
    {...moved,actions:{filter(){}}},{...moved,period:{key:'30d'}},
  ])assert.equal(DashboardVisualization.compare(props,changed),false);
});

test('Twenty can draw each donut sector once, including a complete circle, without pathLength normalization',()=>{
  const widget=makeWidget('donut','companies');
  const html=render(widget,summary([3,2,2,1].map((value,index)=>({name:'Grupo '+index,value}))));
  assert.doesNotMatch(html,/pathLength|stroke-dasharray|stroke-dashoffset/);
  const arcs=[...html.matchAll(/<path[^>]*\bd="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(arcs.length,4);
  assert(arcs.every(d=>d.startsWith('M')&&d.endsWith('Z')&&!/NaN|Infinity/.test(d)));
  assert.equal(new Set(arcs).size,4);
  const whole=render(widget,summary([{name:'Único',value:1}]));
  const circle=whole.match(/<path[^>]*\bd="([^"]+)"/)?.[1];
  assert.match(circle,/^M0,-72A72,72,.*M0,-56A56,56,.*Z$/);
  assert.doesNotMatch(whole,/<text\b/);
});

test('responsive timeline strokes are set in CSS and markers use fixed pixel sizes',()=>{
  const html=render(makeWidget('line','companies'),summary([{name:'A',value:0},{name:'B',value:4}]));
  assert.match(html,/<path[^>]*style="[^"]*vector-effect:non-scaling-stroke/);
  assert.doesNotMatch(html,/<circle\b/);
});


test('time series draw separate runs across missing values and use the plot for inspection',()=>{
  const widget=makeWidget('area','companies');
  const data=summary([1,4,3,null,5,7,6].map((value,index)=>({name:'Período '+index,value})));
  const html=render(widget,data);
  assert.equal((html.match(/stroke-width="2.25"/g)??[]).length,2);
  assert.match(html, /d="M[\d.]+,[\d.]+C/);
  assert.match(html, /role="application"[^>]+tabindex="0"/i);
  assert.match(html, /data-period="Período 3"/);
  assert.match(html, /<linearGradient id=/);
  assert.doesNotMatch(html, /type="range"|role="slider"|NaN|Infinity/);
});

test('historical timelines allocate horizontal distance to missing calendar months',()=>{
  const html=render(makeWidget('line','companies'),summary([
    {name:'2026-01',value:1},{name:'2026-02',value:2},{name:'2026-04',value:3},
  ]));
  assert.match(html, /d="M6,[\d.]+L102,[\d.]+L294,/);
  assert.match(html, /abril de 2026/);
});


test('comparison cards show the aggregate, both series and a signed change',()=>{
  const widget={...makeWidget('line','companies'),periodOverride:{key:'7d'},compare:true};
  const data=summary([{name:'2026-12-01',value:1},{name:'2026-12-02',value:2}]);
  data.summary.value=3;
  data.summary.previous=2;
  data.summary.previousPoints=[{name:'2026-11-24',value:0},{name:'2026-11-25',value:2}];
  const html=render(widget,data);
  assert.match(html,/omni-chart-metric__value[^>]*>3</);
  assert.match(html,/\+50 %/);
  assert.match(html,/aria-label="Períodos comparados"/);
  assert.match(html,/stroke-dasharray="4 4"/);
  assert.doesNotMatch(html,/<input[^>]*type="range"/);
});

test('link lists show ordered titles and honor the icon color and visibility of each link', () => {
  const widget={...makeWidget('links'),links:[
    {id:'link-help',title:'Ayuda',url:'https://example.com/help',icon:'IconHelp',color:'#113377',showIcon:true},
    {id:'link-cases',title:'Casos',url:'/objects/supportCases',icon:'IconInbox',color:'#336644',showIcon:false},
    {id:'link-invalid',title:'No publicable',url:'javascript:alert(1)',icon:'IconLink',color:'',showIcon:true},
  ]};
  const html=render(widget);
  const links=[...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g)];
  assert.deepEqual(links.map(match=>match[1]),['https://example.com/help','/objects/supportCases']);
  assert.match(links[0][2],/color:#113377[^]*<svg[^]*Ayuda/);
  assert.match(links[1][2],/Casos/);
  assert.doesNotMatch(links[1][2],/<svg/);
  assert.doesNotMatch(html,/javascript:|No publicable/);
});

test('widget page size applies to rankings, timelines, hourly widgets, responses, and link lists', () => {
  const cases = [
    ['bar', ['First category', 'Second category', 'Third category']],
    ['line', ['2026-12-01', '2026-12-02', '2026-12-03']],
    ['area', ['2026-12-01', '2026-12-02', '2026-12-03']],
    ['hour', ['00:00', '01:00', '02:00']],
    ['answers', ['First answer', 'Second answer', 'Third answer']],
    ['links', ['First link', 'Second link', 'Third link']],
  ];
  for (const [kind, labels] of cases) {
    const points = labels.map((name, index) => ({ name, value: index + 1 }));
    const widget = makeWidget(kind, 'companies');
    if (kind === 'links') widget.links = labels.map((title, index) => ({
      id: 'link-id-' + index, title, url: 'https://example.com/' + index, icon: 'IconLink', showIcon: true,
    }));
    const paged = render({ ...widget, appearance: { pagination: { enabled: true, size: 2 } } }, summary(points));
    assert.match(paged, /1–2 de 3/, kind);
    assert(!paged.includes(labels[2]), kind + ' hides later items on the first page');

    const unpaged = render({ ...widget, appearance: { pagination: { enabled: false, size: 2 } } }, summary(points));
    assert.doesNotMatch(unpaged, /1–2 de 3|omni-widget-pager/, kind);
    assert(unpaged.includes(labels[2]), kind + ' includes later items with pagination disabled');
  }
});

test('widgets can hide independent counts and notes while keeping their data visible', () => {
  const query = { ...defaultAnalysisQuery(), mode: 'distribution', visual: 'vertical' };
  const native = {
    kind: 'analysis',
    analysis: {
      recordCount: 67,
      overlap: true,
      columns: [{ label: 'Records', aggregation: 'count' }],
      rows: [{ key: 'activity', label: 'Cycling', values: [27] }],
    },
  };
  const widget = { ...makeWidget('analysis'), query };
  const countHidden = render({ ...widget, appearance: { visibility: { recordCount: false } } }, native);
  assert.doesNotMatch(countHidden, /67 registros/);
  assert.match(countHidden, /Un registro puede pertenecer a varias categorías/);
  assert.match(countHidden, /Cycling/);

  const noteHidden = render({ ...widget, appearance: { visibility: { overlapNote: false } } }, native);
  assert.match(noteHidden, /67 registros/);
  assert.doesNotMatch(noteHidden, /Un registro puede pertenecer a varias categorías/);
  assert.match(noteHidden, /Cycling/);
});

test('explicit analysis pagination reaches groups beyond the saved legacy category limit', () => {
  const query = { ...defaultAnalysisQuery(), mode: 'distribution', visual: 'vertical', maxRows: 2 };
  const native = {
    kind: 'analysis',
    analysis: {
      recordCount: 30,
      overlap: false,
      columns: [{ label: 'Records', aggregation: 'count' }],
      rows: Array.from({ length: 10 }, (_, index) => ({ key: String(index), label: 'Category ' + index, values: [3] })),
    },
  };
  const widget = { ...makeWidget('analysis'), query };
  assert.doesNotMatch(render(widget, native), /Category 9/);
  const pager = render({ ...widget, appearance: { pagination: { enabled: true, size: 4 } } }, native);
  assert.match(pager, /1–4 de 10/);
  assert.match(pager, /Category 3/);
  assert.doesNotMatch(pager, /Category 4/);
  const unpaged = render({ ...widget, appearance: { pagination: { enabled: false, size: 4 } } }, native);
  assert.match(unpaged, /Category 9/);
  assert.doesNotMatch(unpaged, /omni-widget-pager/);
});

test('advanced metrics can be hidden without changing formats or the labels of remaining metrics', () => {
  const query = {
    ...defaultAnalysisQuery(),
    visual: 'kpis',
    metrics: [
      { field: '', aggregation: 'count', label: 'Hidden count', visible: false },
      { field: 'score', aggregation: 'avg', label: 'Visible mean' },
    ],
  };
  const native = {
    kind: 'analysis',
    analysis: {
      recordCount: 22,
      overlap: false,
      columns: [{ label: 'Value', aggregation: 'count' }],
      rows: [
        { key: '0', label: 'Hidden count', values: [22] },
        { key: '1', label: 'Visible mean', values: [4.25] },
      ],
    },
  };
  const html = render({ ...makeWidget('analysis'), query }, native);
  assert.doesNotMatch(html, /Hidden count/);
  assert.match(html, /Visible mean/);
  assert.match(html, />4,25</);
});

test('dashboard colors are inherited and can be overridden by a widget',()=>{
  const points=[{name:'East',value:9},{name:'West',value:3}];
  const theme={accent:'#A92C72',palette:'custom',customColors:['#9E0018','#032C95']};
  const input={native:summary(points),period:{key:'all'},dark:false,theme};
  const donut=makeWidget('donut');
  const html=renderChart({...input,widget:donut});
  assert.match(html,/fill="#9E0018"/);
  assert.match(html,/fill="#032C95"/);
  assert.doesNotMatch(html,/fill="#A92C72"/);
  const local=renderChart({...input,widget:{...donut,appearance:{accent:'#187146',chart:{palette:'custom',customColors:['#342D73','#6C396F']}}}});
  assert.match(local,/fill="#187146"/);
  assert.match(local,/fill="#6C396F"/);
  assert.doesNotMatch(local,/fill="#(A92C72|9E0018|032C95)"/);
  assert.match(renderChart({...input,widget:makeWidget('bar')}),/background:#A92C72/);
});

test('existing widgets follow the exact workspace accent when only the theme changes', () => {
  const native = summary([{name:'2026-01-01',value:3},{name:'2026-01-02',value:6}]);
  const theme = {accent:'#315EAF',palette:'custom',customColors:['#00E382','#00C682']};
  for (const [kind, mark] of [['kpi','color:'],['area','stroke="'],['line','stroke="'],['bar','background:']]) {
    const widget = normalizeWidget({...makeWidget(kind), appearance:kind==='line'?undefined:{valueSize:48}});
    const before = {widget,native,period:{key:'all'},dark:false,theme};
    const after = {...before,theme:{...theme,accent:'#00E382'}};
    assert.equal(DashboardVisualization.compare(before,after),false);
    assert.ok(renderChart(before).includes(mark+'#315EAF'),kind);
    assert.ok(renderChart(after).includes(mark+'#00E382'),kind);
    assert.ok(!widget.appearance?.accent);
  }
});

test('advanced KPI values inherit the workspace color while local metrics and links keep their own ink', () => {
  const theme = {accent:'#00E382'};
  const metrics = [{field:'',aggregation:'count',label:'Total'},{field:'',aggregation:'count',label:'Local',color:'#114488'}];
  const widget = {...makeWidget('analysis'),query:{...defaultAnalysisQuery(),visual:'kpis',metrics}};
  const native = {kind:'analysis',analysis:{recordCount:9,overlap:false,columns:[{label:'Value',aggregation:'count'}],
    rows:metrics.map(({label})=>({key:label,label,values:[9]}))}};
  const props = {theme,period:{key:'all'},dark:false};
  const html = renderChart({...props,widget,native});
  assert.match(html,/color:#00E382/);
  assert.match(html,/color:#114488/);
  const link = renderChart({...props,widget:{...makeWidget('shortcut'),url:'https://example.com'}});
  assert.match(link,/<a [^>]+color:#00884e/i);
});

test('uneven time series separate calendar labels without losing inspection points',()=>{
  const months=['2021-01','2021-02','2021-03','2021-04','2025-01'];
  const html=render(makeWidget('line','companies'),summary(months.map((name,index)=>({name,value:index+1}))));
  for(const name of months)assert(html.includes('data-period="'+name+'"'));
  const axis=html.match(/class="omni-chart-timeline__dates"[^>]*>(.*?)<\/div>/)?.[1];
  assert(axis.includes('enero de 2021')&&axis.includes('enero de 2025'));
  assert.doesNotMatch(axis,/febrero de 2021|marzo de 2021|abril de 2021/);
});

test('short pages of wide columns keep their own scroll area and exact value labels',()=>{
  const query={...defaultAnalysisQuery(),mode:'distribution',visual:'vertical'};
  const rows=['Barcelona','Girona','Lleida','Tarragona'].map((label,i)=>({key:String(i),label,values:[12000000+i]}));
  const native={kind:'analysis',analysis:{recordCount:5,overlap:false,columns:[{label:'Value',aggregation:'count'}],rows}};
  const html=render({...makeWidget('analysis'),query,appearance:{suffix:' €',visibility:{tooltips:false}}},native);
  assert.match(html,/class="omni-chart-columns__viewport"/);
  for(const [i,row] of rows.entries()){
    assert(html.includes('>'+row.label+'<'));
    assert(html.includes('>12.000.00'+i+' €<'));
  }
  assert.doesNotMatch(html,/omni-widget-pager/);
});

test('compact page controls keep their localized names when space only allows arrows',()=>{
  const html=render(makeWidget('answers'),summary(Array.from({length:6},(_,i)=>({name:String(i),value:null}))));
  assert.match(html,/<button[^>]*aria-label="Anterior"[^>]*disabled/);
  assert.match(html,/<button[^>]*aria-label="Siguiente"/);
});

test('inherited widget ink remains readable on dark and custom surfaces without changing explicit accents', () => {
  const input = { native:summary([]), period:{key:'all'}, dark:true, theme:{accent:'#222B36'} };
  const metric = makeWidget('kpi');
  const valueColor = widget => renderChart({...input,widget}).match(/class="omni-chart-metric__value"[^>]*color:(#[0-9a-f]{6})/i)?.[1];
  assert.match(valueColor(metric), /^#[0-9a-f]{6}$/i);
  assert.notEqual(valueColor(metric).toLowerCase(), '#222b36');
  assert.notEqual(valueColor({...metric,appearance:{background:'#232C37'}}).toLowerCase(), '#222b36');
  assert.equal(valueColor({...metric,appearance:{background:'#FFFFFF'}}), '#222B36');
  assert.equal(valueColor({...metric,appearance:{accent:'#CC5577'}}), '#CC5577');
});
