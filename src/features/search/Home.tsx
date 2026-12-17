import { useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  Search,
  SearchX,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { competitions, SNAPSHOT_DATE } from '../../data';
import { searchCompetitions } from '../../lib/search';
import {
  applyFilters,
  emptyFilters,
  fields,
  filterLabel,
  readFilters,
  searchParams,
  type Filters,
} from '../../lib/filters';
import { fmtDate } from '../../lib/format';
import FiltersSidebar from './FiltersSidebar';
import CompetitionCard from './CompetitionCard';
import RightSidebar from './RightSidebar';
import AiOverviewPanel from './AiOverviewPanel';
import { useT } from '../../lib/i18n';

const PAGE = 10;

export default function Home() {
  const { t, lang } = useT();
  const vi = lang === 'vi';
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim().slice(0, 200);
  const filters = useMemo(() => readFilters(params), [params]);
  const dialog = useRef<HTMLDialogElement>(null);
  const searched = useMemo(() => searchCompetitions(competitions, q), [q]);
  const results = useMemo(
    () => applyFilters(searched, filters),
    [searched, filters],
  );
  // If a sentence has no literal matches, keep all filters and let the model judge topic relevance.
  const ideas = useMemo(() => {
    if (
      import.meta.env.VITE_ROUTER === 'memory' ||
      searched.length ||
      q.split(/\s+/).length < 4
    )
      return [];
    return applyFilters(
      searchCompetitions(competitions, q, 'related'),
      filters,
    );
  }, [searched, filters, q]);
  const pages = Math.max(1, Math.ceil(results.length / PAGE));
  const requested = Number(params.get('page'));
  const page =
    Number.isSafeInteger(requested) && requested >= 1
      ? Math.min(requested, pages)
      : 1;
  const start = (page - 1) * PAGE;
  const active = fields.flatMap((field) =>
    filters[field].map((value) => ({ field, value })),
  );
  const onFilter = (next: Filters) => setParams(searchParams(q, next));
  const controls = (
    <FiltersSidebar list={searched} f={filters} onChange={onFilter} />
  );
  const examples = vi
    ? [
        'Khởi nghiệp',
        'Thiết kế cho học sinh',
        'Hackathon lập trình',
        'Môi trường',
        'Đội 3 người',
      ]
    : [
        'Startup',
        'Design for high school',
        'Coding hackathon',
        'Climate',
        'Team of 3',
      ];

  function runSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = e.currentTarget.elements.namedItem('q') as HTMLInputElement;
    input.value = input.value.trim();
    setParams(searchParams(input.value, filters));
  }

  return (
    <div className="space-y-4 pt-3 sm:space-y-5">
      <h1 className="sr-only">{vi ? 'Tìm cuộc thi' : 'Find a competition'}</h1>
      <form role="search" onSubmit={runSearch} className="flex gap-2 sm:gap-3">
        <div className="relative min-w-0 flex-1">
          <Search
            size={18}
            className="pointer-events-none absolute top-1/2 left-4 hidden -translate-y-1/2 text-white/60 sm:block"
          />
          <input
            key={q}
            name="q"
            defaultValue={q}
            placeholder={vi ? 'Tìm cuộc thi…' : 'Find a contest…'}
            className="input w-full bg-black/20 py-3 pr-10 pl-3 placeholder:text-white/60 sm:pl-11"
            maxLength={200}
            aria-label={t('search')}
            enterKeyHint="search"
          />
          {q && (
            <button
              type="button"
              onClick={() => setParams(searchParams('', filters))}
              className="absolute top-1/2 right-0 grid h-11 w-11 -translate-y-1/2 place-items-center text-white/65 hover:text-white"
              aria-label={vi ? 'Xoá từ khoá' : 'Clear search'}
            >
              <X size={18} />
            </button>
          )}
        </div>
        <button
          aria-label={t('search')}
          className="btn-white grid min-w-12 place-items-center px-4 sm:px-6"
        >
          <span className="hidden sm:inline">{t('search')}</span>
          <Search size={20} className="sm:hidden" />
        </button>
        <button
          type="button"
          onClick={() => dialog.current?.showModal()}
          aria-label={t('filters')}
          aria-haspopup="dialog"
          className="btn-ghost flex min-w-12 items-center justify-center gap-1 px-3 lg:hidden"
        >
          <SlidersHorizontal size={18} />
          {active.length > 0 && active.length}
        </button>
      </form>

      {!q && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm text-white/65">
            {vi ? 'Thử tìm' : 'Try'}
          </span>
          {examples.map((ex) => (
            <button
              key={ex}
              className="chip min-h-9 hover:bg-white/10"
              onClick={() => setParams(searchParams(ex, filters))}
            >
              {ex}
            </button>
          ))}
        </div>
      )}
      {active.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {active.map(({ field, value }) => (
            <button
              key={field + value}
              className="flex min-h-9 items-center gap-2 rounded-full bg-blue-400/15 px-3 text-sm text-blue-200"
              aria-label={
                (vi ? 'Bỏ lọc ' : 'Remove filter ') +
                filterLabel(field, value, lang)
              }
              onClick={() =>
                onFilter({
                  ...filters,
                  [field]: filters[field].filter((v) => v !== value),
                })
              }
            >
              {filterLabel(field, value, lang)} <X size={14} />
            </button>
          ))}
          <button
            onClick={() => onFilter(emptyFilters)}
            className="px-2 text-sm text-brand lg:hidden"
          >
            {t('clear')}
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        aria-label={t('filters')}
        className="m-auto w-[min(94vw,420px)] rounded-2xl bg-panel text-white backdrop:bg-black/65"
      >
        <form
          method="dialog"
          className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-panel p-3"
        >
          <button
            aria-label={vi ? 'Đóng bộ lọc' : 'Close filters'}
            className="grid size-10 place-items-center"
          >
            <X size={20} />
          </button>
          <button className="btn-white min-h-10 px-4 text-sm">
            {vi
              ? 'Xem ' + results.length + ' kết quả'
              : 'Show results (' + results.length + ')'}
          </button>
        </form>
        {controls}
      </dialog>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[228px_minmax(0,1fr)] xl:grid-cols-[228px_minmax(0,1fr)_276px]">
        <div className="hidden lg:block">{controls}</div>
        <section
          aria-label={vi ? 'Kết quả tìm kiếm' : 'Search results'}
          className="min-w-0 space-y-4"
        >
          {q && !!results.length && (
            <AiOverviewPanel query={q} results={results} />
          )}
          {!!ideas.length && (
            <AiOverviewPanel query={q} results={ideas} related />
          )}
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p role="status" className="text-sm font-medium text-white/85">
              {results.length
                ? `${t('showing')} ${start + 1}–${Math.min(page * PAGE, results.length)} ${t('of')} ${results.length} ${t('competitions')}`
                : ideas.length
                  ? vi
                    ? 'Không có kết quả khớp đủ từ khoá.'
                    : 'No exact keyword matches.'
                  : t('noResults')}
            </p>
            <span className="text-xs text-white/60">
              {vi ? 'Dữ liệu mẫu' : 'Sample data'} · {fmtDate(SNAPSHOT_DATE)}
            </span>
          </div>
          {!!ideas.length && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-white/70">
                {vi ? 'Thử từ khoá ngắn hơn' : 'Try a shorter search'}
              </span>
              {examples.slice(0, 3).map((example) => (
                <button
                  key={example}
                  className="chip min-h-10 hover:bg-white/10"
                  onClick={() => setParams(searchParams(example, filters))}
                >
                  {example}
                </button>
              ))}
              <button
                className="min-h-10 px-2 text-sm text-blue-300 hover:underline"
                onClick={() => setParams({})}
              >
                {vi ? 'Xem tất cả cuộc thi' : 'Show all competitions'}
              </button>
            </div>
          )}
          {!ideas.length && !results.length && (
            <div className="card space-y-4 px-5 py-10 text-center">
              <SearchX className="mx-auto text-white/50" size={32} />
              <p className="text-white/75">
                {active.length && searched.length
                  ? vi
                    ? 'Có ' + searched.length + ' kết quả nếu bỏ bộ lọc.'
                    : 'Clear filters to see ' + searched.length + ' matches.'
                  : vi
                    ? 'Thử từ khoá ngắn hơn hoặc tìm theo lĩnh vực.'
                    : 'Try a shorter search or a subject.'}
              </p>
              <button
                className="btn-white min-h-11 px-5 text-sm"
                onClick={() =>
                  setParams(
                    searchParams(
                      active.length && searched.length ? q : '',
                      emptyFilters,
                    ),
                  )
                }
              >
                {active.length && searched.length
                  ? t('clear')
                  : vi
                    ? 'Xem tất cả cuộc thi'
                    : 'Show all competitions'}
              </button>
            </div>
          )}
          {results.slice(start, start + PAGE).map((c) => (
            <CompetitionCard key={c.id} c={c} />
          ))}
          {pages > 1 && (
            <nav
              aria-label={vi ? 'Trang kết quả' : 'Result pages'}
              className="flex justify-center gap-2"
            >
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <Link
                  key={n}
                  to={{ search: searchParams(q, filters, n).toString() }}
                  aria-current={n === page ? 'page' : undefined}
                  onClick={() => window.scrollTo(0, 0)}
                  className={`grid h-11 w-11 place-items-center rounded-full text-sm ${n === page ? 'bg-white text-black' : 'btn-ghost'}`}
                >
                  {n}
                </Link>
              ))}
            </nav>
          )}
          <a
            href="https://www.hustlyspace.com/"
            rel="noreferrer"
            target="_blank"
            className="inline-flex items-center gap-1.5 py-2 text-sm text-brand hover:underline"
          >
            {vi
              ? 'Xem danh mục đầy đủ trên Hustly'
              : 'View all listings on Hustly'}{' '}
            <ArrowUpRight size={15} />
          </a>
        </section>
        <div className="hidden xl:block">
          <RightSidebar />
        </div>
      </div>
    </div>
  );
}
