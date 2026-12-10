import test from 'node:test';
import assert from 'node:assert/strict';
import { createDashboard, layoutDashboard, makeWidget, normalizeDashboard } from '../src/lib/dashboard-model.ts';
import { exportDashboard, importDashboard, persistDashboard } from '../src/lib/dashboard-store.ts';
import { exportDashboardTemplate } from '../src/lib/dashboard-template.ts';

function dashboardOfSize(length, schemaVersion) {
  const original = createDashboard('Informe mensual');
  original.id = 'dashboard-origen';
  original.widgets = Array.from({ length: 12 }, (_, index) => ({
    ...makeWidget('text'), id: 'widget-' + index, text: 'á 📊 "métrica"',
  }));
  const dashboard = normalizeDashboard(schemaVersion === 3 ? layoutDashboard(original) : original);
  let remaining = length - JSON.stringify(dashboard).length;
  for (const widget of dashboard.widgets) {
    const fill = Math.min(remaining, 4000 - widget.text.length);
    widget.text += 'x'.repeat(fill);
    remaining -= fill;
  }
  assert.equal(JSON.stringify(dashboard).length, length);
  return dashboard;
}

for (const schemaVersion of [2, 3]) {
  test('restores a historical indented schema ' + schemaVersion + ' backup larger than the storage limit', async () => {
    const original = dashboardOfSize(44000, schemaVersion);
    const historical = JSON.stringify({ schemaVersion, dashboard: original }, null, 2);
    assert(historical.length > 45000);
    const copy = importDashboard(historical);
    assert.notEqual(copy.id, original.id);
    assert.notEqual(importDashboard(historical).id, copy.id);
    assert.equal(copy.isDefault, false);
    assert.deepEqual(copy.widgets, original.widgets);
    let saved;
    await persistDashboard({ patch: async (_, row) => { saved = JSON.parse(row.configJson); } }, layoutDashboard(copy), 'record');
    assert.deepEqual(saved.widgets, layoutDashboard(original).widgets);
    assert.equal(JSON.parse(exportDashboard(copy)).schemaVersion, schemaVersion);
  });
}

test('handles full and portable backup envelopes at the exact persisted size limit', async () => {
  const original = dashboardOfSize(45000, 3);
  let stored;
  await persistDashboard({ patch: async (_, row) => { stored = row.configJson; } }, original, 'record');
  assert.equal(stored.length, 45000);
  for (const exportCopy of [exportDashboard, exportDashboardTemplate]) {
    const copy = importDashboard(exportCopy(original));
    assert.deepEqual(copy.widgets, original.widgets);
    assert.notEqual(copy.id, original.id);
  }
});

test('rejects oversized definitions consistently on import, export and save', async () => {
  const original = dashboardOfSize(45001, 3);
  assert.throws(() => importDashboard(JSON.stringify({ schemaVersion: 3, dashboard: original })), /CONFIG_TOO_LARGE/);
  assert.throws(() => exportDashboard(original), /CONFIG_TOO_LARGE/);
  assert.throws(() => exportDashboardTemplate(original), /CONFIG_TOO_LARGE/);
  await assert.rejects(persistDashboard({}, original, 'record'), /CONFIG_TOO_LARGE/);
});

test('checks clipboard size before parsing, separately from the normalized definition size', () => {
  const json = JSON.stringify({ schemaVersion: 2, dashboard: createDashboard('Pequeño') });
  assert.equal(importDashboard(json.padEnd(256 * 1024)).widgets.length, 0);
  assert.throws(() => importDashboard(json.padEnd(256 * 1024 + 1)), /IMPORT_TOO_LARGE/);
});

test('link list backups retain their order and appearance, and portable templates omit destinations', () => {
  const links = [
    {id:'link-help',title:'Ayuda',url:'https://example.com/help',icon:'IconHelp',color:'#113377',showIcon:true},
    {id:'link-cases',title:'Casos',url:'/objects/supportCases',icon:'IconInbox',color:'#336644',showIcon:false},
  ];
  const original = {...createDashboard('Recursos'),widgets:[{...makeWidget('links'),links}]};
  const copy = importDashboard(exportDashboard(original));
  assert.equal(copy.widgets[0].kind,'links');
  assert.deepEqual(copy.widgets[0].links,links);

  const portable = importDashboard(exportDashboardTemplate(original));
  assert.deepEqual(portable.widgets[0].links,[
    {...links[0],url:''},
    {...links[1],url:''},
  ]);
});
