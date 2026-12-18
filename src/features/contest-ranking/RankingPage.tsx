import { NavLink, Outlet } from 'react-router-dom';
import { useT } from '../../lib/i18n';

export default function RankingPage() {
  const { lang } = useT();
  const vi = lang === 'vi';

  return (
    <div className="mx-auto max-w-5xl pt-5">
      <nav
        aria-label={vi ? 'Loại bảng xếp hạng' : 'Leaderboard type'}
        className="flex flex-wrap gap-1 border-b border-white/15"
      >
        <NavLink
          end
          to="/leaderboard"
          className="nav-item px-4 text-sm text-white/70"
        >
          {vi ? 'Người thi' : 'Competitors'}
        </NavLink>
        <NavLink
          end
          to="/leaderboard/contests"
          className="nav-item px-4 text-sm text-white/70"
        >
          {vi ? 'Cuộc thi' : 'Competitions'}
        </NavLink>
      </nav>
      <Outlet />
    </div>
  );
}
