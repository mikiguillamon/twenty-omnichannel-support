import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { WORKSPACE_APPEARANCE_VARIABLE } from '../src/lib/workspace-appearance.ts';
import { chartColor } from '../src/lib/dashboard-theme.ts';

const loader = registerHooks({ load(url, context, next) {
  if (!url.endsWith('.tsx')) return next(url, context);
  const source = ts.transpileModule(readFileSync(new URL(url), 'utf8'), { compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  return { format: 'module', source, shortCircuit: true };
} });
const { WorkspaceAppearanceBoundary, useWorkspaceAppearance } = await import('../src/ui/workspace-appearance-context.tsx');
const { AdminWorkspace } = await import('../src/front-components/admin-center.tsx');
loader.deregister();

function Page() {
  const { theme } = useWorkspaceAppearance();
  return h('button', { style: { background: theme?.accent ?? '#2E559C' } },
    chartColor(0, false, theme?.palette, theme?.customColors));
}

// Twenty seeds the worker's application variables and user context before it renders.
// Server rendering captures that first frame, before any effects or network replies.
function firstFrame(value, userId = 'user', Component = Page) {
  const previous = process.env.applicationVariables;
  const context = globalThis.__twentySdkExecutionContext__;
  try {
    process.env.applicationVariables = JSON.stringify({ [WORKSPACE_APPEARANCE_VARIABLE]: value });
    globalThis.__twentySdkExecutionContext__ = { userId, locale: 'en' };
    return renderToStaticMarkup(h(WorkspaceAppearanceBoundary, null,
      h(WorkspaceAppearanceBoundary, null, h(Component))));
  } finally {
    if (previous === undefined) delete process.env.applicationVariables;
    else process.env.applicationVariables = previous;
    globalThis.__twentySdkExecutionContext__ = context;
  }
}

test('the first paint uses this workspace’s accent and palette before the REST request starts', () => {
  const markup = firstFrame('{"accent":"#834D9A","palette":"custom","customColors":["#9e0018","#032c95"]}');
  assert.match(markup, /background:#834D9A/);
  assert.match(markup, />#9e0018</);
  assert.doesNotMatch(markup, /hidden|display:none|role="status"/);
  const other = firstFrame('{"accent":"#007B72"}');
  assert.match(other, /background:#007B72/);
  assert.doesNotMatch(other, /#834D9A|#9e0018/);
});

test('signed-in pages render immediately even without startup colors', () => {
  for (const markup of [firstFrame(undefined), firstFrame(''), firstFrame('{"accent":"bogus"}')]) {
    assert.doesNotMatch(markup, /hidden|display:none|role="status"/);
    assert.match(markup, /background:#2E559C/);
  }
});

test('missing host identity retains a single neutral loading state', () => {
  const markup = firstFrame('{"accent":"#834D9A"}', null);
  assert.equal(markup.match(/role="status"/g)?.length, 1);
  assert.match(markup, /<div[^>]*display:none[^>]*><button/);
  assert.doesNotMatch(markup, /#834D9A/);
});

test('compact and wide administration navigation expose the same grouped sections and current page', () => {
  const markup = firstFrame('{"accent":"#834D9A"}', 'user', AdminWorkspace);
  const navigation = markup.match(/<nav[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(navigation);
  const labels = pattern => Array.from(navigation.matchAll(pattern), match => match[1]);
  const options = labels(/<option[^>]*>([^<]+)<\/option>/g);
  assert.equal(options.length, 8);
  assert.deepEqual(options, labels(/<button[^>]*>([^<]+)<\/button>/g));
  assert.deepEqual(labels(/<optgroup label="([^"]+)"/g), labels(/role="group" aria-label="([^"]+)"/g));
  assert.deepEqual(labels(/<option[^>]* selected="[^"]*">([^<]+)</g), ['Dashboards']);
  assert.deepEqual(labels(/<button[^>]* aria-current="true">([^<]+)</g), ['Dashboards']);
});
