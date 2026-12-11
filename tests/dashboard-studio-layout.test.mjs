import test from 'node:test';
import assert from 'node:assert/strict';
import * as model from '../src/lib/dashboard-model.ts';
import { importDashboard, exportDashboard } from '../src/lib/dashboard-store.ts';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const fixture = () => ({...model.createDashboard(),widgets:[
  {...model.makeWidget('kpi'),id:'widget-a',width:6,height:3},
  {...model.makeWidget('bar'),id:'widget-b',width:6,height:5},
  {...model.makeWidget('table'),id:'widget-c',width:6,height:4},
]});
const rect = w => ({x:w.position.x,y:w.position.y,w:w.width,h:w.height});
const overlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
function assertLayout(d){
  const boxes=d.widgets.map(rect);
  for(const [i,a] of boxes.entries()){
    assert(Number.isInteger(a.x)&&Number.isInteger(a.y));
    assert(a.x>=0&&a.y>=0&&a.x+a.w<=12&&a.y+a.h<=432);
    assert(boxes.every((b,j)=>i===j||!overlap(a,b)));
  }
}

test('legacy dashboards are placed in stable rows, without changing original configuration or IDs',()=>{
  const d=fixture(), before=JSON.stringify(d);
  const placed=model.layoutDashboard(d);
  assert.deepEqual(placed.widgets.map(w=>w.position),[{x:0,y:0},{x:6,y:0},{x:0,y:5}]);
  assert.equal(JSON.stringify(d),before);
  assert.deepEqual(placed.widgets.map(({position,...w})=>w),d.widgets);
  assert.deepEqual(model.layoutDashboard(placed),placed);
  assertLayout(placed);
});

test('moving an explicit widget gives it priority and resolves collisions deterministically',()=>{
  const d=model.layoutDashboard(fixture());
  const moved=model.moveDashboardWidgetTo(d,'widget-c',0,0);
  assert.deepEqual(moved.widgets.find(w=>w.id==='widget-c').position,{x:0,y:0});
  assert.deepEqual(moved.widgets.find(w=>w.id==='widget-b').position,{x:6,y:0});
  assert.deepEqual(model.moveDashboardWidgetTo(d,'widget-c',0,0),moved);
  assertLayout(moved);
  assert.equal(model.moveDashboardWidgetTo(d,'missing-id',0,0),d);
  assert.deepEqual(d.widgets[2].position,{x:0,y:5});
  assert.deepEqual(moved.widgets[2].filters,d.widgets[2].filters);
});

test('resize and out-of-bounds moves cannot overlap or create unbounded rows',()=>{
  const d=model.layoutDashboard(fixture());
  const resized=model.resizePositionedWidget(d,'widget-b',12,12);
  assert.equal(resized.widgets[1].width,12);
  assert.equal(resized.widgets[1].height,12);
  assertLayout(resized);
  const moved=model.moveDashboardWidgetTo(resized,'widget-b',900,999999);
  assertLayout(moved);
  assert.equal(model.moveDashboardWidgetTo(d,'widget-a',NaN,0),d);
});

test('drag resizing accepts intermediate grid columns and preserves them after reload',()=>{
  const start=model.layoutDashboard(fixture());
  const five=model.resizePositionedWidget(start,'widget-a',5,4);
  assert.equal(five.widgets[0].width,5);
  assert.equal(model.normalizeDashboard(five).widgets[0].width,5);
  assertLayout(five);
});

test('desktop, tablet and narrow canvas deltas snap to the observed track pitch',async()=>{
  const {previewCanvasDrag,canvasActionAtCell}=await import('../src/lib/dashboard-canvas.ts');
  const start=model.layoutDashboard(fixture());
  for(const width of [1272,672,480]){
    const dx=(width+12)/12*2;
    const moved=previewCanvasDrag(start,'widget-c','move',dx,60,width);
    assert.deepEqual(moved.widgets[2].position,{x:2,y:6});
    const resized=previewCanvasDrag(start,'widget-a','resize',-dx/2,120,width);
    assert.deepEqual(rect(resized.widgets[0]),{x:0,y:0,w:5,h:5});
    assertLayout(moved);assertLayout(resized);
  }
  assert.equal(previewCanvasDrag(start,'widget-a','move',4,0,0),start);
  assert.equal(previewCanvasDrag(start,'widget-a','move',1,1,672),start);
  const chosen=canvasActionAtCell(start,'widget-c','move',3,9);
  assert.deepEqual(chosen.widgets[2].position,{x:3,y:9});
  const corner=canvasActionAtCell(start,'widget-c','resize',4,10);
  assert.deepEqual(rect(corner.widgets[2]),{x:0,y:5,w:5,h:6});
  const history=model.applyDraftChange(model.createDraftHistory(start),()=>chosen);
  assert.deepEqual(model.undoDraft(history).present,start);
});

test('mobile before/after exchanges adjacent widgets in the order shown by the viewer',async()=>{
  const {stepCanvasWidget}=await import('../src/lib/dashboard-canvas.ts');
  const start=model.layoutDashboard(fixture());
  const sorted=d=>[...d.widgets].sort((a,b)=>a.position.y-b.position.y||a.position.x-b.position.x).map(w=>w.id);
  const moved=stepCanvasWidget(start,'widget-a',1);
  assert.deepEqual(sorted(moved),['widget-b','widget-a','widget-c']);
  assert.deepEqual(sorted(stepCanvasWidget(moved,'widget-a',-1)),sorted(start));
  assert.equal(stepCanvasWidget(start,'widget-a',-1),start);
  assertLayout(moved);
});

test('mixed layouts preserve valid explicit positions; new widgets get a free position',()=>{
  const d=model.layoutDashboard(fixture());
  const appended=model.layoutDashboard({...d,widgets:[...d.widgets,{...model.makeWidget('kpi'),id:'widget-d'}]});
  assert.deepEqual(appended.widgets.slice(0,3).map(w=>w.position),d.widgets.map(w=>w.position));
  assertLayout(appended);
});

test('legacy import remains supported, and positional export round-trips with schema 3',()=>{
  const legacy=fixture();
  const old=JSON.stringify({schemaVersion:2,dashboard:legacy});
  assert.deepEqual(importDashboard(old).widgets.map(w=>w.id),legacy.widgets.map(w=>w.id));
  const d=model.moveDashboardWidgetTo(model.layoutDashboard(legacy),'widget-a',3,8);
  const encoded=exportDashboard(d);
  assert.equal(JSON.parse(encoded).schemaVersion,3);
  assert.deepEqual(importDashboard(encoded).widgets.map(w=>w.position),d.widgets.map(w=>w.position));
  assert.equal(JSON.parse(exportDashboard(legacy)).schemaVersion,2);
  assertLayout(model.normalizeDashboard({...d,widgets:d.widgets.map(w=>({...w,position:{x:-999,y:999999}}))}));
});

test('draft history records one change at a time, ignores no-ops, supports undo/redo and clears redo after a new change',()=>{
  const start=model.createDraftHistory(model.layoutDashboard(fixture()));
  const moved=model.applyDraftChange(start,d=>model.moveDashboardWidgetTo(d,'widget-a',2,9));
  assert.equal(moved.past.length,1);
  assert.equal(model.applyDraftChange(moved,d=>d),moved);
  const undone=model.undoDraft(moved);
  assert.deepEqual(undone.present,start.present);
  assert.deepEqual(model.redoDraft(undone).present,moved.present);
  const divergent=model.applyDraftChange(undone,d=>({...d,title:'New title'}));
  assert.equal(divergent.future.length,0);
  assert.equal(model.redoDraft(divergent),divergent);
  assert.equal(model.createDraftHistory(null).present,null);
});
test('Studio integrates persistent coordinates, a reversible gesture preview and visible inspector controls',()=>{
  const ui=read('src/ui/dashboard-page.tsx');
  assert.match(ui,/layoutDashboard\(/);
  assert.match(ui,/canvasActionAtCell\(/);
  assert.match(ui,/gesturePreview/);
  assert.match(ui,/t\('Apply to dashboard'\)/);
  assert.match(ui,/pendingPositions\?\.get\(w.id\)/);
  assert.match(ui,/aria-label=\{t\('Undo'\)\}/);
  assert.match(ui,/aria-label=\{t\('Redo'\)\}/);
  assert.match(ui,/t\('Starting column'\)/);
  assert.match(ui,/t\('Starting row'\)/);
  assert.doesNotMatch(ui,/\(x-start\.startX\)\/72/);
});
