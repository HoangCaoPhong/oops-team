import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Building2, School, CalendarClock, Check } from 'lucide-react';
import { useT } from '../../lib/i18n';
import {
  browserStorage,
  chooseOrgPlan,
  findPlan,
  getOrgPlan,
  plansFor,
  type B2BPlan,
} from '../b2b-plans/orgPlans';
import Coordination from './Coordination';
import { demoOrgIds, readDemoSession, writeDemoSession } from './demoSession';
import {
  billingLabel,
  formatVnd,
  planNames,
  planOrg,
} from './planPresentation';

const orgKinds = ['business', 'organizer'] as const;
const budgetRow = 'flex flex-wrap items-baseline justify-between gap-x-3';
const icons = { business: Building2, organizer: School };
const benefits = {
  business: {
    vi: [
      'Tích xanh cho doanh nghiệp đã xác thực',
      'Tìm và lọc hồ sơ ứng viên đã đồng ý nhận liên hệ',
      'Gửi lời mời tuyển dụng riêng và tài trợ cuộc thi',
    ],
    en: [
      'Verification badge for verified companies',
      'Search and filter candidates who opted in to contact',
      'Send private recruiting invitations and sponsor competitions',
    ],
  },
  organizer: {
    vi: [
      'Tích xanh cho ban tổ chức đã xác thực, gồm CLB, hội và trường học',
      'Tăng hiển thị với thí sinh và doanh nghiệp tài trợ',
      'Kết nối cố vấn, giám khảo và chuyên gia',
    ],
    en: [
      'Verification badge for verified organizers, including clubs, associations and schools',
      'Increase visibility with contestants and potential sponsors',
      'Connect with mentors, judges and experts',
    ],
  },
};

export default function Business() {
  const { lang } = useT();
  const vi = lang === 'vi';
  const [period, setPeriod] = useState(12);
  const [params, setParams] = useSearchParams();
  const pending = findPlan(params.get('plan'));
  const [account, setAccount] = useState(readDemoSession);
  const [saved, setSaved] = useState(() =>
    account
      ? getOrgPlan(browserStorage(), account, demoOrgIds[account])?.plan.id
      : undefined,
  );
  const [feedback, setFeedback] = useState<
    'saved' | 'save-error' | 'logout-error'
  >();
  const money = (amount: number) => formatVnd(amount, vi);

  function savePlan(plan: B2BPlan) {
    if (!account || planOrg(plan) !== account) return;
    const result = chooseOrgPlan(
      browserStorage(),
      account,
      demoOrgIds[account],
      plan.id,
    );
    setFeedback(result.ok ? 'saved' : 'save-error');
    if (result.ok) {
      setSaved(result.plan.id);
      if (pending) setParams({}, { replace: true });
    }
  }

  function signOut() {
    if (!writeDemoSession(null)) {
      setFeedback('logout-error');
      return;
    }
    setAccount(null);
    setSaved(undefined);
    setFeedback(undefined);
    if (pending) setParams({}, { replace: true });
  }

  return (
    <div className="mx-auto max-w-5xl space-y-7 py-9 sm:py-14">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {vi ? 'Doanh nghiệp và ban tổ chức' : 'Companies and organizers'}
        </h1>
        <p className="mt-3 max-w-3xl text-white/75">
          {vi
            ? 'Xem quyền lợi và giá dự kiến của các gói B2B.'
            : 'Explore proposed B2B benefits and pricing.'}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          {account ? (
            <>
              <span className="rounded-md bg-brand/15 px-2 py-1 text-xs font-medium text-brand">
                Demo · {planNames[account]}
              </span>
              <button
                type="button"
                className="min-h-10 px-2 text-brand hover:underline"
                onClick={signOut}
              >
                {vi ? 'Đăng xuất demo' : 'Sign out of demo'}
              </button>
            </>
          ) : (
            <Link
              to="/b2b/login"
              className="btn-white inline-flex min-h-10 items-center px-4"
            >
              {vi ? 'Đăng nhập B2B' : 'B2B sign-in'}
            </Link>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-xl font-semibold" id="budget">
          {vi ? 'Dự trù ngân sách' : 'Budget estimate'}
        </h2>
        <div
          role="group"
          aria-labelledby="budget"
          className="flex gap-1 rounded-full border border-line bg-panel p-1"
        >
          {[3, 6, 12].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === period}
              onClick={() => setPeriod(n)}
              className={`min-h-10 px-3 ${n === period ? 'btn-white' : 'rounded-full text-sm hover:bg-white/10'}`}
            >
              {n} {vi ? 'tháng' : 'months'}
            </button>
          ))}
        </div>
      </div>
      {pending && pending.id !== saved && (
        <p className="rounded-xl border border-line bg-panel p-3 text-sm">
          {vi ? 'Gói đang xem' : 'Plan you are viewing'} ·{' '}
          {planNames[planOrg(pending)]} · {money(pending.priceVnd)}/
          {billingLabel(pending, vi)}
          {account === planOrg(pending) && (
            <span className="text-white/75">
              {' · '}
              {vi
                ? 'Bấm “Lưu gói demo” ở gói được tô sáng để lưu.'
                : 'Use “Save demo plan” on the highlighted plan to keep it.'}
            </span>
          )}
        </p>
      )}
      {feedback && (
        <p
          role={feedback === 'saved' ? 'status' : 'alert'}
          className="rounded-xl border border-line bg-panel p-3 text-sm"
        >
          {feedback === 'saved'
            ? vi
              ? 'Đã lưu lựa chọn demo trên trình duyệt này.'
              : 'Demo choice saved in this browser.'
            : feedback === 'save-error'
              ? vi
                ? 'Không lưu được gói demo. Vui lòng kiểm tra cài đặt lưu trữ của trình duyệt.'
                : 'Could not save the demo plan. Check your browser storage settings.'
              : vi
                ? 'Không đăng xuất được phiên demo.'
                : 'Could not sign out of the demo session.'}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {orgKinds.map((kind) => {
          const [monthly, prepaid] = plansFor(kind);
          const title = planNames[kind];
          const Icon = icons[kind];
          const regular = monthly.priceVnd * period;
          const term = prepaid.priceVnd * (period / prepaid.months);
          const comparable = period % prepaid.months === 0;
          const saving = regular - term;
          return (
            <section
              key={kind}
              aria-labelledby={kind + '-plan'}
              className="card flex flex-col gap-3 p-5 sm:p-7"
            >
              <Icon aria-hidden className="text-brand" />
              <h3 id={kind + '-plan'} className="text-xl font-semibold">
                {title}
              </h3>
              <ul className="flex-1 space-y-2 pb-2 text-sm text-white/75">
                {benefits[kind][lang].map((benefit) => (
                  <li key={benefit} className="flex items-start gap-2">
                    <Check
                      size={16}
                      aria-hidden
                      className="mt-0.5 shrink-0 text-brand"
                    />
                    {benefit}
                  </li>
                ))}
              </ul>
              <Link
                to={kind === 'business' ? '/enterprise' : '/organizer'}
                className="inline-flex min-h-10 w-fit items-center text-sm font-medium text-brand hover:underline"
              >
                {vi ? 'Thử demo' : 'Explore demo'} {title} →
              </Link>
              <div className="space-y-2 border-t border-line pt-4">
                {[monthly, prepaid].map((plan) => {
                  const price =
                    money(plan.priceVnd) + ' / ' + billingLabel(plan, vi);
                  const selected = saved === plan.id;
                  const viewing = pending?.id === plan.id && !selected;
                  const label =
                    (selected
                      ? vi
                        ? 'Đã lưu'
                        : 'Saved'
                      : vi
                        ? 'Chọn'
                        : 'Choose') +
                    ' ' +
                    title +
                    ' · ' +
                    price;
                  const actionStyle =
                    'inline-flex min-h-10 items-center rounded-lg border border-line px-3 text-sm font-medium hover:bg-white/10';
                  return (
                    <div
                      key={plan.id}
                      className={
                        'flex flex-wrap items-center justify-between gap-2' +
                        (viewing
                          ? ' -mx-2 rounded-lg bg-brand/10 px-2 py-1'
                          : '')
                      }
                    >
                      <p className="font-semibold tabular-nums">{price}</p>
                      {account === kind ? (
                        <button
                          type="button"
                          className={
                            selected
                              ? 'inline-flex min-h-10 items-center gap-1.5 px-3 text-sm text-brand'
                              : actionStyle
                          }
                          aria-label={label}
                          disabled={selected}
                          onClick={() => savePlan(plan)}
                        >
                          {selected && <Check size={16} aria-hidden />}
                          {selected
                            ? vi
                              ? 'Đã lưu'
                              : 'Saved'
                            : vi
                              ? 'Lưu gói demo'
                              : 'Save demo plan'}
                        </button>
                      ) : (
                        <Link
                          to={'/b2b/login?plan=' + plan.id}
                          className={actionStyle}
                          aria-label={label}
                        >
                          {vi ? 'Chọn gói' : 'Choose plan'}
                        </Link>
                      )}
                    </div>
                  );
                })}
                <div
                  aria-live="polite"
                  aria-atomic="true"
                  className="mt-4 space-y-2 rounded-xl bg-panel-2 p-3 text-sm tabular-nums"
                >
                  <p className="font-semibold">
                    {title} · {period} {vi ? 'tháng' : 'months'}
                  </p>
                  <dl className="space-y-1">
                    <div className={budgetRow}>
                      <dt>{vi ? 'Trả từng tháng' : 'Monthly payments'}</dt>
                      <dd>{money(regular)}</dd>
                    </div>
                    {comparable && (
                      <>
                        <div className={budgetRow}>
                          <dt>
                            {period / prepaid.months}{' '}
                            {vi
                              ? 'kỳ trả trước'
                              : period === prepaid.months
                                ? 'prepaid term'
                                : 'prepaid terms'}
                          </dt>
                          <dd>{money(term)}</dd>
                        </div>
                        <div className={budgetRow + ' font-medium text-brand'}>
                          <dt>
                            {saving > 0
                              ? vi
                                ? 'Tiết kiệm khi trả trước'
                                : 'Saved by prepaying'
                              : vi
                                ? 'Chênh lệch'
                                : 'Difference'}
                          </dt>
                          <dd>{money(saving)}</dd>
                        </div>
                      </>
                    )}
                  </dl>
                  {!comparable && (
                    <p className="text-muted">
                      {vi
                        ? 'Chưa đủ một kỳ 12 tháng để so sánh với gói năm.'
                        : 'Choose 12 months to compare the annual plan.'}
                    </p>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>
      <section aria-labelledby="sessions" className="space-y-4">
        <h2
          id="sessions"
          className="flex items-center gap-3 text-2xl font-semibold"
        >
          <CalendarClock aria-hidden className="shrink-0 text-brand" />
          {vi ? 'Điều phối chuyên gia' : 'Expert scheduling'}
        </h2>
        <p className="max-w-3xl text-white/75">
          {vi
            ? 'Chưa mở công khai. Chỉ tổ chức đã xác thực và được cấp quyền mới có thể phối hợp với đối tác. Hai bên phải cùng xác nhận một khung giờ. Hệ thống không gửi tin nhắn hay tạo sự kiện lịch.'
            : 'Not publicly available. Only verified, authorized organizations can coordinate with their partners. Both sides must confirm the same time. No messages or calendar invites are sent.'}
        </p>
        {import.meta.env.VITE_ROUTER !== 'memory' && <Coordination vi={vi} />}
      </section>
    </div>
  );
}
