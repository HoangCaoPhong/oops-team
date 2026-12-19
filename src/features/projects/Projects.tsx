import { useState } from 'react';
import { ArrowRight, Image, Lightbulb, Search } from 'lucide-react';
import { fold } from '../../lib/format';
import { useT } from '../../lib/i18n';
import { HUSTLY_LOGIN_URL } from '../../lib/hustly';

const panel = 'rounded-[14px] border border-white/10 bg-[#1b1e24]';
const control =
  'rounded-full border border-white/15 bg-transparent px-3 py-1.5 text-xs font-medium hover:border-white/40';
const action =
  'flex h-[37px] flex-1 items-center justify-center rounded-[10px] border border-white/15 px-3 sm:flex-none';

// Three active examples visible on Hustly’s public projects page on 17/12/2026.
const projects = [
  {
    name: 'StudyBuffy',
    owner: 'Hustly Test 6',
    desc: 'assdad',
    type: 'Product',
    duration: 0,
    role: 'BA 0/1',
    size: 2,
    recruiting: false,
  },
  {
    name: 'Test2',
    owner: 'Hustly Test 4',
    desc: 'Competition for student',
    type: '',
    duration: 1,
    role: '',
    size: 1,
    recruiting: false,
  },
  {
    name: 'Dự án Thử Nghiệm QA Hustly 2026',
    owner: 'Hustly Test 1',
    desc: 'Dự án thử nghiệm QA kiểm tra luồng tạo dự án và mời thành viên.',
    type: '',
    duration: 2,
    role: 'QA Tester 0/1',
    size: 2,
    recruiting: true,
  },
];
const recruiting = projects.filter((p) => p.recruiting);
function Cover({ small = false }: { small?: boolean }) {
  const { lang } = useT();
  return (
    <div
      aria-hidden="true"
      className={
        'flex shrink-0 flex-col items-center justify-center rounded-[10px] bg-[#2b3039] text-[10px] text-white/60 ' +
        (small ? 'size-11' : 'size-16 gap-2 sm:size-[104px] sm:gap-9')
      }
    >
      {!small && <Image size={23} />}
      {small
        ? lang === 'vi'
          ? 'Ảnh'
          : 'Image'
        : lang === 'vi'
          ? 'Ảnh dự án'
          : 'Project image'}
    </div>
  );
}
export default function Projects() {
  const { lang, t } = useT();
  const vi = lang === 'vi';
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [duration, setDuration] = useState('');
  const [opening, setOpening] = useState<boolean | null>(null);
  const [completed, setCompleted] = useState(false);
  const [view, setView] = useState(0);
  const [sort, setSort] = useState('new');
  const durations = vi
    ? ['1-3 tháng', 'Tùy chỉnh', '1-2 tuần']
    : ['1-3 months', 'Custom', '1-2 weeks'];
  const stats = [
    [projects.length, vi ? 'Dự án đang hoạt động' : 'Active projects'],
    [
      recruiting.filter((p) => p.role).length,
      vi ? 'Vai trò đang mở' : 'Open roles',
    ],
    [recruiting.length, vi ? 'Đội đang tuyển thành viên' : 'Recruiting teams'],
  ] as const;
  const active = vi ? 'Đang hoạt động' : 'Active';
  const open = vi ? 'Đang mở' : 'Open';
  const closed = vi ? 'Đã đóng' : 'Closed';
  const list = projects.filter(
    (p) =>
      !completed &&
      (opening === null || opening === p.recruiting) &&
      (!type || type === (p.type || 'other')) &&
      (!duration || Number(duration) === p.duration) &&
      fold(p.name + ' ' + p.owner + ' ' + p.role).includes(fold(q.trim())),
  );
  if (sort === 'old') list.reverse();
  if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, lang));
  function reset(keyword = '') {
    setQ(keyword);
    setType('');
    setOpening(null);
    setCompleted(false);
    setDuration('');
  }

  return (
    <div className="grid grid-cols-1 gap-8 pt-5 text-sm text-white sm:px-2 sm:pt-8 xl:grid-cols-[minmax(0,1fr)_308px]">
      <section className="min-w-0 space-y-5">
        <h1 className="sr-only">{t('projects')}</h1>
        <div className="grid grid-cols-3 gap-2 sm:gap-3.5">
          {stats.map(([count, label]) => (
            <div className={panel + ' px-3 py-4 sm:px-5'} key={label}>
              <p className="text-2xl/7 font-extrabold">{count}</p>
              <p className="mt-1 text-xs text-white/60">{label}</p>
            </div>
          ))}
        </div>
        <div
          className={
            panel +
            ' flex flex-wrap items-center gap-2 px-3 py-2 text-white/75 sm:px-4'
          }
        >
          <label className="flex min-w-0 flex-1 basis-36 items-center gap-2 border-r border-white/10 pr-2 sm:grow-0 sm:basis-[247px]">
            <Search size={16} className="shrink-0 text-white/50" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label={vi ? 'Tìm dự án' : 'Search projects'}
              placeholder={vi ? 'Tìm dự án...' : 'Search projects...'}
              className="min-w-0 flex-1 py-1"
            />
          </label>
          <select
            className={control + ' max-w-full ' + (!type ? 'w-[72px]' : '')}
            value={type}
            onChange={(e) => setType(e.target.value)}
            aria-label={vi ? 'Loại' : 'Type'}
          >
            <option value="">{vi ? 'Loại' : 'Type'}</option>
            <option>Product</option>
            <option value="other">{vi ? 'Khác' : 'Other'}</option>
          </select>
          {[
            {
              label: vi ? 'Tuyển thành viên' : 'Recruitment',
              names: [open, closed],
              counts: [recruiting.length, projects.length - recruiting.length],
              selected: opening === null ? -1 : opening ? 0 : 1,
              select: (i: number) =>
                setOpening(opening === (i === 0) ? null : i === 0),
            },
            {
              label: vi ? 'Trạng thái' : 'Status',
              names: [active, vi ? 'Đã hoàn thành' : 'Completed'],
              counts: [projects.length, 0],
              selected: Number(completed),
              select: (i: number) => setCompleted(i === 1),
            },
          ].map((group) => (
            <div
              key={group.label}
              role="group"
              aria-label={group.label}
              className="flex flex-wrap items-center gap-1 rounded-2xl border border-white/10 bg-white/3 p-[3px] sm:rounded-full"
            >
              <span className="mx-1.5 text-[10px] font-semibold uppercase text-white/60">
                {group.label}
              </span>
              {group.names.map((name, i) => (
                <button
                  key={name}
                  aria-pressed={group.selected === i}
                  onClick={() => group.select(i)}
                  className="rounded-full border border-white/15 px-2.5 py-1 text-xs font-semibold hover:bg-white/10 aria-pressed:border-white/35 aria-pressed:bg-white/10"
                >
                  {name}{' '}
                  <span className="text-white/60">{group.counts[i]}</span>
                </button>
              ))}
            </div>
          ))}
          <select
            className={control}
            aria-label={vi ? 'Thời lượng' : 'Duration'}
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          >
            <option value="">{vi ? 'Mọi thời lượng' : 'All durations'}</option>
            {durations.map((name, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
          {(q || type || duration || opening !== null || completed) && (
            <button
              onClick={() => reset()}
              className="px-2 py-1 text-blue-300 hover:underline"
            >
              {t('clear')}
            </button>
          )}
        </div>
        <div
          className={
            panel +
            ' flex flex-wrap items-center gap-4 border-white/25 px-5 py-[19px]'
          }
        >
          <div className="hidden size-10 place-items-center rounded-lg bg-[#2b3039] text-white/60 sm:grid">
            <Lightbulb size={20} />
          </div>
          <div className="mr-auto">
            <h2 className="text-base font-semibold">
              {vi
                ? 'Có ý tưởng? Hãy bắt đầu một dự án.'
                : 'Have an idea? Start a project.'}
            </h2>
            <p className="text-white/60">
              {vi
                ? 'Chọn các vai trò bạn cần và mời mọi người tham gia từ bất cứ đâu.'
                : 'Choose the roles you need and invite people to join from anywhere.'}
            </p>
          </div>
          <a
            href={HUSTLY_LOGIN_URL}
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-full border border-white/20 px-5 py-2.5 text-[13px] font-semibold hover:bg-white/10"
          >
            {t('createProject')} <ArrowRight size={15} />
          </a>
        </div>
        <div
          id="project-results"
          className="flex scroll-mt-20 flex-wrap items-center gap-2"
        >
          <p role="status" className="mr-auto text-white/60">
            {list.length
              ? vi
                ? 'Hiển thị 1–' +
                  list.length +
                  ' trong số ' +
                  list.length +
                  ' dự án'
                : 'Showing 1–' +
                  list.length +
                  ' of ' +
                  list.length +
                  ' projects'
              : vi
                ? 'Không có dự án phù hợp'
                : 'No matching projects'}
          </p>
          <div className="flex rounded-lg border border-white/15 p-0.5 text-xs">
            {(vi
              ? ['Chi tiết', 'Thu gọn', 'Lưới']
              : ['Detail', 'Compact', 'Grid']
            ).map((name, i) => (
              <button
                key={name}
                aria-pressed={view === i}
                className="rounded-md px-2 py-1 text-white/60 hover:text-white aria-pressed:bg-white aria-pressed:text-black sm:px-3"
                onClick={() => setView(i)}
              >
                {name}
              </button>
            ))}
          </div>
          <select
            className="rounded-lg border border-white/15 px-2 py-1.5"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label={vi ? 'Sắp xếp' : 'Sort'}
          >
            <option value="new">{vi ? 'Mới nhất' : 'Newest'}</option>
            <option value="old">{vi ? 'Cũ nhất' : 'Oldest'}</option>
            <option value="name">A–Z</option>
          </select>
        </div>
        {completed && (
          <p className="text-white/65">
            {vi
              ? 'Dữ liệu mẫu chỉ gồm các dự án đang hoạt động.'
              : 'The sample only includes active projects.'}
          </p>
        )}
        <div className={'grid gap-3.5 ' + (view === 2 ? 'sm:grid-cols-2' : '')}>
          {list.map((p) => (
            <article
              key={p.name}
              className={
                panel +
                ' flex min-w-0 flex-col gap-4 p-4 ' +
                (view === 2 ? '' : 'md:flex-row md:gap-5 md:p-[22px]')
              }
            >
              {view !== 1 && <Cover />}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg/6 font-bold">{p.name}</h2>
                    <p className="text-[13px] text-white/60">{p.owner}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="rounded-full bg-green-500/15 px-3 py-1 text-green-400">
                      {active}
                    </span>
                    <span
                      className={
                        'rounded-full px-3 py-1 ' +
                        (p.recruiting
                          ? 'bg-blue-500/15 text-blue-300'
                          : 'bg-white/5 text-white/60')
                      }
                    >
                      {p.recruiting ? open : closed}
                    </span>
                  </div>
                </div>
                {view !== 1 && (
                  <>
                    <p className="my-3 text-white/60">{p.desc}</p>
                    <div className="flex flex-wrap gap-2 text-xs font-semibold">
                      {[p.type, durations[p.duration], p.role]
                        .filter(Boolean)
                        .map((label) => (
                          <span
                            className="rounded-lg bg-white/5 px-3 py-1"
                            key={label}
                          >
                            {label}
                          </span>
                        ))}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <div
                        aria-hidden="true"
                        className="h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-white/5"
                      >
                        <div
                          style={{ width: 100 / p.size + '%' }}
                          className="h-full bg-blue-500"
                        />
                      </div>
                      <span>
                        1/{p.size}{' '}
                        {vi
                          ? 'thành viên · 0 người theo dõi'
                          : 'members · 0 followers'}
                      </span>
                    </div>
                  </>
                )}
              </div>
              <div className="flex gap-2 sm:shrink-0 md:w-[132px] md:flex-col">
                {p.recruiting && (
                  <a
                    href={HUSTLY_LOGIN_URL}
                    rel="noreferrer"
                    className={
                      action +
                      ' bg-white font-semibold text-black hover:bg-zinc-200'
                    }
                  >
                    {vi ? 'Ứng tuyển' : 'Apply'}
                  </a>
                )}
                <a
                  className={action + ' font-medium hover:bg-white/10'}
                  href={HUSTLY_LOGIN_URL}
                  rel="noreferrer"
                >
                  {vi ? 'Theo dõi' : 'Follow'}
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>
      <aside className={panel + ' h-fit min-w-0 space-y-4 p-5'}>
        <h2 className="text-base font-bold">
          🔥 {vi ? 'Dự án thịnh hành' : 'Trending projects'}
        </h2>
        {projects
          .slice()
          .reverse()
          .map((p) => (
            <a
              key={p.name}
              href="#project-results"
              onClick={() => reset(p.name)}
              className="flex items-center gap-3 hover:text-blue-300"
            >
              <Cover small />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-bold">{p.name}</p>
                <p className="text-xs text-white/60">
                  {vi ? '0 người theo dõi' : '0 followers'} ·{' '}
                  {p.role
                    ? vi
                      ? '1 vai trò đang mở'
                      : '1 open role'
                    : vi
                      ? 'Đã đủ vai trò'
                      : 'No vacancies'}
                </p>
              </div>
            </a>
          ))}
        <a
          href="https://www.hustlyspace.com/projects"
          rel="noreferrer"
          className="inline-block font-medium text-blue-400 hover:underline"
        >
          {vi ? 'Xem thêm →' : 'See more →'}
        </a>
      </aside>
    </div>
  );
}
