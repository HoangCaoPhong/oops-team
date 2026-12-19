import { Link, NavLink, Outlet, useLocation, useMatch } from 'react-router-dom';
import { FolderPlus, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Logo from './Logo';
import Footer from './Footer';
import ThemePicker from '../features/theme/ThemePicker';
import Avatar from './Avatar';
import { useMemoryOnly, useStore } from '../lib/store';
import { useT } from '../lib/i18n';
import { HUSTLY_LOGIN_URL } from '../lib/hustly';

export default function Layout() {
  const { t, lang, toggle } = useT();
  const [temporaryTheme, setTemporaryTheme] = useState(false);
  const meName = useStore((s) => s.me.name);
  const memoryOnly = useMemoryOnly();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const hub = useMatch('/b2b/*');
  const enterprise = useMatch('/enterprise');
  const organizer = useMatch('/organizer');
  const productDemo = Boolean(enterprise || organizer);
  const business = Boolean(hub || productDemo);
  const menu = useRef<HTMLButtonElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  useEffect(() => {
    if (!open) return;
    const nav = document.getElementById('site-nav');
    if (!nav) return;
    nav.scrollTop = 0;
    if (!nav.contains(document.activeElement))
      nav.querySelector('a')?.focus({ preventScroll: true });
    const observer = new ResizeObserver(() => {
      nav.querySelector(':focus-visible')?.scrollIntoView({ block: 'nearest' });
    });
    observer.observe(nav);

    // The desktop copies of the actions are still part of the open menu.
    const dismissOutside = (event: Event) => {
      if (
        event.target instanceof Element &&
        !event.target.closest(
          '#site-nav, #theme-warning, [aria-controls="site-nav"], [data-nav-action]',
        )
      )
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      setOpen(false);
      if (nav.contains(document.activeElement)) menu.current?.focus();
    };
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    document.addEventListener('keydown', escape);
    return () => {
      observer.disconnect();
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('focusin', dismissOutside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  const langButton = (
    <button
      type="button"
      data-nav-action="language"
      onClick={toggle}
      aria-label={
        lang === 'vi' ? 'Switch to English' : 'Chuyển sang tiếng Việt'
      }
      className="grid size-8 place-items-center rounded-full border border-white/10 bg-[#20232b] text-xs font-semibold text-white/80"
    >
      {lang.toUpperCase()}
    </button>
  );
  const create = !business && (
    <a
      data-nav-action="create"
      href={HUSTLY_LOGIN_URL}
      rel="noreferrer"
      className="btn-white inline-flex h-9 items-center justify-center gap-5 pr-7 pl-4 !text-[13px] max-sm:gap-2 max-sm:pr-4 lg:max-xl:gap-2 lg:max-xl:pr-4"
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
        onBlur={(e) => {
          const next = e.relatedTarget;
          const action = e.target.dataset.navAction;
          // Crossing lg hides the focused action and reveals its other copy.
          if (open && action && !next && !e.target.getClientRects().length) {
            const copies = e.currentTarget.querySelectorAll<HTMLElement>(
              `[data-nav-action="${action}"]`,
            );
            for (const copy of copies) if (copy !== e.target) copy.focus();
          }
        }}
        className={
          'sticky top-0 z-20 ' +
          (open ? 'menu-open ' : '') +
          (scrolled || open
            ? 'bg-ink/95 backdrop-blur-md shadow-[0_1px_0_#ffffff15]'
            : '')
        }
      >
        <div className="mx-auto flex h-[var(--bar-height,4rem)] max-w-[1440px] items-center justify-between px-3 min-[375px]:px-4 sm:px-6 lg:relative">
          <div className="flex items-center gap-1 sm:gap-4">
            <div onClick={() => setOpen(false)}>
              <Logo local={business} />
            </div>
            <ThemePicker
              lang={lang}
              temporary={temporaryTheme}
              onTemporaryChange={setTemporaryTheme}
            />
          </div>
          <nav
            id="site-nav"
            onClick={() => setOpen(false)}
            aria-label={lang === 'vi' ? 'Điều hướng chính' : 'Main navigation'}
            className={`absolute top-full left-0 max-h-[calc(100dvh-var(--bar-height,4rem))] w-full grid-cols-1 gap-3 overflow-y-auto scroll-py-1.5 [@media(height<25rem)]:grid-cols-2 [@media(height<25rem)]:gap-y-2 bg-ink px-5 pt-1.5 pb-5 text-sm text-white/70 ${open ? 'grid' : 'hidden'} lg:static lg:flex lg:max-h-none lg:w-auto lg:flex-row lg:gap-2 lg:overflow-visible lg:max-xl:text-[13px] xl:gap-6 lg:bg-transparent lg:p-0`}
          >
            <Link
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
              to="/study"
              className="nav-item"
              aria-current={
                pathname === '/study' || pathname.startsWith('/study/')
                  ? 'page'
                  : undefined
              }
            >
              {t('study')}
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
            <NavLink to="/about" className="nav-item">
              {t('aboutPage')}
            </NavLink>
            <div className="col-span-full flex flex-col gap-3 [@media(height<25rem)]:flex-row [@media(height<25rem)]:flex-wrap lg:contents">
              <NavLink to="/b2b" className="nav-item">
                {t('upgrade')}
              </NavLink>
              {business && (
                <>
                  <NavLink to="/enterprise" className="nav-item">
                    {t('enterprise')}
                  </NavLink>
                  <NavLink to="/organizer" className="nav-item">
                    {t('organizers')}
                  </NavLink>
                </>
              )}
              <div className="flex gap-3 lg:hidden">
                {create}
                {langButton}
              </div>
            </div>
          </nav>
          <div className="flex items-center gap-1 min-[375px]:gap-2">
            <div className="hidden items-center gap-2 lg:flex">
              {create}
              {langButton}
            </div>
            {!business && (
              <a
                className="flex min-h-9 items-center text-sm font-medium hover:underline sm:px-4 sm:whitespace-nowrap lg:max-xl:px-2"
                href={HUSTLY_LOGIN_URL}
                rel="noreferrer"
              >
                {t('login')}
              </a>
            )}
            {!business && (
              <Link
                to="/me"
                onClick={() => setOpen(false)}
                aria-label={t('myProfile')}
                title={t('myProfile')}
                className="rounded-full"
              >
                <Avatar name={meName} size={36} />
              </Link>
            )}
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
        {temporaryTheme && (
          <p
            id="theme-warning"
            role="alert"
            className="bg-ink px-4 py-2 text-center text-sm text-amber-200 max-lg:[@media(height<10.5rem)]:py-1"
          >
            {lang === 'vi'
              ? 'Không lưu được giao diện. Lựa chọn chỉ áp dụng trong tab này đến khi tải lại.'
              : 'Theme could not be saved. It only applies in this tab until you reload.'}
          </p>
        )}
      </header>
      <main className="mx-auto max-w-[1440px] px-4 pb-10 sm:px-6">
        {memoryOnly && !business && (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-amber-400/10 p-3 text-sm text-amber-100"
          >
            {lang === 'vi'
              ? 'Không thể lưu vào trình duyệt. Thay đổi chỉ giữ trong tab này và sẽ mất khi tải lại.'
              : 'Browser storage unavailable. Changes in this tab will be lost on reload.'}
          </p>
        )}
        {productDemo && (
          <p className="mx-auto mt-4 max-w-5xl rounded-xl border border-line bg-panel px-4 py-3 text-sm leading-6 text-white/80">
            {lang === 'vi'
              ? 'Enterprise và Organizer có hai phiên mô phỏng độc lập. Rời trang sẽ xóa phiên. Giá chỉ là dự kiến. Không tạo tài khoản, gửi thông tin hay thu tiền.'
              : 'Enterprise and Organizer use separate demo sessions. Leaving the page clears the session. Prices are estimates. The demo never creates accounts, sends messages or charges you.'}
          </p>
        )}
        <Outlet />
      </main>
      <Footer local={business} compact={productDemo} />
    </div>
  );
}
