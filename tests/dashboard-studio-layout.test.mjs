import test from 'node:test';
import assert from 'node:assert/strict';
import * as canvas from '../src/lib/dashboard-canvas.ts';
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
  assert.match(ui,/replaceCanvasWidget\(d,placed\)/);
  assert.match(ui,/canvasActionAtCell\(/);
  assert.match(ui,/gesturePreview/);
  assert.match(ui,/t\('Apply to dashboard'\)/);
  assert.match(ui,/gridArea\(dragBox\)/);
  assert.doesNotMatch(ui,/pendingPositions/);
  assert.match(ui,/aria-label=\{t\('Undo'\)\}/);
  assert.match(ui,/aria-label=\{t\('Redo'\)\}/);
  assert.match(ui,/t\('Starting column'\)/);
  assert.match(ui,/t\('Starting row'\)/);
  assert.doesNotMatch(ui,/\(x-start\.startX\)\/72/);
});

test('partial overlaps are inert, exact drops swap only matching slots and undo as one edit', () => {
  const d = model.layoutDashboard({...model.createDashboard(),widgets:[
    ...Array.from({length:4},()=>model.makeWidget('kpi')), model.makeWidget('line'), model.makeWidget('donut'),
  ]});
  const [a,b] = d.widgets, before = structuredClone(d);
  const drag = (dx,dy=0) => canvas.proposeCanvasDrag(d,a.id,'move',dx,dy,1188);
  assert.equal(drag(2),undefined);
  assert.equal(drag(100).blockedBy,b);
  assert.equal(drag(100).layout,d);
  assert.equal(canvas.proposeCanvasDrag(d,b.id,'move',-100,0,1188).layout,d);
  assert.equal(canvas.proposeCanvasDrag(d,b.id,'move',-180,0,1188).swapWith,a);
  const stack=model.layoutDashboard({...d,widgets:[model.makeWidget('line'),model.makeWidget('line'),model.makeWidget('line')]});
  const lower=stack.widgets[2];
  assert.equal(canvas.proposeCanvasDrag(stack,lower.id,'move',0,-72,1188).layout,stack);
  assert.equal(canvas.proposeCanvasDrag(stack,lower.id,'move',0,-230,1188).swapWith,stack.widgets[0]);
  assert.equal(drag(0,144).layout,d);
  assert.equal(canvas.canvasActionAtCell(d,a.id,'resize',3,1),d);
  const swap = drag(300);
  assert.equal(swap.swapWith,b);
  assert.deepEqual(drag(420,50).layout,swap.layout);
  assert.equal(drag(1500),undefined);
  assert.equal(drag(-200),undefined);
  assert.deepEqual(swap.layout.widgets[0],{...a,position:b.position});
  assert.deepEqual(swap.layout.widgets[1],{...b,position:a.position});
  d.widgets.slice(2).forEach((w,i)=>assert.equal(swap.layout.widgets[i+2],w));
  assert.deepEqual(d,before);
  const initial = model.createDraftHistory(d);
  assert.equal(model.applyDraftChange(initial,()=>drag(100).layout),initial);
  const edited = model.applyDraftChange(initial,()=>swap.layout);
  assert.equal(edited.past.length,1);
  assert.deepEqual(model.undoDraft(edited).present,d);
  assert.deepEqual(model.redoDraft(model.undoDraft(edited)).present,swap.layout);
});

test('swapping unequal slots is reversible without relocating any other widget or losing settings', () => {
  const d=model.layoutDashboard(fixture());
  const [a,b,c]=d.widgets;
  const swapped=canvas.swapCanvasSlots(d,a.id,c.id);
  assert.deepEqual(rect(swapped.widgets[0]),rect(c));
  assert.deepEqual(rect(swapped.widgets[2]),rect(a));
  assert.equal(swapped.widgets[1],b);
  assert.deepEqual(canvas.swapCanvasSlots(swapped,c.id,a.id),d);
  assert.deepEqual(canvas.stepCanvasWidget(canvas.stepCanvasWidget(d,a.id,1),a.id,-1),d);
  assertLayout(swapped);
  assert.deepEqual(importDashboard(exportDashboard(swapped)).widgets,swapped.widgets);
});

test('whole row moves keep staggered widgets together, preserve gaps and reverse exactly', () => {
  const tile=(x,y,width,height)=>({...model.makeWidget('bar'),position:{x,y},width,height});
  const d={...model.createDashboard(),widgets:[
    tile(0,1,6,5),tile(6,1,6,2),tile(6,3,6,3),tile(0,8,12,2),tile(0,14,3,4),
  ]};
  const id=d.widgets[2].id;
  assert.equal(canvas.moveCanvasRow(d,id,-1),d);
  const moved=canvas.moveCanvasRow(d,id,1);
  assert.deepEqual(moved.widgets.map(w=>w.position.y),[5,5,7,1,14]);
  assertLayout(moved);
  assert.equal(moved.widgets.at(-1),d.widgets.at(-1));
  assert.deepEqual(canvas.moveCanvasRow(moved,id,-1),d);
});

test('overview targets never overlap and a completely full grid offers no relocation',()=>{
  const d=model.layoutDashboard(fixture());
  const [a]=d.widgets;
  const slots=canvas.openCanvasSlots(d,a);
  assert(slots.some(w=>w.position.y===9));
  assertLayout({...d, widgets:[...d.widgets,...slots]});
  for(const slot of slots)assertLayout(canvas.replaceCanvasWidget(d,slot));
  const full=model.layoutDashboard({...d,widgets:Array.from({length:model.MAX_WIDGETS},
    ()=>({...model.makeWidget('bar'),width:12,height:12}))});
  assert.equal(canvas.openCanvasSlots(full,full.widgets[0]).length,0);
  assert.equal(canvas.nearestCanvasSlot(full,{...full.widgets[0],id:'extra'}),undefined);
});

test('grid moves and resizes never displace unrelated cards across dense mixed layouts',()=>{
  const kinds=['line','kpi','bar','text','donut','analysis','links'];
  const d=model.layoutDashboard({...model.createDashboard(),widgets:Array.from({length:36},
    (_,i)=>model.makeWidget(kinds[i%kinds.length]))});
  for(const widget of d.widgets)for(const mode of ['move','resize'])for(const x of [-1,0,3,6,9,13]){
    for(const y of [0,widget.position.y,widget.position.y+2,431]){
      const plan=canvas.proposeCanvasCell(d,widget.id,mode,x,y);
      if(!plan)continue;
      assertLayout(plan.layout);
      if(plan.blockedBy)assert.equal(plan.layout,d);
      d.widgets.forEach((other,i)=>{
        if(other===widget||other===plan.swapWith||other===plan.layout.widgets[i])return;
        assert.equal(mode,'resize');
        assert.equal(plan.box.width,widget.width);
        assert(other.position.y>=widget.position.y+widget.height);
        const delta=plan.layout.widgets[i].position.y-other.position.y;
        assert.equal(Math.sign(delta),Math.sign(plan.box.height-widget.height));
        assert(Math.abs(delta)<=Math.abs(plan.box.height-widget.height));
        assert.deepEqual(plan.layout.widgets[i],{...other,position:{...other.position,y:other.position.y+delta}});
      });
    }
  }
});

test('height changes push only the stack below and pull touching tiles back as one edit', () => {
  const tile=(x,y,width,height)=>({...model.makeWidget('line'),position:{x,y},width,height});
  const d={...model.createDashboard(),widgets:[
    tile(0,0,6,3),tile(6,0,6,3),tile(0,3,6,4),tile(6,3,6,4),tile(0,7,12,3),tile(0,15,12,3),
  ]};
  const [a]=d.widgets;
  const plan=canvas.proposeCanvasDrag(d,a.id,'resize',0,144,1188);
  assert.equal(plan.blockedBy,undefined);
  assert.deepEqual(plan.layout.widgets.map(w=>w.position.y),[0,0,5,3,9,15]);
  assert.deepEqual(plan.layout,canvas.resizeCanvasWidget(d,a.id,6,5));
  assert.deepEqual(plan.layout,canvas.replaceCanvasWidget(d,{...a,height:5}));
  assert.deepEqual(canvas.resizeCanvasWidget(plan.layout,a.id,6,3),d);
  assert.deepEqual(importDashboard(exportDashboard(plan.layout)).widgets,plan.layout.widgets);
  assertLayout(plan.layout);
  const history=model.applyDraftChange(model.createDraftHistory(d),()=>plan.layout);
  assert.deepEqual(model.undoDraft(history).present,d);
  assert.deepEqual(model.redoDraft(model.undoDraft(history)).present,plan.layout);
  const end={...d,widgets:[tile(0,425,6,3),tile(0,428,6,4)]};
  assert.equal(canvas.resizeCanvasWidget(end,end.widgets[0].id,6,4),end);
});

test('direct drops use the pointed slot even for different sizes, leaving all other cards in place',()=>{
  const d=model.layoutDashboard(fixture());
  const [a,b,c]=d.widgets;
  const plan=canvas.proposeCanvasSwap(d,a.id,b.id);
  assert.equal(plan.swapWith,b);
  assert.deepEqual(rect(plan.box),rect(b));
  assert.deepEqual(rect(plan.layout.widgets[1]),rect(a));
  assert.equal(plan.layout.widgets[2],c);
  assert.equal(canvas.proposeCanvasSwap(d,a.id,a.id),undefined);
  assertLayout(plan.layout);
});

test('inserting by reading position keeps the other cards in order and the grid intact',()=>{
  const d=model.layoutDashboard(fixture());
  const [a,b,c]=d.widgets;
  const inserted=canvas.insertCanvasWidget(d,a.id,2);
  assert.deepEqual(canvas.canvasOrder(inserted.widgets).map(w=>w.id),[b.id,c.id,a.id]);
  assert.deepEqual(canvas.canvasOrder(inserted.widgets).map(rect),d.widgets.map(rect));
  assert.deepEqual(inserted,canvas.stepCanvasWidget(canvas.stepCanvasWidget(d,a.id,1),a.id,1));
  assert.deepEqual(canvas.insertCanvasWidget(inserted,a.id,0),d);
  for (const index of [-1,0,1.5,3])assert.equal(canvas.insertCanvasWidget(d,a.id,index),d);
  assert.equal(canvas.insertCanvasWidget(d,'missing',0),d);
});

test('edge scrolling follows the visible panel, speeds up at the edge and stops in the middle',async()=>{
  const {canvasEdgeSpeed}=await import('../src/ui/dashboard-drag-scroll.ts');
  const speed=y=>canvasEdgeSpeed(y,150,650);
  assert(speed(165)<0);
  assert(speed(635)>speed(600));
  assert(speed(600)>0);
  assert.equal(speed(400),0);
  assert.equal(speed(165),-speed(635));
  assert.equal(speed(660),speed(650));
  assert.equal(canvasEdgeSpeed(0,0,0),0);
});

test('desktop hit testing follows the pointer, while empty rows retain the grab offset and stop at the tail',()=>{
  const d=model.layoutDashboard(fixture());
  const [a,b,c]=d.widgets;
  const drag=(x,y)=>canvas.proposeCanvasDrag(d,a.id,'move',x-300,y-25,1188,{x,y,bottom:9});
  assert.equal(drag(610,60).swapWith,b);
  assert.equal(drag(300,375).swapWith,c);
  assert.equal(drag(-20,60),undefined);
  assert.equal(drag(1300,60),undefined);
  assert.deepEqual(drag(900,2000).box.position,{x:6,y:9});
  assert.deepEqual(drag(750,500).box.position,{x:5,y:7});
});
