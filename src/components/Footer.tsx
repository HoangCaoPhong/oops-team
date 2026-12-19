import { Link } from 'react-router-dom';
import Logo from './Logo';
import { useT } from '../lib/i18n';
import { SNAPSHOT_DATE } from '../data';
import { fmtDate } from '../lib/format';

export default function Footer({ local = false }: { local?: boolean }) {
  const { t, lang } = useT();
  return (
    <footer className="border-t border-line bg-ink">
      <div className="mx-auto max-w-[1440px] px-4 pt-12 pb-8 text-sm text-white/65 sm:px-6">
        <div className="grid gap-8 pb-8 md:grid-cols-3">
          <div className="space-y-4">
            <Logo local={local} />
            <p>{t('footerLine')}</p>
          </div>
          <div className="space-y-4">
            <h2 className="text-lg font-medium text-white">{t('contactUs')}</h2>
            <p>hustly.space@gmail.com</p>
            <p>(+84) 92 947 7032</p>
            <p>
              Hai Bà Trưng, Hà Nội, {lang === 'vi' ? 'Việt Nam' : 'Vietnam'}
            </p>
          </div>
          <div className="flex flex-col gap-2 text-base text-white">
            <Link to="/">{t('home')}</Link>
            <Link to="/projects">{t('projects')}</Link>
            <Link to="/leaderboard">{t('people')}</Link>
            <Link to="/study">{t('study')}</Link>
            <Link to="/your-activities">{t('activities')}</Link>
            <Link to="/about">{t('aboutPage')}</Link>
            <Link to="/b2b">B2B</Link>
          </div>
        </div>
        <div className="flex flex-wrap justify-between gap-4 border-t border-line pt-7">
          <span>
            {lang === 'vi'
              ? 'OOPS! · Cuộc thi, hồ sơ và điểm O-Rank dùng để minh hoạ'
              : 'OOPS! · Sample competitions, profiles and O-Rank scores'}{' '}
            · {fmtDate(SNAPSHOT_DATE)}
          </span>
          <a
            className="hover:underline"
            href="https://www.hustlyspace.com/"
            rel="noreferrer"
          >
            hustly.space ↗
          </a>
        </div>
      </div>
    </footer>
  );
}
