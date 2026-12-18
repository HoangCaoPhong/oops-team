import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Check, Clock, Link2, MapPin, X } from 'lucide-react';
import Avatar from '../../components/Avatar';
import { people } from '../../data/people';
import { creditedResults, RESULT_VI, TIER_RULE } from '../../lib/hcore';
import { useStore } from '../../lib/store';
import TierBadge from '../../components/TierBadge';
import { byId } from '../../data';
import { fmtDate, leftLabel, statusAt, teamLabel } from '../../lib/format';
import { filterLabel } from '../../lib/filters';
import { useT } from '../../lib/i18n';
import StatusBadge from '../../components/StatusBadge';
import CompImage from '../../components/CompImage';
import NotFound from '../../pages/NotFound';
import { ApplyDeadline, CompetitionTags } from '../search/CompetitionCard';

export default function CompetitionDetail() {
  const { id = '' } = useParams();
  const { t, lang } = useT();
  const me = useStore((s) => s.me);
  const vi = lang === 'vi';
  const [copy, setCopy] = useState<'idle' | 'done' | 'manual'>('idle');
  const { state, search } = useLocation();
  const navigate = useNavigate();
  const drawer = useRef<HTMLDialogElement>(null);
  const c = byId.get(id);

  useLayoutEffect(() => {
    const dialog = drawer.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function close() {
    if (state?.search === search) navigate(-1);
    else navigate({ pathname: '/', search }, { replace: true });
  }

  const participants = [
    ...people,
    { name: me.name, handle: 'me', achievements: me.achievements },
  ];
  // Only explicitly linked evidence belongs here, even if a manual result earns more HCORE.
  const alumni = participants.flatMap((p) =>
    creditedResults(p.achievements.filter((a) => a.competitionId === id)).map(
      (a) => ({ p, a }),
    ),
  );

  const source = c?.sourceUrl;
  const status = c && statusAt(c);
  const left = status === 'Open' && c ? leftLabel(c.deadline, lang) : null;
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
  const [year, month, day] = c?.startDate.split('-') ?? [];
  const calendar = new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    weekday: 'short',
  });
  const range =
    c &&
    `${calendar.format(new Date(c.startDate))} → ${calendar.format(new Date(c.endDate))} ${c.endDate.slice(0, 4)}`;

  return (
    <dialog
      ref={drawer}
      aria-label={
        c?.title ?? (vi ? 'Không tìm thấy cuộc thi' : 'Competition not found')
      }
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.currentTarget === e.target) close();
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-[504px] overflow-y-auto overscroll-contain bg-[#15161a] p-0 text-white backdrop:bg-black/55"
    >
      <div className="min-h-full">
        <div className="sticky top-0 z-10 flex h-[54px] items-center border-b border-white/10 bg-[#15161a] px-[22px] text-[11px] leading-5">
          {c &&
            (left ? (
              <ApplyDeadline c={c} />
            ) : (
              <StatusBadge status={status ?? c.status} lang={lang} />
            ))}
          <div className="ml-auto flex items-center text-white/60">
            <button
              className="order-last grid size-9 place-items-center rounded-full hover:bg-white/10 hover:text-white focus-visible:outline-offset-0"
              onClick={close}
              aria-label={vi ? 'Đóng' : 'Close'}
              title={vi ? 'Đóng' : 'Close'}
            >
              <X size={18} />
            </button>
            {source && (
              <>
                <button
                  className="grid size-9 place-items-center rounded-full hover:bg-white/10 hover:text-white"
                  onClick={copySource}
                  aria-label={
                    vi ? 'Sao chép đường dẫn cuộc thi' : 'Copy competition URL'
                  }
                  title={copyText}
                >
                  {copy === 'done' ? (
                    <Check size={15} />
                  ) : (
                    <Link2 size={15} className="-rotate-45" />
                  )}
                </button>
                <span className="h-4 border-r border-white/20" />
              </>
            )}
          </div>
        </div>
        {c ? (
          <div className="px-[22px] pt-5 pb-12">
            <CompImage
              item={c}
              className="mx-auto aspect-square w-full max-w-[236px] rounded-[24px]"
            />
            <h1 className="mt-5 text-[22px] leading-[27px] font-extrabold">
              {c.title}
            </h1>
            <div className="mt-3">
              <TierBadge tier={TIER_RULE(c)} />
            </div>
            <p className="mt-3 text-xs leading-[18px] text-white/60">
              {vi ? 'Tổ chức bởi' : 'Hosted by'}{' '}
              <span className="font-semibold text-white">{c.organizer}</span>
            </p>

            <div className="mt-6 flex items-center gap-4">
              <div
                className="w-12 shrink-0 overflow-hidden rounded-[10px] border border-gray-700 text-center"
                aria-hidden="true"
              >
                <div className="bg-[#282a30] text-[8px] leading-4 font-semibold uppercase">
                  {vi
                    ? `Thg ${Number(month)}`
                    : new Date(c.startDate).toLocaleString('en', {
                        month: 'short',
                        timeZone: 'UTC',
                      })}
                </div>
                <div className="text-lg leading-5 font-semibold">{day}</div>
                <div className="text-[9px] leading-[15px] text-white/60">
                  {year}
                </div>
              </div>
              <div className="min-w-0">
                <p title={range} className="truncate text-[15px] font-medium">
                  <span className="sr-only">
                    {fmtDate(c.startDate)} – {fmtDate(c.endDate)}
                  </span>
                  <span aria-hidden="true">{range}</span>
                </p>
                <p className="mt-1 text-xs text-white/60">
                  {vi ? 'Ngày bắt đầu → kết thúc' : 'Start → end'}
                </p>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-4">
              <div className="grid size-12 shrink-0 place-items-center rounded-xl border border-gray-700 text-white/60">
                <MapPin size={22} />
              </div>
              <div>
                <p className="text-[15px] font-semibold">{c.location}</p>
                <p className="mt-1 text-xs text-white/60">
                  {teamLabel(c, lang)}
                </p>
              </div>
            </div>

            <section className="mt-6 overflow-hidden rounded-[14px] border border-gray-700 bg-[#1d1e22]">
              <h2 className="border-b border-gray-700 bg-[#282a30] px-5 py-2.5 text-xs leading-[18px] font-medium text-white/85">
                {vi ? 'Đăng ký' : 'Registration'}
              </h2>
              <div className="px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-500/10 text-emerald-400">
                    <Clock size={16} />
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold first-letter:uppercase">
                      {left ||
                        (status === 'Open' || status === 'Upcoming'
                          ? filterLabel('status', status, lang)
                          : vi
                            ? 'Đã đóng đăng ký'
                            : 'Registration closed')}
                    </p>
                    <p className="text-[11px] text-white/65">
                      {c.deadline &&
                        (vi ? 'Hạn đăng ký ' : 'Apply by ') +
                          fmtDate(c.deadline)}
                      {c.applicants != null &&
                        `${c.deadline ? ' · ' : ''}${t('applicants')} ${c.applicants}`}
                    </p>
                  </div>
                </div>
                {source && (
                  <div className="mt-3 flex flex-wrap gap-2 text-center text-[11px] font-semibold">
                    <a
                      className="grid min-h-9 min-w-24 flex-1 place-items-center rounded-[10px] bg-zinc-100 p-1 text-black hover:bg-white"
                      href={source}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t('applyOnHustly')}
                    </a>
                    <button
                      className="min-h-9 min-w-24 flex-1 rounded-[10px] border border-gray-700 bg-[#15161a] hover:bg-white/5"
                      onClick={copySource}
                      aria-live="polite"
                    >
                      {copyText}
                    </button>
                  </div>
                )}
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
              </div>
            </section>

            <section className="mt-6">
              <h2 className="mb-4 border-b border-gray-700 pb-4 text-sm font-semibold text-white/60">
                {t('about')}
              </h2>
              <CompetitionTags c={c} />
              <p className="mt-5 text-sm leading-relaxed text-white/80">
                {c.description ||
                  (vi
                    ? `${c.title} do ${c.organizer} tổ chức từ ${fmtDate(c.startDate)} đến ${fmtDate(c.endDate)}.`
                    : `${c.title} is organised by ${c.organizer} from ${fmtDate(c.startDate)} to ${fmtDate(c.endDate)}.`)}
              </p>
            </section>
            {c.rounds.length > 0 && (
              <section className="mt-6">
                <h2 className="mb-4 border-b border-gray-700 pb-4 text-sm font-semibold text-white/60">
                  {t('rounds')}
                </h2>
                <ol className="space-y-3 text-sm">
                  {c.rounds.map((r) => (
                    <li key={r.name}>
                      <h3 className="font-semibold">
                        {fmtDate(r.date)} · {r.name}
                      </h3>
                      <p className="text-white/75">{r.text}</p>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {c.prizes.length > 0 && (
              <section className="mt-6">
                <h2 className="mb-4 border-b border-gray-700 pb-4 text-sm font-semibold text-white/60">
                  {t('prizes')}
                </h2>
                <ul className="space-y-2 text-sm text-white/80">
                  {c.prizes.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </section>
            )}
            {alumni.length > 0 && (
              <section className="mt-6">
                <h2 className="mb-3 text-xl font-bold">
                  {lang === 'vi'
                    ? 'Người đã đạt thành tích ở cuộc thi này'
                    : 'People with results in this competition'}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {alumni.map(({ p, a }) => (
                    <Link
                      key={p.handle + '/' + a.year}
                      to={`/u/${p.handle}?tab=achievements`}
                      className="card flex min-w-0 items-center gap-3 p-3 hover:border-white/25"
                    >
                      <Avatar name={p.name} />
                      <div>
                        <p className="font-semibold">
                          {p.name}{' '}
                          <span className="text-xs text-white/60">demo</span>
                        </p>
                        <p className="text-sm text-white/60">
                          {lang === 'vi' ? RESULT_VI[a.result] : a.result} ·{' '}
                          {a.year}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          <NotFound />
        )}
      </div>
    </dialog>
  );
}
