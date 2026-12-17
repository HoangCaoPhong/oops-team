import { NavLink, Outlet, Link } from 'react-router-dom';
import { UsersRound } from 'lucide-react';
import Logo from './Logo';
import Avatar from './Avatar';
import Footer from './Footer';
import { actions, useMemoryOnly, useStore } from '../lib/store';
import { useT } from '../lib/i18n';

export default function Layout() {
  const { t, lang } = useT();
  const meName = useStore((s) => s.me.name);
  const memoryOnly = useMemoryOnly();

  const link = ({ isActive }: { isActive: boolean }) =>
    `px-2 py-2 text-sm sm:px-3 sm:text-[15px] whitespace-nowrap border-b-2 transition ${isActive ? 'border-white text-white' : 'border-transparent text-white/70 hover:text-white'}`;

  return (
    <div className="hero-glow min-h-screen">
      <header>
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-6">
          <Logo />
          <nav
            aria-label={lang === 'vi' ? 'Điều hướng chính' : 'Main navigation'}
            className="order-last flex w-full justify-start sm:justify-center sm:gap-1 overflow-x-auto [scrollbar-width:none] md:order-none md:mx-auto md:w-auto md:gap-2"
          >
            <NavLink to="/" end className={link}>
              {t('home')}
            </NavLink>
            <NavLink to="/projects" className={link}>
              {t('projects')}
            </NavLink>
            <NavLink to="/leaderboard" className={link}>
              {t('people')}
            </NavLink>
            <NavLink to="/your-activities" className={link}>
              {t('activities')}
            </NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <Link
              to="/leaderboard"
              className="btn-white hidden items-center gap-2 px-4 py-2 text-sm lg:flex"
            >
              <UsersRound size={16} />{' '}
              {lang === 'vi' ? 'Tìm đồng đội' : 'Find teammates'}
            </Link>
            <button
              onClick={() => actions.setLang(lang === 'vi' ? 'en' : 'vi')}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-xs font-bold hover:bg-white/20"
              aria-label={
                lang === 'vi' ? 'Switch to English' : 'Chuyển sang tiếng Việt'
              }
              title="Language / Ngôn ngữ"
            >
              {lang === 'vi' ? 'VI' : 'EN'}
            </button>
            <Link
              to="/me"
              aria-label={t('myProfile')}
              title={t('myProfile')}
              className="rounded-full ring-2 ring-transparent hover:ring-white/40"
            >
              <Avatar name={meName} size={36} />
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-6">
        {memoryOnly && (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-amber-400/10 p-3 text-sm text-amber-100"
          >
            {lang === 'vi'
              ? 'Không thể lưu vào trình duyệt. Thay đổi chỉ giữ trong tab này và sẽ mất khi tải lại.'
              : 'Browser storage unavailable. Changes in this tab will be lost on reload.'}
          </p>
        )}
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
