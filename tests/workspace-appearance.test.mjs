import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseWorkspaceAppearance, serializeWorkspaceAppearance, workspaceAccentStyles,
} from '../src/lib/workspace-appearance.ts';
import { appearanceWithDashboardTheme } from '../src/lib/dashboard-theme.ts';
import { makeWidget } from '../src/lib/dashboard-model.ts';

test('workspace colors round-trip with only bounded palette and accent data', () => {
  const appearance = parseWorkspaceAppearance(JSON.stringify({
    accent: '#a14267', palette: 'custom', customColors: ['#323488', 'red', '#7a4900'], ignored: true,
  }));
  assert.deepEqual(appearance, { accent: '#a14267', palette: 'custom', customColors: ['#323488', '#7a4900'] });
  assert.deepEqual(parseWorkspaceAppearance(serializeWorkspaceAppearance(appearance)), appearance);
  assert.equal(serializeWorkspaceAppearance(undefined), '');
  for (const invalid of ['{"accent":"url(//elsewhere)"}', '<invalid>', '[]', 'x'.repeat(513)]) {
    assert.equal(parseWorkspaceAppearance(invalid), undefined);
  }
});

test('workspace defaults apply to charts while explicit widget formatting keeps precedence', () => {
  const appearance = { accent: '#a14267', palette: 'custom', customColors: ['#323488', '#7a4900'] };
  for (const widget of [makeWidget('bar'), makeWidget('line'), makeWidget('links')]) {
    assert.equal(appearanceWithDashboardTheme(widget, appearance).accent, '#a14267');
  }
  const donut = makeWidget('donut');
  const theme = appearanceWithDashboardTheme(donut, appearance);
  assert.equal(theme.accent, '');
  assert.deepEqual(theme.chart.customColors, appearance.customColors);
  const local = appearanceWithDashboardTheme({ ...donut, appearance: { ...theme, accent: '#122661' } }, appearance);
  assert.equal(local.accent, '#122661');
});

test('workspace controls choose readable foregrounds for black and white accents', () => {
  const light = workspaceAccentStyles('#ffffff', '#ffffff');
  assert.equal(light.onAccent, '#000000');
  assert.notEqual(light.ink.toLowerCase(), '#ffffff');
  const dark = workspaceAccentStyles('#000000', '#252d38');
  assert.equal(dark.onAccent, '#FFFFFF');
  assert.notEqual(dark.ink, '#000000');
});

test('the appearance route returns only sanitized theme data and requires Twenty authentication', async () => {
  const { default: appearanceFunction } = await import('../src/logic-functions/omnichannel-workspace-appearance.logic-function.ts');
  const { WORKSPACE_APPEARANCE_VARIABLE } = await import('../src/lib/workspace-appearance.ts');
  const previous = process.env[WORKSPACE_APPEARANCE_VARIABLE];
  try {
    process.env[WORKSPACE_APPEARANCE_VARIABLE] = JSON.stringify({ accent: '#a14267', secret: 'private' });
    assert.equal(appearanceFunction.config.httpRouteTriggerSettings.isAuthRequired, true);
    assert.equal(appearanceFunction.config.httpRouteTriggerSettings.httpMethod, 'GET');
    const result = await appearanceFunction.config.handler();
    assert.deepEqual(result.body, { theme: { accent: '#a14267' } });
    assert.equal(result.headers['cache-control'], 'no-store');
    delete process.env[WORKSPACE_APPEARANCE_VARIABLE];
    assert.deepEqual((await appearanceFunction.config.handler()).body, { theme: null });
  } finally {
    if (previous === undefined) delete process.env[WORKSPACE_APPEARANCE_VARIABLE];
    else process.env[WORKSPACE_APPEARANCE_VARIABLE] = previous;
  }
});
