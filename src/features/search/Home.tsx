import { useMemo, useRef } from 'react';
import { Link, Outlet, useSearchParams } from 'react-router-dom';
import {
  Search,
  MapPin,
  SearchX,
  Funnel,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { competitions } from '../../data';
import {
  applyFilters,
  emptyFilters,
  fields,
  filterLabel,
  readFilters,
  searchParams,
  type Filters,
} from '../../lib/filters';
import { searchCompetitions } from '../../lib/search';
import AiOverviewPanel from './AiOverviewPanel';
import FiltersSidebar from './FiltersSidebar';
import CompetitionCard from './CompetitionCard';
import RightSidebar from './RightSidebar';
import Suggestion from './Suggestion';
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
    <div className="pt-4 sm:pt-8">
      <h1 className="sr-only">{vi ? 'Tìm cuộc thi' : 'Find a competition'}</h1>
      <form
        role="search"
        onSubmit={runSearch}
        className="mb-6 flex items-center gap-2 sm:gap-3"
      >
        <button
          type="button"
          onClick={() => dialog.current?.showModal()}
          aria-label={t('filters')}
          aria-haspopup="dialog"
          className="relative grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-panel text-white/65 lg:hidden"
        >
          <Funnel size={16} />
          {active.length > 0 && (
            <span className="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-brand text-xs text-black">
              {active.length}
            </span>
          )}
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            key={q}
            name="q"
            defaultValue={q}
            placeholder={t('searchPh')}
            className="h-[42px] w-full rounded-xl border border-line bg-panel px-3 text-sm placeholder:text-white/60 sm:pl-4"
            style={{ paddingRight: q ? 40 : 8 }}
            maxLength={200}
            aria-label={t('search')}
            enterKeyHint="search"
          />
          {q && (
            <button
              type="button"
              className="absolute top-0 right-0 grid size-10 place-items-center"
              aria-label={vi ? 'Xoá từ khoá' : 'Clear search'}
              onClick={() => setParams(searchParams('', filters))}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <button
          aria-label={t('search')}
          className="btn-white grid h-10 min-w-12 place-items-center !rounded-xl sm:px-5"
        >
          <span className="hidden sm:inline">{t('search')}</span>
          <Search size={16} className="sm:hidden" />
        </button>
      </form>
      {active.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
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

      <a
        href="#contest-map"
        className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm text-sky-300 hover:bg-white/5 min-[1100px]:hidden"
      >
        <MapPin size={16} aria-hidden="true" />
        {vi ? 'Bản đồ cuộc thi' : 'Competition map'}
      </a>
      <div className="grid min-w-0 gap-6 lg:grid-cols-[220px_minmax(0,1fr)] min-[1100px]:grid-cols-[220px_minmax(0,1fr)_clamp(245px,22vw,290px)] xl:grid-cols-[240px_minmax(0,1fr)_290px]">
        <div className="hidden lg:block">{controls}</div>
        <section
          aria-label={vi ? 'Kết quả tìm kiếm' : 'Search results'}
          className="min-w-0"
        >
          {!q && <Suggestion />}
          {q && !!results.length && (
            <AiOverviewPanel query={q} results={results} />
          )}
          {!!ideas.length && (
            <AiOverviewPanel query={q} results={ideas} related />
          )}
          <div className="my-5">
            <p role="status" className="text-sm font-medium text-white/85">
              {results.length
                ? `${t('showing')} ${start + 1}–${Math.min(page * PAGE, results.length)} ${t('of')} ${results.length} ${t('competitions')}`
                : ideas.length
                  ? vi
                    ? 'Không có kết quả khớp đủ từ khoá.'
                    : 'No exact keyword matches.'
                  : t('noResults')}
            </p>
          </div>
          {!!ideas.length && (
            <div className="mb-5 flex flex-wrap items-center gap-2">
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
          <div className="space-y-3">
            {results.slice(start, start + PAGE).map((c) => (
              <CompetitionCard key={c.id} c={c} />
            ))}
          </div>
          {pages > 1 && (
            <nav
              aria-label={vi ? 'Trang kết quả' : 'Result pages'}
              className="mt-5 flex justify-center gap-2"
            >
              {Array.from({ length: pages + 2 }, (_, n) => {
                const prev = n === 0,
                  next = n === pages + 1;
                const target = prev ? page - 1 : next ? page + 1 : n;
                const label = prev
                  ? vi
                    ? 'Trang trước'
                    : 'Previous page'
                  : next
                    ? vi
                      ? 'Trang sau'
                      : 'Next page'
                    : String(n);
                const inner = prev ? (
                  <ChevronLeft size={14} />
                ) : next ? (
                  <ChevronRight size={14} />
                ) : (
                  n
                );
                const style =
                  'grid size-10 place-items-center rounded-lg border border-line text-sm ';
                return target < 1 || target > pages ? (
                  <span
                    key={n}
                    className={style + 'opacity-40'}
                    aria-hidden="true"
                  >
                    {inner}
                  </span>
                ) : (
                  <Link
                    key={n}
                    to={{
                      pathname: '/',
                      search: searchParams(q, filters, target).toString(),
                    }}
                    aria-label={label}
                    aria-current={page === n ? 'page' : undefined}
                    className={
                      style +
                      (page === n ? 'bg-white text-black' : 'hover:bg-white/10')
                    }
                    onClick={() => window.scrollTo(0, 0)}
                  >
                    {inner}
                  </Link>
                );
              })}
            </nav>
          )}
        </section>
        <div className="min-w-0 lg:col-start-2 min-[1100px]:col-start-3">
          <RightSidebar />
        </div>
      </div>
      <Outlet />
    </div>
  );
}
