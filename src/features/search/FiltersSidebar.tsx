import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import type { Competition } from '../../types';
import { useT } from '../../lib/i18n';
import {
  applyFilters,
  emptyFilters,
  fields,
  filterLabel,
  filterOptions,
  hasOption,
  type Field,
  type Filters,
} from '../../lib/filters';

interface Props {
  list: Competition[];
  f: Filters;
  onChange: (f: Filters) => void;
}

function Group({ field, list, f, onChange }: Props & { field: Field }) {
  const { t, lang } = useT();
  const [open, setOpen] = useState(
    field !== 'categories' && field !== 'hostType',
  );
  const available = applyFilters(list, f, field);
  return (
    <div className="border-t border-white/10 py-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-10 w-full items-center justify-between px-1 text-sm font-semibold text-white/85"
      >
        {t(field)}
        {f[field].length > 0 && ' (' + f[field].length + ')'}
        <ChevronDown size={16} className={open ? '' : '-rotate-90'} />
      </button>
      {open && (
        <div className="pb-1">
          {filterOptions[field].map((o) => {
            const n = available.filter((c) => hasOption(c, field, o)).length;
            const checked = f[field].includes(o);
            return (
              <label
                key={o}
                className={`flex min-h-10 items-center gap-3 rounded-lg px-1 py-1.5 text-sm ${n || checked ? 'cursor-pointer text-white/85 hover:bg-white/5' : 'text-white/50'}`}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 shrink-0 accent-blue-500"
                  checked={checked}
                  disabled={!n && !checked}
                  onChange={() =>
                    onChange({
                      ...f,
                      [field]: checked
                        ? f[field].filter((x) => x !== o)
                        : [...f[field], o],
                    })
                  }
                />
                <span className="flex-1">{filterLabel(field, o, lang)}</span>
                <span
                  aria-hidden="true"
                  className="text-xs text-white/60 tabular-nums"
                >
                  {n}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function FiltersSidebar(props: Props) {
  const { t } = useT();
  const active = fields.some((k) => props.f[k].length);
  return (
    <aside className="card h-fit px-4 pb-1" aria-label={t('filters')}>
      <div className="flex min-h-14 items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <SlidersHorizontal size={16} />
          {t('filters')}
        </h2>
        {active && (
          <button
            onClick={() => props.onChange(emptyFilters)}
            className="text-sm text-brand hover:underline"
          >
            {t('clear')}
          </button>
        )}
      </div>
      {fields.map((field) => (
        <Group key={field} field={field} {...props} />
      ))}
    </aside>
  );
}
