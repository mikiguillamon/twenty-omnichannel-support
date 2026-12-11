import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultAnalysisQuery, defaultWidgetPageSize, normalizeAppearance, normalizeWidgetVisibility,
} from '../src/lib/dashboard-advanced-config.ts';
import { createDashboard, makeWidget } from '../src/lib/dashboard-model.ts';
import { exportDashboard, importDashboard } from '../src/lib/dashboard-store.ts';
import { exportDashboardTemplate } from '../src/lib/dashboard-template.ts';

test('legacy widgets keep their original pagination and visibility defaults', () => {
  const appearance = normalizeAppearance({ showTitle: false, showLegend: false, chart: { values: false, grid: false } });
  assert.equal(appearance.pagination, undefined);
  assert.equal(appearance.visibility, undefined);
  assert.equal(appearance.showTitle, false);
  assert.equal(appearance.showLegend, false);
  assert.equal(appearance.chart.values, false);
  assert.equal(appearance.chart.grid, false);
  assert(Object.values(normalizeWidgetVisibility(appearance.visibility)).every(Boolean));
  assert.equal(defaultWidgetPageSize('bar'), 5);
  assert.equal(defaultWidgetPageSize('answers'), 5);
  assert.equal(defaultWidgetPageSize('hour'), 24);
  assert.equal(defaultWidgetPageSize('line'), null);
  assert.equal(defaultWidgetPageSize('links'), null);
  assert.equal(defaultWidgetPageSize('analysis', { ...defaultAnalysisQuery(), mode: 'distribution', visual: 'vertical' }), 6);
});

test('pagination limits are normalized and visibility overrides are bounded to supported keys', () => {
  assert.deepEqual(normalizeAppearance({
    pagination: { enabled: false, size: 2.8 },
    visibility: { recordCount: false, overlapNote: false, tooltips: true, unexpected: false },
  }).pagination, { enabled: false, size: 3 });
  assert.deepEqual(normalizeAppearance({
    visibility: { recordCount: false, overlapNote: false, tooltips: true, unexpected: false },
  }).visibility, { recordCount: false, overlapNote: false });
  assert.deepEqual(normalizeAppearance({ pagination: { enabled: true, size: 10000 } }).pagination, { enabled: true, size: 100 });
  assert.deepEqual(normalizeAppearance({ pagination: { enabled: true, size: -4 } }).pagination, { enabled: true, size: 1 });
  assert.equal(normalizeAppearance({ pagination: { enabled: 'false' } }).pagination, undefined);
});

test('dashboard backups and templates preserve paging, visibility, and hidden metrics', () => {
  const widget = makeWidget('analysis');
  widget.appearance = {
    ...normalizeAppearance(undefined),
    pagination: { enabled: false, size: 7 },
    visibility: { recordCount: false, overlapNote: false, percentages: false },
  };
  widget.query = {
    ...defaultAnalysisQuery(),
    metrics: [{ aggregation: 'count', field: '', label: 'Count', visible: false }],
  };
  const dashboard = { ...createDashboard(), widgets: [widget] };
  for (const json of [exportDashboard(dashboard), exportDashboardTemplate(dashboard)]) {
    const restored = importDashboard(json).widgets[0];
    assert.deepEqual(restored.appearance.pagination, widget.appearance.pagination);
    assert.deepEqual(restored.appearance.visibility, widget.appearance.visibility);
    assert.equal(restored.query.metrics[0].visible, false);
  }
});

test('dashboard colors survive backup and template import, with safe colors and bounded palettes', () => {
  const dashboard = {
    ...createDashboard(),
    theme: { accent: '#A92C72', palette: 'custom', customColors: ['#9E0018', 'red', '#032C95'] },
    widgets: [{ ...makeWidget('donut'), appearance: normalizeAppearance({
      chart: { palette: 'custom', customColors: ['#3E226C', '#708519'] },
    }) }],
  };
  for (const json of [exportDashboard(dashboard), exportDashboardTemplate(dashboard)]) {
    const restored = importDashboard(json);
    assert.deepEqual(restored.theme, { accent: '#A92C72', palette: 'custom', customColors: ['#9E0018', '#032C95'] });
    assert.deepEqual(restored.widgets[0].appearance.chart.customColors, ['#3E226C', '#708519']);
  }
  assert.equal(normalizeAppearance({ chart: { palette: 'custom', customColors: ['#5C215B'] } }).chart.palette, 'auto');
  assert.equal(normalizeAppearance({ chart: { palette: 'custom', customColors: Array(50).fill('#5C215B') } }).chart.customColors.length, 12);
});
