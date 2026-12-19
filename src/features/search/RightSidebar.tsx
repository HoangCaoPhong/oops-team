import { ArrowRight, UsersRound } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { competitions } from '../../data';
import {
  deadlineRows,
  registrationDay,
  canCountDown,
} from '../../../server/deadlines.mjs';
import { compactNumber, daysLeft, leftLabel } from '../../lib/format';
import { useT } from '../../lib/i18n';
import CompImage from '../../components/CompImage';
import ContestMap from '../contest-map/ContestMap';

function Listing({ deadlines = false }: { deadlines?: boolean }) {
  const { t, lang } = useT();
  const { search } = useLocation();
  const [expanded, setExpanded] = useState(false);
  const limit = deadlines ? 3 : 4;
  const list = deadlines
    ? competitions
        .filter(canCountDown)
        .sort((a, b) => registrationDay(a)!.localeCompare(registrationDay(b)!))
    : competitions.filter((c) => c.views > 0).sort((a, b) => b.views - a.views);
  return (
    <section className="card p-4">
      <h2 className="mb-4 text-sm font-bold">
        {deadlines ? '⏰ ' + t('deadlines') : '🔥 ' + t('trending')}
      </h2>
      <ul className={deadlines ? 'space-y-3' : 'space-y-4'}>
        {list.slice(0, expanded ? list.length : limit).map((c) => {
          const day = registrationDay(c);
          const d = daysLeft(day);
          return (
            <li key={c.id}>
              <Link
                to={{ pathname: '/c/' + c.id, search }}
                state={{ search }}
                title={c.title}
                className="flex items-center gap-3 rounded-lg hover:bg-white/5"
              >
                <CompImage item={c} className="size-11 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs leading-[18px] font-semibold">
                    {c.title}
                  </p>
                  {deadlines ? (
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-white/65">
                      <span>{deadlineRows(c, lang)[0].join(' · ')}</span>
                      <span
                        className={
                          'shrink-0 rounded-full border px-2 py-px font-medium first-letter:uppercase ' +
                          (d !== null && d <= 7
                            ? 'border-amber-400/50 bg-amber-400/10 text-amber-300'
                            : 'border-green-500/50 bg-green-400/10 text-green-300')
                        }
                      >
                        <span aria-hidden="true">● </span>{' '}
                        {leftLabel(day, lang)}
                      </span>
                    </div>
                  ) : (
                    <p className="text-[11px] text-white/65">
                      {compactNumber(c.views)} {t('views')} &nbsp; • &nbsp;
                      {c.teamMatching} {t('inMatching')}
                    </p>
                  )}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {!list.length && (
        <p className="text-xs text-white/70">
          {lang === 'vi'
            ? 'Chưa có hạn đăng ký hoặc dự thi sắp tới.'
            : 'No upcoming registration or entry deadlines.'}
        </p>
      )}
      {list.length > limit ? (
        <button
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          className="mt-3 text-[11px] font-medium text-brand hover:underline"
        >
          {expanded
            ? lang === 'vi'
              ? 'Thu gọn ↑'
              : 'Show less ↑'
            : t('seeMore')}
        </button>
      ) : (
        <a
          href="https://www.hustlyspace.com/"
          rel="noreferrer"
          className="mt-3 inline-block text-[11px] font-medium text-brand hover:underline"
        >
          {t('seeMore')}
        </a>
      )}
    </section>
  );
}

export default function RightSidebar() {
  const { lang, t } = useT();
  return (
    <aside
      aria-label={lang === 'vi' ? 'Khám phá cuộc thi' : 'Discover competitions'}
      className="space-y-4"
    >
      <Listing />
      <Listing deadlines />
      <section className="card overflow-hidden">
        <div className="aspect-video bg-linear-to-br from-[#1b2231] to-[#101217]">
          {import.meta.env.VITE_ROUTER !== 'memory' && (
            <img
              src="https://www.hustlyspace.com/images/tips.jpg"
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.hidden = true;
              }}
              className="size-full object-cover"
            />
          )}
        </div>
        <div className="space-y-2 p-4">
          <h2 className="text-sm font-bold">
            {lang === 'vi' ? 'Bí kíp chinh phục Hackathon' : 'Hackathon tips'}
          </h2>
          <p className="text-xs text-white/75">
            {lang === 'vi'
              ? 'Khám phá kinh nghiệm chuẩn bị và làm việc nhóm khi tham gia hackathon.'
              : 'Discover how to prepare for a hackathon and work as a team.'}
          </p>
          <a
            href="https://www.hustlyspace.com/"
            rel="noreferrer"
            className="text-xs text-brand"
          >
            {t('seeMore')}
          </a>
        </div>
      </section>
      <section className="card space-y-3 p-4">
        <h2 className="text-sm font-bold">
          🔗 {lang === 'vi' ? 'Liên kết nhanh' : 'Quick links'}
        </h2>
        <p className="text-xs text-white/60">
          {lang === 'vi'
            ? 'Chưa có liên kết nhanh nào.'
            : 'No quick links yet.'}
        </p>
        <a
          href="https://www.hustlyspace.com/"
          rel="noreferrer"
          className="text-[11px] font-medium text-brand hover:underline"
        >
          {t('seeMore')}
        </a>
      </section>
      <section className="card space-y-2 p-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <UsersRound size={19} className="text-blue-300" />
          {lang === 'vi' ? 'Tìm đồng đội' : 'Find teammates'}
        </h2>
        <p className="text-sm text-white/70">
          {lang === 'vi'
            ? 'Tìm theo kỹ năng, trường hoặc cuộc thi đã tham gia.'
            : 'Search by skill, school or past competition.'}
        </p>
        <Link
          to="/leaderboard/people"
          className="inline-flex items-center gap-1 py-2 text-sm text-blue-300 hover:underline"
        >
          {lang === 'vi' ? 'Khám phá hồ sơ' : 'Explore profiles'}{' '}
          <ArrowRight size={16} />
        </Link>
      </section>
      <ContestMap />
    </aside>
  );
}
