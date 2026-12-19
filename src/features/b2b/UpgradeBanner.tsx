import { ArrowRight, Building2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useT } from '../../lib/i18n';
import { plansFor } from '../b2b-plans/orgPlans';
import { formatVnd, planNames } from './planPresentation';

export default function UpgradeBanner() {
  const vi = useT().lang === 'vi';
  const monthly = plansFor('organizer').find(
    (plan) => plan.period === 'month',
  )!;
  return (
    <section
      aria-labelledby="b2b-upgrade-title"
      className="card mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 border-sky-400/25 px-4 py-3 sm:px-5"
    >
      <span className="hidden size-11 shrink-0 place-items-center rounded-xl bg-sky-400/15 text-sky-300 sm:grid">
        <Building2 size={22} aria-hidden />
      </span>
      <div className="min-w-0 flex-1 basis-60">
        <h2 id="b2b-upgrade-title" className="font-semibold">
          {vi
            ? 'Nâng cấp cho doanh nghiệp và ban tổ chức'
            : 'Upgrade for companies and organizers'}
        </h2>
        <p className="mt-0.5 text-sm text-white/75">
          {planNames.business} · {planNames.organizer} ·{' '}
          {vi ? 'Dự kiến từ' : 'Estimated from'}{' '}
          {formatVnd(monthly.priceVnd, vi)}/{vi ? 'tháng' : 'month'}
        </p>
      </div>
      <Link
        to="/b2b"
        className="btn-white inline-flex min-h-10 items-center gap-2 px-4 text-sm"
      >
        {vi ? 'Xem gói B2B' : 'Explore B2B plans'}
        <ArrowRight size={16} aria-hidden />
      </Link>
    </section>
  );
}
