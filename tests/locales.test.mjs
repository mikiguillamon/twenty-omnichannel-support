import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { t } from 'twenty-sdk/front-component';
import ts from 'typescript';
import { withFrontComponentLocale } from './fixtures/front-component-locale.mjs';

const locales = ['en', 'ca-ES', 'es-ES'];
const catalogs = Object.fromEntries(locales.map(locale => [
  locale,
  JSON.parse(readFileSync(new URL('../locales/' + locale + '.json', import.meta.url), 'utf8')),
]));
const placeholders = message => [...new Set(message.match(/\{\w+\}/g) ?? [])].sort();

test('front component messages are present in all three catalogs with the same placeholders', () => {
  const sources = new URL('../src/', import.meta.url);
  for (const path of readdirSync(sources, { recursive: true }).filter(path => /\.tsx?$/.test(path))) {
    const source = ts.createSourceFile(path, readFileSync(new URL(path, sources), 'utf8'), ts.ScriptTarget.Latest, true);

    function visit(node) {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 't') {
        const [message] = node.arguments;
        if (message && ts.isStringLiteral(message)) {
          for (const locale of locales) {
            const translation = catalogs[locale][message.text];
            assert(typeof translation === 'string' && translation.trim(), locale + ' is missing "' + message.text + '" in ' + path);
            assert.deepEqual(placeholders(translation), placeholders(message.text), locale + ' placeholders in ' + message.text);
          }
        }
      }
      ts.forEachChild(node, visit);
    }

    visit(source);
  }
});

test('Twenty renders the unanswered FAQ tab in the current locale', () => {
  for (const [locale, label] of [
    ['en', 'Unanswered questions'],
    ['ca-ES', 'Preguntes sense resposta'],
    ['es-ES', 'Preguntas sin respuesta'],
  ]) {
    assert.equal(withFrontComponentLocale(locale, () => t('Unanswered questions')), label);
  }
});
