import { Link, useLocation, useParams } from 'react-router-dom';
import { ExternalLink, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import { byId } from '../../data';
import { people } from '../../data/people';
import { fmtDate, leftLabel, statusAt } from '../../lib/format';
import { filterLabel } from '../../lib/filters';
import { teamLabel } from '../../../server/mockOverview.mjs';
import { creditedResults, RESULT_VI, TIER_RULE } from '../../lib/hcore';
import { useStore } from '../../lib/store';
import { useT } from '../../lib/i18n';
import StatusBadge from '../../components/StatusBadge';
import TierBadge from '../../components/TierBadge';
import CompImage from '../../components/CompImage';
import Avatar from '../../components/Avatar';
import Footer from '../../components/Footer';
import NotFound from '../../pages/NotFound';

const MONTHS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];

export default function CompetitionDetail() {
  const { id = '' } = useParams();
  const { t, lang } = useT();
  const me = useStore((s) => s.me);
  const [copy, setCopy] = useState<'idle' | 'done' | 'manual'>('idle');
  const { state } = useLocation();
  const search =
    typeof state?.search === 'string' && state.search.startsWith('?')
      ? state.search
      : '';
  const c = byId.get(id);
  if (!c)
    return (
      <main className="hero-glow min-h-screen p-6">
        <NotFound />
      </main>
    );
  const vi = lang === 'vi';
  const audience = c.openTo
    .map((x) => filterLabel('openTo', x, lang))
    .join(' · ');
  const team = teamLabel(c, lang);
  const type = filterLabel('type', c.type, lang);
  const tier = TIER_RULE(c);
  const status = statusAt(c);
  const left = status === 'Open' ? leftLabel(c.deadline, lang) : null;
  const participants = [
    ...people,
    { name: me.name, handle: 'me', achievements: me.achievements },
  ];
  const alumni = participants.flatMap((p) =>
    creditedResults(p.achievements)
      .filter((a) => a.competitionId === c.id)
      .map((a) => ({ p, a })),
  );
  const sections = [
    ['about', t('about')],
    c.rounds.length ? ['rounds', t('rounds')] : null,
    c.prizes.length ? ['prizes', t('prizes')] : null,
    ['organizers', t('organizers')],
    alumni.length ? ['people', vi ? 'Hồ sơ' : 'Profiles'] : null,
  ].filter(Boolean) as [string, string][];

  return (
    <>
      <main className="min-h-screen bg-ink">
        <div className="relative h-56 overflow-hidden sm:h-72">
          <CompImage
            item={c}
            className="absolute inset-0 h-full w-full scale-110 blur-2xl brightness-50"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent to-ink" />
          <Link
            to={{ pathname: '/', search }}
            replace={!!search}
            className="absolute top-4 left-4 rounded-full bg-black/50 px-4 py-2 text-sm backdrop-blur hover:bg-black/70"
          >
            {search
              ? lang === 'vi'
                ? '← Quay lại kết quả'
                : '← Back to results'
              : t('back')}
          </Link>
        </div>

        <div className="mx-auto -mt-32 max-w-6xl px-4 pb-16 sm:px-6">
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end">
            <CompImage
              item={c}
              className="h-36 w-36 rounded-2xl border-4 border-ink shadow-xl"
            />
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={status} lang={lang} />
                <TierBadge tier={tier} />
                {left && (
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-sm text-emerald-400">
                    {left}
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-extrabold sm:text-4xl">{c.title}</h1>
              <p className="text-white/60">{c.organizer}</p>
            </div>
          </div>

          <nav className="mt-6 flex gap-5 overflow-x-auto border-b border-white/10 text-[15px]">
            {sections.map(([k, label]) => (
              <a
                key={k}
                href={`#${k}`}
                className="border-b-2 border-transparent pb-3 whitespace-nowrap text-white/70 hover:border-white hover:text-white"
              >
                {label}
              </a>
            ))}
          </nav>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
            <div className="space-y-8">
              <section id="about">
                <h2 className="mb-3 text-xl font-bold">{t('about')}</h2>
                <p className="leading-relaxed text-white/80">
                  {c.description ||
                    (lang === 'vi'
                      ? `${c.title} do ${c.organizer} tổ chức từ ${fmtDate(c.startDate)} đến ${fmtDate(c.endDate)}. Xem thể lệ đầy đủ trên Hustly.`
                      : `${c.title} is organised by ${c.organizer} from ${fmtDate(c.startDate)} to ${fmtDate(c.endDate)}. See the full rules on Hustly.`)}
                </p>
              </section>

              {c.rounds.length > 0 && (
                <section id="rounds">
                  <h2 className="mb-4 text-xl font-bold">{t('rounds')}</h2>
                  <ol className="space-y-4">
                    {c.rounds.map((r) => {
                      const [y, m, d] = r.date.split('-');
                      return (
                        <li key={r.name} className="flex gap-4">
                          <div className="w-16 shrink-0 rounded-xl bg-white/5 py-2 text-center">
                            <p className="text-xs text-white/50">
                              {MONTHS[Number(m) - 1]}
                            </p>
                            <p className="text-xl font-bold">{d}</p>
                            <p className="text-[11px] text-white/60">{y}</p>
                          </div>
                          <div>
                            <h3 className="font-semibold">{r.name}</h3>
                            <p className="text-white/70">{r.text}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              )}

              {c.prizes.length > 0 && (
                <section id="prizes">
                  <h2 className="mb-3 text-xl font-bold">{t('prizes')}</h2>
                  <ul className="space-y-2">
                    {c.prizes.map((p) => (
                      <li key={p} className="card p-3 text-white/85">
                        🏆 {p}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section id="organizers">
                <h2 className="mb-3 text-xl font-bold">{t('organizers')}</h2>
                <div className="card flex items-center gap-3 p-4">
                  <Avatar name={c.organizer} />
                  <div>
                    <p className="font-semibold">{c.organizer}</p>
                    <p className="text-sm text-white/55">{c.hostType}</p>
                  </div>
                </div>
              </section>

              {alumni.length > 0 && (
                <section id="people">
                  <h2 className="mb-3 text-xl font-bold">
                    {lang === 'vi'
                      ? 'Người đã đạt thành tích ở cuộc thi này'
                      : 'People with results in this competition'}
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {alumni.map(({ p, a }) => (
                      <Link
                        key={p.handle + a.year}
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

            <aside className="space-y-4">
              <div className="card space-y-3 p-5 text-[15px]">
                {[
                  [t('applicants'), c.applicants ?? '—'],
                  [t('teamSize'), team],
                  [
                    t('location'),
                    c.location === 'Others'
                      ? lang === 'vi'
                        ? 'Khác'
                        : 'Other'
                      : c.location,
                  ],
                  [t('openTo'), audience],
                  [t('type'), type],
                  [
                    lang === 'vi' ? 'Hạn đăng ký' : 'Apply by',
                    fmtDate(c.deadline),
                  ],
                ].map(([k, v]) => (
                  <div
                    key={String(k)}
                    className="flex justify-between gap-4 border-b border-white/5 pb-2 last:border-0"
                  >
                    <span className="shrink-0 text-white/60">{k}</span>
                    <span className="text-right">{v}</span>
                  </div>
                ))}
                <a
                  href={c.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-white flex items-center justify-center gap-2 py-2.5"
                >
                  {t('applyOnHustly')} <ExternalLink size={15} />
                </a>
              </div>
              <div className="card p-5 text-sm text-white/70">
                <p className="mb-3">
                  {vi
                    ? 'Chia sẻ trang cuộc thi gốc trên Hustly.'
                    : 'Share the original competition page on Hustly.'}
                </p>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(c.sourceUrl);
                      setCopy('done');
                    } catch {
                      setCopy('manual');
                    }
                  }}
                  className="btn-ghost flex w-full items-center justify-center gap-2 py-2"
                >
                  {copy === 'done' ? <Check size={15} /> : <Copy size={15} />}{' '}
                  {copy === 'done'
                    ? vi
                      ? 'Đã sao chép'
                      : 'Copied'
                    : vi
                      ? 'Sao chép link'
                      : 'Copy link'}
                </button>
                {copy === 'manual' && (
                  <label className="mt-3 block">
                    {vi
                      ? 'Chọn và sao chép đường dẫn'
                      : 'Select and copy this link'}
                    <input
                      className="input mt-2 w-full"
                      readOnly
                      value={c.sourceUrl}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                )}
              </div>
            </aside>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
