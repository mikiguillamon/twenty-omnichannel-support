import { useState, type Ref } from 'react';
import { t, useLocale } from 'twenty-sdk/front-component';
import { categoryKey, categoryLabel, CATEGORY_LIMIT, findCategory, type Category } from '../lib/categories.ts';
import { faqErrorMessage } from './faq-error-message.ts';

type Props = {
  catalog: Category[];
  values: string[];
  onChange: (values: string[]) => void;
  disabled?: boolean;
  inputRef?: Ref<HTMLInputElement>;
};

export function CategoryPicker({ catalog, values, onChange, disabled, inputRef }: Props) {
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const text = query.trim();
  const available = catalog
    .filter(
      (c) =>
        c.enabled !== false &&
        !values.includes(c.id) &&
        categoryKey(categoryLabel(c) + ' ' + (c.code ?? '')).includes(categoryKey(text)),
    )
    .sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b), locale));
  function add(value: string) {
    try {
      const match = findCategory(catalog, value);
      if (match?.enabled === false) throw Error('DISABLED_CATEGORY');
      const id = match?.id ?? value;
      if (!values.some((v) => categoryKey(v) === categoryKey(id))) onChange([...values, id]);
      setQuery('');
      setError('');
      setOpen(false);
    } catch (reason) {
      setError(faqErrorMessage(reason));
    }
  }
  return (
    <div className="omni-categories" role="group" aria-label={t('Categories')}>
      <style>{styles}</style>
      <strong>{t('Categories')}</strong>
      {values.length > 0 && (
        <div className="omni-categories__chips">
          {values.map((value, i) => {
            const item = catalog.find((c) => c.id === value);
            const label = item ? categoryLabel(item) : value;
            return (
              <span key={value}>
                {i === 0 ? (
                  <strong>
                    {label} · {t('Primary')}
                  </strong>
                ) : (
                  <button
                    type="button"
                    disabled={disabled}
                    title={t('Make primary')}
                    aria-label={t('Make primary') + ' · ' + label}
                    onClick={() => onChange([value, ...values.filter((v) => v !== value)])}
                  >
                    {label} ↑
                  </button>
                )}
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={t('Remove') + ' · ' + label}
                  onClick={() => onChange(values.filter((v) => v !== value))}
                >
                  ×
                </button>
              </span>
            );
          })}
        </div>
      )}
      {values.length < CATEGORY_LIMIT && (
        <>
          <div className="omni-categories__entry">
            <input
              ref={inputRef}
              aria-label={t('Category')}
              placeholder={t('Find or create a category')}
              maxLength={120}
              disabled={disabled}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
                setError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (text) add(text);
                }
                if (e.key === 'Escape' && open) {
                  e.preventDefault();
                  e.stopPropagation();
                  setOpen(false);
                }
              }}
            />
            <button
              type="button"
              disabled={disabled}
              aria-expanded={open}
              onClick={() => (text ? add(text) : setOpen(!open))}
            >
              {text ? t('Add') : open ? t('Close') : t('All categories')}
            </button>
          </div>
          {open && available.length > 0 && (
            <div className="omni-categories__choices">
              {available.map((c) => (
                <button key={c.id} type="button" disabled={disabled} onClick={() => add(c.id)}>
                  {categoryLabel(c)}
                  {c.code && c.code !== c.name ? ' · ' + c.code : ''}
                </button>
              ))}
            </div>
          )}
          {text && <small>{t('Press Enter or Add to include this category.')}</small>}
          {error && <span role="alert">{error}</span>}
        </>
      )}
    </div>
  );
}

const styles = `
.omni-categories { display:grid; gap:6px; min-width:0; font-size:13px; }
.omni-categories__chips,.omni-categories__entry { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
.omni-categories__entry input { flex:1 1 144px; min-width:0; }
.omni-categories__chips > span { display:inline-flex; align-items:center; gap:4px; max-width:100%;
  border-radius:8px; background:var(--faq-selected,var(--inbox-accent-bg)); color:var(--faq-accent,var(--inbox-accent)); }
.omni-categories__chips strong { padding-inline-start:8px; overflow-wrap:anywhere; }
.omni-categories__chips span button,.omni-categories__choices button { font:inherit; border:0; color:inherit; padding:4px 8px; min-height:30px; background:transparent; cursor:pointer; }
.omni-categories__choices { max-height:155px; overflow:auto; display:grid; gap:2px; }
.omni-categories__choices button { text-align:start; overflow-wrap:anywhere; }
.omni-inbox .omni-categories__entry > * { font:inherit; padding:6px 8px; background:var(--inbox-bg); color:inherit; border:1px solid var(--inbox-line); border-radius:6px; }
.omni-inbox .omni-categories button { cursor:pointer; }
.omni-inbox .omni-categories button:hover { background:var(--inbox-accent-bg); }
`;
