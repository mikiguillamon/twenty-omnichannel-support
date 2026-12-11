import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const translations = Object.fromEntries(['ca-ES', 'es-ES'].map(locale => {
  const source = JSON.parse(readFileSync(new URL('../../locales/' + locale + '.json', import.meta.url), 'utf8'));
  return [locale, Object.fromEntries(
    Object.entries(source)
      .filter(([, translation]) => typeof translation === 'string')
      .map(([message, translation]) => [
        createHash('sha256').update(message + '\u001f').digest('base64').slice(0, 6),
        translation,
      ]),
  )];
}));

export function withFrontComponentLocale(locale, render) {
  const context = globalThis.__twentySdkExecutionContext__;
  const previousTranslations = globalThis.__twentySdkFrontComponentTranslations__;
  globalThis.__twentySdkExecutionContext__ = { ...context, locale };
  globalThis.__twentySdkFrontComponentTranslations__ = translations;
  try {
    return render();
  } finally {
    globalThis.__twentySdkExecutionContext__ = context;
    globalThis.__twentySdkFrontComponentTranslations__ = previousTranslations;
  }
}
