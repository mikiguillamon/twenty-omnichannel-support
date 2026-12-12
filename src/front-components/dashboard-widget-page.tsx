import { useEffect, useState } from 'react';
import { t, useLocale } from 'twenty-sdk/front-component';
import type { WidgetPagination } from '../lib/dashboard-advanced-config.ts';

export function useWidgetPage<T>(rows: T[], fallbackSize: number | null, pagination?: WidgetPagination | null) {
  const size = pagination === undefined ? fallbackSize : (pagination?.enabled ? pagination.size : null);
  const pageCount = size === null ? 1 : Math.max(1, Math.ceil(rows.length / size));
  const [selection, setSelection] = useState({ size, page: 0 });
  const page = selection.size === size ? Math.min(selection.page, pageCount - 1) : 0;
  const first = size === null ? 0 : page * size;

  useEffect(() => {
    setSelection(previous => previous.size === size && previous.page === page ? previous : { size, page });
  }, [size, page]);

  return {
    page, pageCount, first,
    visibleRows: size === null ? rows : rows.slice(first, first + size),
    setPage: (index: number) => setSelection({ size, page: Math.max(0, Math.min(index, pageCount - 1)) }),
  };
}

export function WidgetPager({ page, pageCount, first, shown, total, setPage, dark, showRange = true }: {
  page: number;
  pageCount: number;
  first: number;
  shown: number;
  total: number;
  setPage: (page: number) => void;
  dark: boolean;
  showRange?: boolean;
}) {
  const locale = useLocale();
  if (pageCount <= 1) return null;
  const number = new Intl.NumberFormat(locale);
  const button = {
    font: 'inherit', color: 'inherit', background: 'transparent', border: '1px solid var(--omni-rule)',
    borderRadius: 8, cursor: 'pointer',
  };

  return <div className="omni-widget-pager" style={{
    display: 'flex', alignItems: 'center', justifyContent: showRange ? 'space-between' : 'flex-end',
    flexWrap: 'wrap', gap: 8, fontSize: 12, color: dark ? '#AEBAD1' : '#59687D',
  }}>
    <span aria-live="polite" className={showRange ? undefined : 'omni-chart-sr'}>{showRange
      ? t('{start}–{end} of {total}', { start: number.format(first + 1), end: number.format(first + shown), total: number.format(total) })
      : t('Page {number}', { number: number.format(page + 1) })}</span>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {([-1,1] as const).map(step=>{
        const label=step===-1?t('Previous'):t('Next');
        return <button key={step} type="button" style={button} aria-label={label} disabled={page+step<0||page+step>=pageCount} onClick={()=>setPage(page+step)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d={step===-1?'M10 3 5 8l5 5':'M6 3l5 5-5 5'}/>
          </svg>
          <span>{label}</span>
        </button>;
      })}
    </div>
  </div>;
}
