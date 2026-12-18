import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { FolderPlus, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Logo from './Logo';
import Footer from './Footer';
import Avatar from './Avatar';
import { useMemoryOnly, useStore } from '../lib/store';
import { useT } from '../lib/i18n';

export default function Layout() {
  const { t, lang, toggle } = useT();
  const meName = useStore((s) => s.me.name);
  const memoryOnly = useMemoryOnly();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const menu = useRef<HTMLButtonElement>(null);
  const firstLink = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (open) firstLink.current?.focus();
  }, [open]);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  const langButton = (
    <button
      type="button"
      onClick={toggle}
      aria-label={
        lang === 'vi' ? 'Switch to English' : 'Chuyển sang tiếng Việt'
      }
      className="grid size-8 place-items-center rounded-full border border-white/10 bg-[#20232b] text-xs font-semibold text-white/80"
    >
      {lang.toUpperCase()}
    </button>
  );
  const create = (
    <a
      href="https://www.hustlyspace.com/auth/login"
      rel="noreferrer"
      className="btn-white inline-flex h-9 items-center justify-center gap-5 pr-7 pl-4 !text-[13px]"
    >
      <FolderPlus size={14} />
      {t('createProject')}
    </a>
  );
  return (
    <div
      className={
        pathname === '/projects'
          ? 'min-h-screen bg-[#141619]'
          : 'hero-glow min-h-screen'
      }
    >
      <header
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) {
            setOpen(false);
            menu.current?.focus();
          }
        }}
        className={
          'sticky top-0 z-20 ' +
          (scrolled || open
            ? 'bg-ink/95 backdrop-blur-md shadow-[0_1px_0_#ffffff15]'
            : '')
        }
      >
        <div className="relative mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6">
          <div onClick={() => setOpen(false)}>
            <Logo />
          </div>
          <nav
            id="site-nav"
            onBlur={(e) => {
              if (
                e.relatedTarget &&
                e.relatedTarget !== menu.current &&
                !e.currentTarget.contains(e.relatedTarget)
              )
                setOpen(false);
            }}
            onClick={() => setOpen(false)}
            aria-label={lang === 'vi' ? 'Điều hướng chính' : 'Main navigation'}
            className={`absolute top-full left-0 max-h-[calc(100dvh-4rem)] w-full grid-cols-1 gap-3 overflow-y-auto scroll-py-1.5 [@media(height<22.25rem)]:grid-cols-2 bg-ink px-5 pt-1.5 pb-5 text-sm text-white/70 ${open ? 'grid' : 'hidden'} lg:static lg:flex lg:max-h-none lg:w-auto lg:flex-row lg:gap-5 lg:overflow-visible lg:bg-transparent lg:p-0 xl:absolute xl:top-1/2 xl:left-1/2 xl:-translate-x-1/2 xl:-translate-y-1/2 xl:gap-10`}
          >
            <Link
              ref={firstLink}
              to="/"
              className="nav-item"
              aria-current={
                pathname === '/' || pathname.startsWith('/c/')
                  ? 'page'
                  : undefined
              }
            >
              {t('home')}
            </Link>
            <Link
              to="/projects"
              className="nav-item"
              aria-current={pathname === '/projects' ? 'page' : undefined}
            >
              {t('projects')}
            </Link>
            <Link
              to="/leaderboard"
              className="nav-item"
              aria-current={
                pathname === '/leaderboard' ||
                pathname.startsWith('/leaderboard/')
                  ? 'page'
                  : undefined
              }
            >
              {t('people')}
            </Link>
            <Link
              to="/your-activities"
              className="nav-item"
              aria-current={
                pathname === '/your-activities' ? 'page' : undefined
              }
            >
              {t('activities')}
            </Link>
            <NavLink to="/about" className="nav-item max-[30rem]:col-span-full">
              {t('aboutPage')}
            </NavLink>
            <div className="flex gap-3 max-[30rem]:col-span-full lg:hidden">
              {create}
              {langButton}
            </div>
          </nav>
          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 lg:flex">
              {create}
              {langButton}
            </div>
            <a
              className="px-3 py-2 text-sm font-medium hover:underline sm:px-4"
              href="https://www.hustlyspace.com/auth/login"
              rel="noreferrer"
            >
              {t('login')}
            </a>
            <Link
              to="/me"
              onClick={() => setOpen(false)}
              aria-label={t('myProfile')}
              title={t('myProfile')}
              className="rounded-full"
            >
              <Avatar name={meName} size={36} />
            </Link>
            <button
              ref={menu}
              className="grid size-11 place-items-center lg:hidden"
              aria-expanded={open}
              aria-controls="site-nav"
              aria-label="Menu"
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 pb-10 sm:px-6">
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
