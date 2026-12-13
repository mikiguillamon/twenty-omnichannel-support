import test from 'node:test';
import assert from 'node:assert/strict';
import * as canvas from '../src/lib/dashboard-canvas.ts';
import {
  applyDraftChange, createDashboard, createDraftHistory, layoutDashboard, makeWidget,
  normalizeDashboard, resizePositionedWidget, sizeWidgetDraft, undoDraft, WIDGET_LABELS,
} from '../src/lib/dashboard-model.ts';

test('each gallery widget starts at one of four distinct sizes that survive save and reload', () => {
  for (const kind of Object.keys(WIDGET_LABELS)) {
    const widget = makeWidget(kind);
    const sizes = canvas.widgetSizePresets(kind);
    assert.equal(sizes.length, 4);
    assert.equal(new Set(sizes.map(({ width, height }) => width + ':' + height)).size, 4);
    assert(sizes.some(size => size.width === widget.width && size.height === widget.height), kind);
    for (const { width, height } of sizes) {
      const initial = createDraftHistory({ ...createDashboard(), widgets: [widget] });
      const next = applyDraftChange(initial, d => resizePositionedWidget(d, widget.id, width, height));
      const [saved] = normalizeDashboard(JSON.parse(JSON.stringify(next.present))).widgets;
      assert.deepEqual([saved.width, saved.height], [width, height]);
      assert.deepEqual(undoDraft(next).present, initial.present);
    }
  }
});

test('the compact chart still has room for axes and labels, while a compact KPI needs only two rows', () => {
  const compact = kind => canvas.widgetSizePresets(kind)[0];
  assert.deepEqual(compact('kpi'), { width: 3, height: 2 });
  for (const kind of ['line', 'area', 'hour', 'bar', 'donut', 'analysis']) {
    assert(compact(kind).width >= 4);
    assert(compact(kind).height >= 5);
  }
  assert.deepEqual(canvas.widgetSizePresets('table'), canvas.widgetSizePresets('bar'));
});

test('reflow pairs only compatible neighbours and never moves a chart up to fill a gap', () => {
  const tile = (kind, width, height) => ({ ...makeWidget(kind), width, height });
  const widgets = layoutDashboard({ ...createDashboard(), widgets: [
    tile('kpi', 3, 2), tile('kpi', 3, 2), tile('kpi', 6, 3),
    tile('line', 8, 6), tile('donut', 4, 6),
    tile('bar', 6, 5), tile('area', 6, 6),
    tile('kpi', 6, 2), tile('bar', 6, 5),
    tile('text', 6, 3), tile('links', 6, 10),
  ] }).widgets;
  const before = structuredClone(widgets);
  assert.deepEqual(canvas.responsivePairs(widgets), [
    'compact', 'compact', 'single', 'single', 'single', 'pair', 'pair', 'single', 'single', 'single', 'single',
  ]);
  assert.deepEqual(widgets, before);
});

test('resizing an inspector draft clamps both coordinates and preserves custom content', () => {
  const widget = { ...makeWidget('text'), text: 'Notas', width: 3, height: 2, position: { x: 9, y: 430 } };
  const resized = sizeWidgetDraft(widget, 8, 5);
  assert.deepEqual(resized, { ...widget, width: 8, height: 5, position: { x: 4, y: 427 } });
  assert.equal(sizeWidgetDraft(makeWidget('text'), 12, 4).position, undefined);
});

test('the size picker distinguishes a custom height from an exact preset in both editors', async () => {
  const { registerHooks } = await import('node:module');
  const { readFileSync } = await import('node:fs');
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { default: ts } = await import('typescript');
  const hook = registerHooks({ load(url, context, next) {
    if (!url.endsWith('.tsx')) return next(url, context);
    const source = ts.transpileModule(readFileSync(new URL(url), 'utf8'), { compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022,
    } }).outputText;
    return { format: 'module', source, shortCircuit: true };
  } });
  const { DashboardCanvasControls, WidgetSizePicker } = await import('../src/ui/dashboard-canvas-controls.tsx');
  hook.deregister();
  for (const component of [DashboardCanvasControls, WidgetSizePicker]) {
    const render = height => renderToStaticMarkup(createElement(component, {
      mode: 'resize', widget: { ...makeWidget('line'), width: 6, height },
    }));
    assert.doesNotMatch(render(9), /aria-pressed="true"/);
    assert.equal((render(5).match(/aria-pressed="true"/g) ?? []).length, 1);
    assert.equal((render(5).match(/aria-pressed=/g) ?? []).length, 4);
  }
});

test('a packed row only reflows after explicit arrangement and keeps reading order', () => {
  const tiles = ['kpi','kpi','kpi','kpi','line','donut','bar','area'].map(kind => makeWidget(kind));
  const initial = layoutDashboard({ ...createDashboard(), widgets: tiles });
  const blocked = canvas.resizeCanvasWidget(initial, tiles[0].id, 6, 3);
  assert.equal(blocked, initial);
  const larger = sizeWidgetDraft(initial.widgets[0], 6, 3);
  const proposed = canvas.nearestCanvasSlot(initial, larger);
  assert.deepEqual(proposed.position, { x: 0, y: 12 });
  const placed = canvas.replaceCanvasWidget(initial, proposed);
  assert.deepEqual(placed.widgets.slice(1), initial.widgets.slice(1));
  // Leave the first metric in place and explicitly arrange a sparse variant.
  const sparse = {...initial, widgets: initial.widgets.map((w, index) => index === 0 ? larger
    : {...w, position: {...w.position, y: w.position.y + 3}})};
  const result = canvas.arrangeCanvasRows(sparse);
  assert.deepEqual(canvas.canvasOrder(result.widgets).map(w => w.id), tiles.map(w => w.id));
  assert.deepEqual(result.widgets.slice(0, 5).map(w => w.position), [
    {x:0,y:0},{x:6,y:0},{x:9,y:0},{x:0,y:3},{x:0,y:5},
  ]);
  assert.equal(canvas.arrangeCanvasRows(result), result);
  const reduced = canvas.resizeCanvasWidget(result, tiles[0].id, 3, 2);
  assert.deepEqual(reduced.widgets.slice(1), result.widgets.slice(1));
  assert.deepEqual(canvas.arrangeCanvasRows(reduced), initial);
});

test('a size preset leaves freeform offsets and unrelated tiles alone', () => {
  const dashboard = { ...createDashboard(), widgets: [
    { ...makeWidget('kpi'), position:{x:1,y:3} }, { ...makeWidget('area'), position:{x:5,y:9} },
  ] };
  const resized = canvas.resizeCanvasWidget(dashboard, dashboard.widgets[0].id, 4, 3);
  assert.deepEqual(resized.widgets[0].position, {x:1,y:3});
  assert.deepEqual(resized.widgets[1], dashboard.widgets[1]);
});

test('a long KPI heading gets a complete phone row without splitting its pair', () => {
  const tiles = layoutDashboard({ ...createDashboard(), widgets: [
    makeWidget('kpi', 'companies', 'Contactos pendientes de revisión por el equipo de guardia'),
    makeWidget('kpi', 'companies', 'Contactos'),
  ] }).widgets;
  assert.deepEqual(canvas.responsivePairs(tiles), ['pair', 'pair']);
});

test('tablet KPI groups keep four compact neighbours together only within a saved row', () => {
  const tiles = layoutDashboard({ ...createDashboard(), widgets: Array.from({ length: 6 },
    () => makeWidget('kpi', 'companies', 'Pendientes')) }).widgets;
  const before = structuredClone(tiles);
  assert.deepEqual(canvas.responsivePairs(tiles), ['quartet', 'quartet', 'quartet', 'quartet', 'compact', 'compact']);
  assert.deepEqual(tiles, before);
  assert.deepEqual(canvas.responsivePairs(tiles.slice(2)), ['compact', 'compact', 'compact', 'compact']);

  const long = { ...tiles[0], title: 'Conversaciones que todavía requieren respuesta del equipo' };
  assert.deepEqual(canvas.responsivePairs([long, ...tiles.slice(1, 4)]), ['pair', 'pair', 'compact', 'compact']);
  const tall = { ...tiles[0], height: 7 };
  assert.deepEqual(canvas.responsivePairs([tall, ...tiles.slice(1, 4)]), ['single', 'compact', 'compact', 'single']);
});
