import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Check, ChevronLeft, Link2, X } from 'lucide-react';
import { contestRank } from '../../lib/orank';
import { useStore } from '../../lib/store';
import { byId } from '../../data';
import { fmtDate, statusAt, teamLabel } from '../../lib/format';
import { deadlineRows } from '../../../server/deadlines.mjs';
import { useCatalogClock } from '../../lib/useCatalogClock';
import { filterLabel } from '../../lib/filters';
import { useT } from '../../lib/i18n';
import StatusBadge from '../../components/StatusBadge';
import CompImage from '../../components/CompImage';
import NotFound from '../../pages/NotFound';
import { CompetitionTags } from '../search/CompetitionCard';
import { participantScore, scoreSeason } from '../contest-ranking/scoring';
import { insights } from '../contest-detail/insights';
import SectionLink from '../contest-detail/SectionLink';
import ORankBadge from '../contest-detail/ORankBadge';
import Ratings, { StarRow, type ReviewTab } from '../contest-detail/Ratings';
import {
  formatRankPoints,
  readMine,
  withMine,
  type MyReview,
} from '../contest-detail/shared';
import ORankPanel from '../contest-detail/ORankPanel';
import Products from '../contest-detail/Products';
import People from '../contest-detail/People';
import '../contest-detail/contest-detail.css';

export default function CompetitionDetail() {
  const { id = '' } = useParams();
  const { t, lang } = useT();
  const me = useStore((s) => s.me);
  const vi = lang === 'vi';
  const [copy, setCopy] = useState<'idle' | 'done' | 'manual'>('idle');
  const { state, search } = useLocation();
  const navigate = useNavigate();
  const page = useRef<HTMLDialogElement>(null);
  const c = byId.get(id);
  const insight = c ? insights[c.id] : undefined;
  const [mine, setMine] = useState<MyReview | null>(() => readMine(id));
  const [reviewTab, setReviewTab] = useState<ReviewTab>('participants');

  useLayoutEffect(() => {
    const dialog = page.current!;
    dialog.showModal();
    dialog.scrollTop = 0;
    return () => dialog.close();
  }, [id]);

  function close() {
    if (state?.search === search) navigate(-1);
    else navigate({ pathname: '/', search }, { replace: true });
  }

  const expert = scoreSeason(insight?.assessment);
  const orank = c ? contestRank(c) : null;
  const reviews = withMine(insight?.reviews ?? [], mine, me.name);
  const entrants = participantScore(reviews);

  useCatalogClock();
  const source = c?.deadlineSource && c.sourceUrl;
  const status = c && statusAt(c);
  const deadlines = c ? deadlineRows(c, lang) : [];
  const copyText =
    copy === 'done'
      ? vi
        ? 'Đã sao chép'
        : 'Copied'
      : vi
        ? 'Sao chép link'
        : 'Copy link';
  async function copySource() {
    if (!source) return;
    try {
      await navigator.clipboard.writeText(source);
      setCopy('done');
    } catch {
      setCopy('manual');
    }
  }
  const short = new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-US', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
  const num = (n: number, digits = 1) =>
    n.toLocaleString(vi ? 'vi-VN' : 'en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });

  const stats = c
    ? [
        {
          label: vi ? 'Chuyên gia' : 'Experts',
          value: expert?.stars != null ? num(expert.stars) : '–',
          sub:
            expert?.stars != null ? (
              <StarRow value={expert.stars} size={10} />
            ) : vi ? (
              'Chưa thẩm định'
            ) : (
              'Not assessed'
            ),
          href: '#ratings',
          onActivate: () => setReviewTab('experts'),
        },
        {
          label: vi ? 'Người thi' : 'Entrants',
          value: entrants.average != null ? num(entrants.average) : '–',
          sub: vi
            ? `${entrants.count} đã xác minh`
            : `${entrants.count} verified`,
          href: '#ratings',
          onActivate: () => setReviewTab('participants'),
        },
        {
          label: 'O-Rank',
          value: orank?.rank ?? '–',
          sub:
            expert?.rank && expert.score != null
              ? `${formatRankPoints(expert.score, vi)}/100`
              : vi
                ? 'Tạm tính'
                : 'Provisional',
          href: '#o-rank',
        },
        {
          label: vi ? 'Đăng ký' : 'Applicants',
          value: c.applicants != null ? String(c.applicants) : '–',
          sub: vi ? 'người' : 'people',
        },
        {
          label: vi ? 'Đội' : 'Team',
          value: `${c.teamMin}${c.teamMax && c.teamMax !== c.teamMin ? '–' + c.teamMax : ''}`,
          sub: vi ? 'thành viên' : 'members',
        },
        {
          label: vi ? 'Thời gian' : 'Dates',
          value: short.format(new Date(c.startDate)),
          sub:
            '→ ' +
            short.format(new Date(c.endDate)) +
            ' ' +
            c.endDate.slice(0, 4),
        },
        {
          label: vi ? 'Địa điểm' : 'Location',
          value: c.location,
          sub:
            c.scope === 'international'
              ? vi
                ? 'Quốc tế'
                : 'International'
              : c.scope === 'national'
                ? vi
                  ? 'Toàn quốc'
                  : 'National'
                : vi
                  ? 'Địa phương'
                  : 'Local',
        },
      ]
    : [];

  const facts = c
    ? [
        [vi ? 'Ban tổ chức' : 'Organizer', c.organizer],
        [vi ? 'Loại hình' : 'Type', filterLabel('type', c.type, lang)],
        [
          vi ? 'Đối tượng' : 'Open to',
          c.openTo.map((o) => filterLabel('openTo', o, lang)).join(', '),
        ],
        [vi ? 'Quy mô đội' : 'Team size', teamLabel(c, lang)],
        ...deadlines,
        [
          vi ? 'Thời gian' : 'Runs',
          `${fmtDate(c.startDate)} – ${fmtDate(c.endDate)}`,
        ],
      ]
    : [];

  return (
    <dialog
      ref={page}
      aria-label={
        c?.title ?? (vi ? 'Không tìm thấy cuộc thi' : 'Competition not found')
      }
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="cd-page fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-[#111215] p-0 text-white backdrop:bg-black/70"
    >
      <div className="sticky top-0 z-20 border-b border-white/10 bg-[#111215]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1120px] items-center gap-2 px-3 sm:px-6">
          <button
            onClick={close}
            className="flex min-h-10 items-center gap-1 rounded-full pr-3 pl-1.5 text-sm text-sky-300 hover:bg-white/5"
          >
            <ChevronLeft size={20} aria-hidden="true" />
            {vi ? 'Cuộc thi' : 'Competitions'}
          </button>
          {c && (
            <p
              className="cd-bar-title min-w-0 flex-1 truncate text-center text-sm font-semibold"
              aria-hidden="true"
            >
              {c.title}
            </p>
          )}
          <div className="ml-auto flex items-center text-white/60">
            {source && (
              <button
                className="grid size-10 place-items-center rounded-full hover:bg-white/10 hover:text-white"
                onClick={copySource}
                aria-label={
                  vi ? 'Sao chép đường dẫn cuộc thi' : 'Copy competition URL'
                }
                title={copyText}
              >
                {copy === 'done' ? (
                  <Check size={16} />
                ) : (
                  <Link2 size={16} className="-rotate-45" />
                )}
              </button>
            )}
            <button
              className="grid size-10 place-items-center rounded-full hover:bg-white/10 hover:text-white"
              onClick={close}
              aria-label={vi ? 'Đóng' : 'Close'}
              title={vi ? 'Đóng' : 'Close'}
            >
              <X size={18} />
            </button>
          </div>
        </div>
      </div>

      {c ? (
        <div className="mx-auto max-w-[1120px] px-5 pt-6 pb-20 sm:px-8 sm:pt-10">
          <header className="cd-hero grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-5 sm:gap-x-7">
            <CompImage
              item={c}
              className="size-24 rounded-[22%] shadow-[0_0_0_1px_rgb(255_255_255/.08)] sm:size-40"
            />
            <div className="flex min-w-0 items-start gap-3">
              <div className="min-w-0 flex-1">
                <h1 className="text-xl leading-tight font-bold tracking-tight sm:text-[34px]">
                  {c.title}
                </h1>
                <p className="mt-1 text-sm text-white/60 sm:text-base">
                  {c.organizer}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <StatusBadge status={status ?? c.status} lang={lang} />
                  {insight && (
                    <span className="text-xs font-medium text-amber-200">
                      {vi
                        ? 'Đánh giá và xếp hạng là dữ liệu minh họa'
                        : 'Ratings and rank are demo data'}
                    </span>
                  )}
                </div>
                <div className="mt-5 hidden flex-wrap items-center gap-3 sm:flex">
                  {renderActions()}
                </div>
              </div>
              <ORankBadge
                demo={!!insight}
                rank={orank?.rank ?? null}
                score={orank?.provisional ? null : (expert?.score ?? null)}
                provisional={!!orank?.provisional}
                vi={vi}
              />
            </div>
            <div className="col-span-2 flex flex-wrap items-center gap-3 sm:hidden">
              {renderActions()}
            </div>
          </header>

          <ul
            tabIndex={0}
            className="cd-stats -mx-5 mt-8 flex overflow-x-auto border-y border-white/10 px-5 sm:mx-0 sm:px-0"
            aria-label={vi ? 'Tóm tắt' : 'At a glance'}
          >
            {stats.map((s) => {
              const inner = (
                <>
                  <span className="block text-[11px] text-white/60">
                    {s.label}
                  </span>
                  <span className="mt-1 block truncate text-xl font-bold text-white/90 tabular-nums">
                    {s.value}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-white/60">
                    {s.sub}
                  </span>
                </>
              );
              return (
                <li
                  key={s.label}
                  className="min-w-[108px] flex-1 border-white/10 px-3 py-3.5 text-center not-first:border-l"
                >
                  {s.href ? (
                    <SectionLink
                      hash={s.href}
                      onActivate={s.onActivate}
                      className="block rounded-lg hover:bg-white/5"
                    >
                      {inner}
                    </SectionLink>
                  ) : (
                    inner
                  )}
                </li>
              );
            })}
          </ul>

          <div className="grid gap-x-12 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-w-0">
              <section className="cd-section" aria-labelledby="about-title">
                <h2 id="about-title" className="cd-h2">
                  {t('about')}
                </h2>
                <p className="max-w-[68ch] text-[15px] leading-7 text-white/80">
                  {c.description ||
                    (vi
                      ? `${c.title} do ${c.organizer} tổ chức từ ${fmtDate(c.startDate)} đến ${fmtDate(c.endDate)}.`
                      : `${c.title} is organised by ${c.organizer} from ${fmtDate(c.startDate)} to ${fmtDate(c.endDate)}.`)}
                </p>
                {c.deadlineSource && (
                  <a
                    className="mt-3 inline-block text-sm text-sky-300 underline"
                    href={c.deadlineSource}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {vi
                      ? 'Xem mốc thời gian của ban tổ chức'
                      : 'View organizer deadlines'}
                  </a>
                )}
                {c.registrationSource && (
                  <a
                    className="mt-3 block text-sm text-sky-300 underline"
                    href={c.registrationSource}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {vi ? 'Xem quy định đăng ký' : 'View registration rules'}
                  </a>
                )}
                <div className="mt-4">
                  <CompetitionTags c={c} />
                </div>
              </section>

              {c.rounds.length > 0 && (
                <section className="cd-section" aria-labelledby="rounds-title">
                  <h2 id="rounds-title" className="cd-h2">
                    {t('rounds')}
                  </h2>
                  <ol className="space-y-4">
                    {c.rounds.map((r) => (
                      <li
                        key={r.name}
                        className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6"
                      >
                        <h3 className="text-sm font-semibold">{r.name}</h3>
                        <time
                          dateTime={r.date}
                          className="text-right text-xs text-white/60"
                        >
                          {fmtDate(r.date)}
                        </time>
                        <p className="col-span-2 mt-0.5 max-w-[68ch] text-sm leading-6 text-white/70">
                          {r.text}
                        </p>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {c.prizes.length > 0 && (
                <section className="cd-section" aria-labelledby="prizes-title">
                  <h2 id="prizes-title" className="cd-h2">
                    {t('prizes')}
                  </h2>
                  <ul className="space-y-2 text-sm text-white/80">
                    {c.prizes.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <aside
              className="cd-section lg:border-t-0"
              aria-labelledby="facts-title"
            >
              <h2 id="facts-title" className="cd-h2">
                {vi ? 'Thông tin' : 'Information'}
              </h2>
              <dl className="divide-y divide-white/10 text-sm">
                {facts.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2.5">
                    <dt className="shrink-0 text-white/60">{k}</dt>
                    <dd className="min-w-0 text-right">{v}</dd>
                  </div>
                ))}
              </dl>
              {source && copy === 'manual' && (
                <label className="mt-3 block text-sm">
                  {vi
                    ? 'Chọn và sao chép đường dẫn'
                    : 'Select and copy this link'}
                  <input
                    className="input mt-2 w-full"
                    readOnly
                    value={source}
                    autoFocus
                    onFocus={(e) => e.target.select()}
                  />
                </label>
              )}
            </aside>
          </div>

          <Ratings
            c={c}
            tab={reviewTab}
            setTab={setReviewTab}
            insight={insight}
            expert={expert}
            vi={vi}
            reviews={reviews}
            mine={mine}
            setMine={setMine}
          />
          <ORankPanel
            assessment={insight?.assessment}
            expert={expert}
            vi={vi}
          />
          <Products
            key={c.id}
            id={c.id}
            demo={insight?.products ?? []}
            vi={vi}
          />
          <People
            key={'p' + c.id}
            competitionId={c.id}
            entrants={insight?.entrants ?? []}
            viewer={{
              handle: 'me',
              name: me.name,
              headline: me.headline,
              school: me.school,
              skills: me.skills,
              achievements: me.achievements,
            }}
            vi={vi}
          />
        </div>
      ) : (
        <NotFound />
      )}
    </dialog>
  );

  function renderActions() {
    if (!c) return null;
    return (
      <>
        {source ? (
          <a
            className="btn-white inline-flex min-h-10 items-center px-5"
            href={source}
            target="_blank"
            rel="noreferrer"
          >
            {status === 'Open'
              ? c.registrationRule === 'team-advisor'
                ? vi
                  ? 'Thông tin cho cố vấn'
                  : 'Advisor information'
                : c.deadlineKind === 'entry'
                  ? vi
                    ? 'Dự thi'
                    : 'Enter'
                  : vi
                    ? 'Đăng ký'
                    : 'Apply'
              : vi
                ? 'Xem chi tiết'
                : 'View details'}
          </a>
        ) : null}
        <span className="min-w-0 text-xs leading-5 text-white/75">
          {deadlines.map(([label, value]) => (
            <span key={label} className="block">
              {label} · {value}
            </span>
          ))}
        </span>
      </>
    );
  }
}
