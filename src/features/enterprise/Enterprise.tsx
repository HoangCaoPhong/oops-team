import { type FocusEvent, useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  LogOut,
  Trophy,
} from 'lucide-react';
import { useT } from '../../lib/i18n';
import { RESULT_VI } from '../../lib/orank';
import { candidates, company } from './recruitment';
import TalentSearch from './TalentSearch';

const demoCode = '482610';

function Verification({ onVerify }: { onVerify: () => void }) {
  const { lang } = useT();
  const vi = lang === 'vi';
  const input = useRef<HTMLInputElement>(null);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    input.current?.focus();
  }, []);

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (input.current?.value.trim() === demoCode) return onVerify();
        setInvalid(true);
        input.current?.select();
      }}
    >
      <h2 className="text-lg font-semibold">
        {vi ? 'Xác minh doanh nghiệp' : 'Verify your business'}
      </h2>
      <p id="code-help" className="text-sm leading-6 text-white/80">
        {vi ? 'Nhập mã mẫu ' : 'Enter the sample code '}
        <strong className="font-mono text-lg tracking-wider text-brand">
          {demoCode}
        </strong>
        {vi
          ? ' để thử xác minh tên miền orbit.example. Không có email nào được gửi.'
          : ' to simulate verification of orbit.example. No email is sent.'}
      </p>
      <label className="block text-sm font-medium">
        {vi ? 'Mã xác minh demo' : 'Demo verification code'}
        <input
          ref={input}
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'code-help code-error' : 'code-help'}
          onChange={() => setInvalid(false)}
          className="input mt-2 w-full scroll-mt-24 tracking-widest"
        />
      </label>
      {invalid && (
        <p id="code-error" role="alert" className="text-sm text-rose-300">
          {vi
            ? 'Mã chưa đúng. Nhập 6 chữ số mẫu ở trên.'
            : 'Incorrect code. Enter the six digits above.'}
        </p>
      )}
      <button className="btn-white min-h-11 w-full px-4">
        {vi ? 'Xác minh demo' : 'Verify demo account'}
      </button>
    </form>
  );
}

function SampleMatch() {
  const { lang } = useT();
  const sample = candidates[0];
  const award = sample?.results[0];
  if (!sample?.roles.length || !award) return null;
  return (
    <div className="profile-cover hidden max-w-md rounded-2xl p-5 md:block">
      <p className="flex items-center gap-2 text-sm text-sky-200">
        <Trophy size={17} aria-hidden />
        {lang === 'vi' ? 'Ví dụ về hồ sơ phù hợp' : 'Example match'}
      </p>
      <p className="mt-3 text-xl font-semibold">
        {sample.roles.map((r) => r[lang]).join(' / ')}
      </p>
      <p className="mt-1 text-sm">{sample.skills.join(' · ')}</p>
      <p className="mt-5 border-t border-white/25 pt-3 text-sm">
        {lang === 'vi' ? RESULT_VI[award.result] : award.result} · {award.title}{' '}
        ({award.year})
      </p>
    </div>
  );
}

// The browser considers controls behind the sticky header to be in view.
function revealFocus({ target }: FocusEvent<HTMLDivElement>) {
  if (!target.matches(':focus-visible') || target.closest('dialog')) return;
  const header = document.querySelector('header.sticky');
  if (!header || getComputedStyle(header).position !== 'sticky') return;
  const offset =
    target.getBoundingClientRect().top -
    header.getBoundingClientRect().bottom -
    8;
  if (offset < 0) window.scrollBy(0, offset);
}

export default function Enterprise() {
  const { lang, t } = useT();
  const vi = lang === 'vi';
  const [stage, setStage] = useState<'login' | 'verify' | 'verified'>('login');
  const [cycle, setCycle] = useState<'month' | 'year'>('month');
  const prices = {
    month: vi ? '499.000đ/tháng' : '499,000₫/month',
    year: vi ? '4.990.000đ/năm' : '4,990,000₫/year',
  };
  const verified = stage === 'verified';
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (stage !== 'verify') heading.current?.focus();
  }, [stage]);

  const title = t('enterprise') + ' · Hustly Enterprise';
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);

  const logout = (
    <button
      className="inline-flex min-h-10 items-center justify-center gap-2 text-sm text-white/80 hover:underline"
      onClick={() => {
        setStage('login');
        setCycle('month');
      }}
    >
      <LogOut size={16} aria-hidden />
      {vi ? 'Đăng xuất demo' : 'Sign out of demo'}
    </button>
  );

  return (
    <div
      onFocus={revealFocus}
      className={
        verified
          ? 'mx-auto max-w-5xl space-y-5 pt-6'
          : 'mx-auto grid max-w-5xl items-center gap-6 py-6 md:grid-cols-2 md:gap-10 md:py-14 lg:gap-20'
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <BriefcaseBusiness size={19} aria-hidden />
          Enterprise / Business
          <span className="rounded-md bg-brand/15 px-2 py-1 text-xs text-brand">
            Demo
          </span>
        </div>
        <h1
          ref={heading}
          tabIndex={-1}
          className="scroll-mt-24 text-balance text-3xl font-bold tracking-tight focus-visible:outline-hidden! sm:text-4xl"
        >
          {verified
            ? vi
              ? 'Tìm ứng viên'
              : 'Find candidates'
            : vi
              ? 'Tuyển dụng qua thành tích cuộc thi'
              : 'Find talent through competition results'}
        </h1>
        {!verified && (
          <>
            <p className="max-w-md leading-relaxed text-white/80">
              {vi
                ? 'Lọc theo vị trí, kỹ năng và khu vực. Sau khi xác minh, bạn có thể mời ứng viên đã đồng ý nhận liên hệ.'
                : 'Filter by role, skills and location. Verify your business to try inviting candidates who welcome recruiter contact.'}
            </p>
            <SampleMatch />
          </>
        )}
      </div>
      <section
        aria-label={vi ? 'Tài khoản doanh nghiệp' : 'Business account'}
        className={
          verified
            ? 'card flex flex-wrap items-center justify-between gap-2 px-5 py-3'
            : 'card space-y-5 p-5 sm:p-7'
        }
      >
        <div className="flex items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
            <Building2 aria-hidden />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-x-2">
              <strong className="text-lg">{company}</strong>
              {verified && (
                <span className="inline-flex items-center gap-1 text-sm font-medium text-brand">
                  <BadgeCheck
                    aria-hidden
                    size={19}
                    fill="currentColor"
                    stroke="var(--color-panel)"
                  />
                  {vi ? 'Đã xác minh demo' : 'Demo verified'}
                </span>
              )}
            </div>
            <p className="text-sm text-white/70">
              {stage === 'login'
                ? vi
                  ? 'Tài khoản doanh nghiệp mẫu'
                  : 'Sample business account'
                : prices[cycle]}
            </p>
          </div>
        </div>
        {stage === 'login' ? (
          <>
            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-medium">
                {vi ? 'Chọn chu kỳ gói Enterprise' : 'Enterprise billing cycle'}
              </legend>
              {(['month', 'year'] as const).map((key) => (
                <label
                  key={key}
                  className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 has-checked:border-brand has-checked:bg-brand/10"
                >
                  <input
                    type="radio"
                    name="cycle"
                    className="size-4 shrink-0 accent-brand"
                    checked={cycle === key}
                    onChange={() => setCycle(key)}
                  />
                  <span className="flex flex-wrap items-center gap-x-3 font-semibold tabular-nums">
                    {prices[key]}
                    {key === 'year' && (
                      <span className="text-xs font-medium text-emerald-300">
                        {vi ? 'Tiết kiệm 2 tháng' : 'Save 2 months'}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </fieldset>
            <button
              className="btn-white min-h-11 w-full px-4"
              onClick={() => setStage('verify')}
            >
              {vi ? 'Đăng nhập demo' : 'Sign in to demo'}
            </button>
          </>
        ) : (
          <>
            {!verified && (
              <Verification onVerify={() => setStage('verified')} />
            )}
            {logout}
          </>
        )}
        {!verified && (
          <p className="text-sm leading-relaxed text-white/70">
            {vi
              ? 'Mô phỏng đăng nhập và xác minh bằng dữ liệu giả. Không cần mật khẩu, không thu tiền.'
              : 'Simulated sign-in and verification with fictional data. No password or payment required.'}
          </p>
        )}
      </section>
      {verified && <TalentSearch />}
    </div>
  );
}
