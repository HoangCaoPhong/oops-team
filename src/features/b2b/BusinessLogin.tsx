import { Building2, School } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { HUSTLY_LOGIN_URL } from '../../lib/hustly';
import { useT } from '../../lib/i18n';
import { findPlan, type OrgKind } from '../b2b-plans/orgPlans';
import { readDemoSession, writeDemoSession } from './demoSession';
import {
  billingLabel,
  formatVnd,
  planNames,
  planOrg,
} from './planPresentation';

const icons = { business: Building2, organizer: School };
const orgKinds = ['business', 'organizer'] as const;

export default function BusinessLogin() {
  const vi = useT().lang === 'vi';
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [failed, setFailed] = useState(false);
  const plan = findPlan(params.get('plan'));
  const kind = plan ? planOrg(plan) : null;
  const options = kind ? [kind] : orgKinds;

  function signIn(account: OrgKind) {
    if (!writeDemoSession(account)) {
      setFailed(true);
      return;
    }
    navigate(plan ? '/b2b?plan=' + plan.id : '/b2b', { replace: true });
  }

  return (
    <div className="mx-auto max-w-xl space-y-5 py-9 sm:py-14">
      <Link
        to="/b2b"
        className="inline-flex min-h-10 items-center text-sm font-medium text-brand hover:underline"
      >
        {vi ? '← Xem các gói B2B' : '← View B2B plans'}
      </Link>
      <div className="card space-y-4 p-5 sm:p-7">
        <h1 className="text-2xl font-semibold sm:text-3xl">
          {vi ? 'Đăng nhập B2B' : 'B2B sign-in'}
        </h1>
        <p className="text-white/75">
          {vi
            ? 'Dùng tài khoản demo để thử lưu gói B2B trên trình duyệt này. Bạn không cần nhập mật khẩu.'
            : 'Use a demo account to try saving a B2B plan in this browser. No password is needed.'}
        </p>
        {plan && kind && (
          <p className="rounded-xl bg-panel-2 p-3 text-sm">
            <span className="text-white/75">
              {vi ? 'Gói đã chọn' : 'Selected plan'} ·{' '}
            </span>
            {planNames[kind]} · {formatVnd(plan.priceVnd, vi)}/
            {billingLabel(plan, vi)}
          </p>
        )}
        <div className="grid gap-2">
          {options.map((account) => {
            const Icon = icons[account];
            return (
              <button
                key={account}
                type="button"
                className="btn-white flex min-h-11 items-center gap-3 px-4 text-left text-sm"
                onClick={() => signIn(account)}
              >
                <Icon size={17} aria-hidden />
                {vi ? 'Dùng demo' : 'Use demo'} {planNames[account]}
              </button>
            );
          })}
        </div>
        {failed && (
          <p role="alert" className="text-sm text-amber-200">
            {vi
              ? 'Trình duyệt không cho lưu phiên demo.'
              : 'This browser cannot save the demo session.'}
          </p>
        )}
        {readDemoSession() && (
          <Link to="/b2b" className="block text-sm text-brand hover:underline">
            {vi
              ? 'Quay lại phiên demo hiện tại'
              : 'Return to your current demo session'}
          </Link>
        )}
        <a
          href={HUSTLY_LOGIN_URL}
          rel="noreferrer"
          className="block border-t border-line pt-4 text-sm font-medium text-brand hover:underline"
        >
          {vi ? 'Đăng nhập trên Hustly Space ↗' : 'Sign in on Hustly Space ↗'}
        </a>
      </div>
    </div>
  );
}
