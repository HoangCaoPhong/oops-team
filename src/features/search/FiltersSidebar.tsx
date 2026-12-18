import { ChevronDown } from 'lucide-react';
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
  const [open, setOpen] = useState(field !== 'categories');
  const available = applyFilters(list, f, field);
  return (
    <div className="border-t border-white/15 py-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-6 w-full items-center justify-between px-2 text-xs font-semibold tracking-wide text-white/60 uppercase"
      >
        {t(field)}
        {f[field].length > 0 && ' (' + f[field].length + ')'}
        <ChevronDown size={16} className={open ? '' : '-rotate-90'} />
      </button>
      {open && (
        <div className="pt-0.5 pb-0.5">
          {filterOptions[field].map((o) => {
            const n = available.filter((c) => hasOption(c, field, o)).length;
            const checked = f[field].includes(o);
            return (
              <label
                key={o}
                className={`flex min-h-[35px] items-center gap-2 rounded-lg px-2 py-1 text-xs ${n || checked ? 'cursor-pointer text-white/85 hover:bg-white/5' : 'text-white/50'}`}
              >
                <input
                  type="checkbox"
                  className="size-4 shrink-0 rounded-sm accent-blue-500"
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
                <span
                  title={filterLabel(field, o, lang)}
                  className="min-w-0 flex-1 truncate"
                >
                  {filterLabel(field, o, lang)}
                </span>
                <span
                  aria-hidden="true"
                  className="min-w-[18px] rounded-full bg-[#2e323a] px-1.5 py-0.5 text-center text-[10px] font-medium text-white/70 tabular-nums"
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
    <aside
      className="h-fit rounded-2xl border border-line bg-[#191a1d]/60 px-4 pb-4"
      aria-label={t('filters')}
    >
      <div className="flex min-h-[52px] items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-white/70">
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
