import { Link, Outlet, useMatch } from 'react-router-dom';
import { useT } from '../../lib/i18n';

export default function RankingPage() {
  const { lang } = useT();
  const vi = lang === 'vi';
  const onPeopleTab = Boolean(useMatch('/leaderboard/people'));

  return (
    <div className="mx-auto max-w-5xl pt-5">
      <nav
        aria-label={vi ? 'Loại bảng xếp hạng' : 'Leaderboard type'}
        className="flex flex-wrap gap-1 border-b border-white/15"
      >
        <Link
          to="/leaderboard"
          aria-current={onPeopleTab ? undefined : 'page'}
          className="nav-item px-4 text-sm text-white/70"
        >
          {vi ? 'Cuộc thi' : 'Competitions'}
        </Link>
        <Link
          to="/leaderboard/people"
          aria-current={onPeopleTab ? 'page' : undefined}
          className="nav-item px-4 text-sm text-white/70"
        >
          {vi ? 'Người thi' : 'Competitors'}
        </Link>
      </nav>
      <Outlet />
    </div>
  );
}
