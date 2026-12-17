import { Link } from 'react-router-dom';
import Logo from './Logo';
import { useT } from '../lib/i18n';
import { SNAPSHOT_DATE } from '../data';

export default function Footer() {
  const { t, lang } = useT();
  return (
    <footer className="border-t border-white/10 bg-black/30">
      <div className="mx-auto grid max-w-[1440px] gap-8 px-6 py-10 md:grid-cols-3">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm text-white/60">{t('footerLine')}</p>
        </div>
        <div className="space-y-1 text-sm text-white/70">
          <h2 className="mb-2 font-semibold text-white">
            {lang === 'vi' ? 'Nguồn cuộc thi' : 'Competition source'}
          </h2>
          <a
            href="https://www.hustlyspace.com/"
            target="_blank"
            rel="noreferrer"
            className="text-blue-300 hover:underline"
          >
            hustlyspace.com ↗
          </a>
        </div>
        <div className="flex flex-col gap-1 text-sm text-white/70">
          <Link to="/" className="hover:text-white">
            {t('home')}
          </Link>
          <Link to="/projects" className="hover:text-white">
            {t('projects')}
          </Link>
          <Link to="/leaderboard" className="hover:text-white">
            {t('people')}
          </Link>
          <Link to="/your-activities" className="hover:text-white">
            {t('activities')}
          </Link>
        </div>
      </div>
      <p className="px-6 pb-6 text-center text-xs text-white/60">
        {lang === 'vi'
          ? `OOPS! · HACK@HUSTLY. Dữ liệu cuộc thi lấy từ hustlyspace.com ngày ${SNAPSHOT_DATE.split('-').reverse().join('/')}. Hồ sơ và điểm HCORE dùng để minh hoạ.`
          : `OOPS! · HACK@HUSTLY. Competition data from hustlyspace.com on ${SNAPSHOT_DATE}. Profiles and HCORE scores are for demonstration.`}
      </p>
    </footer>
  );
}
