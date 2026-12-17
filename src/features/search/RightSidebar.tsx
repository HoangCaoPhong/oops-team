import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, UsersRound } from 'lucide-react';
import { competitions } from '../../data';
import {
  compactNumber,
  daysLeft,
  fmtDate,
  leftLabel,
  statusAt,
} from '../../lib/format';
import { useT } from '../../lib/i18n';
import CompImage from '../../components/CompImage';

export default function RightSidebar() {
  const { t, lang } = useT();
  const { search } = useLocation();
  const trending = [...competitions]
    .filter((c) => c.views > 0)
    .sort((a, b) => b.views - a.views)
    .slice(0, 4);
  const deadlines = competitions
    .filter((c) => statusAt(c) === 'Open' && !!c.deadline)
    .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''))
    .slice(0, 4);
  return (
    <aside className="space-y-5">
      <section className="card p-4">
        <h2 className="mb-3 text-lg font-semibold">🔥 {t('trending')}</h2>
        <ul className="space-y-3">
          {trending.map((c) => (
            <li key={c.id}>
              <Link
                state={{ search }}
                to={`/c/${c.id}`}
                className="flex items-center gap-3 rounded-lg p-1 hover:bg-white/5"
              >
                <CompImage item={c} className="h-11 w-11 shrink-0 rounded-lg" />
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-semibold">
                    {c.title}
                  </p>
                  <p className="text-xs text-white/55">
                    {compactNumber(c.views)} {t('views')} • {c.teamMatching}{' '}
                    {t('inMatching')}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {deadlines.length > 0 && (
        <section className="card p-4">
          <h2 className="mb-3 text-lg font-semibold">⏰ {t('deadlines')}</h2>
          <ul className="space-y-3">
            {deadlines.map((c) => {
              const d = daysLeft(c.deadline) ?? 99;
              return (
                <li key={c.id}>
                  <Link
                    state={{ search }}
                    to={`/c/${c.id}`}
                    className="flex items-center gap-3 rounded-lg p-1 hover:bg-white/5"
                  >
                    <CompImage
                      item={c}
                      className="h-11 w-11 shrink-0 rounded-lg"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold">
                        {c.title}
                      </p>
                      <p className="text-xs text-white/55">
                        {t('closes')} {fmtDate(c.deadline)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${d <= 7 ? 'border-amber-500/50 text-amber-300' : 'border-emerald-500/50 text-emerald-400'}`}
                    >
                      {leftLabel(c.deadline, lang)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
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
          to="/leaderboard"
          className="inline-flex items-center gap-1 py-2 text-sm text-blue-300 hover:underline"
        >
          {lang === 'vi' ? 'Khám phá hồ sơ' : 'Explore profiles'}{' '}
          <ArrowRight size={16} />
        </Link>
      </section>
    </aside>
  );
}
