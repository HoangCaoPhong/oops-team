import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Handshake,
  Megaphone,
  ShieldCheck,
  UsersRound,
} from 'lucide-react';

const plans: { term: string; price: string; note?: string }[] = [
  { term: 'Hàng tháng', price: '199.000đ/tháng' },
  {
    term: 'Ba tháng',
    price: '499.000đ/3 tháng',
    note: 'Tiết kiệm 98.000đ so với trả tháng',
  },
];
const organizations = ['CLB Sao Mai', 'Hiệp hội Sáng Tạo', 'Trường Sao Bắc'];
const sampleCode = '246810';
const primary =
  'btn-white inline-flex min-h-11 items-center justify-center gap-2 px-5 py-3';
const secondary = 'btn-ghost min-h-11 px-5 py-3';
const select = 'input mt-2 block w-full border-muted! bg-panel! text-white';
const panel = 'card min-w-0 p-4 sm:p-6';

export function ProfessionalOrganizer() {
  const group = useId();
  const [plan, setPlan] = useState(plans[0]);
  const [organization, setOrganization] = useState(organizations[0]);
  const [step, setStep] = useState<'choose' | 'verify' | 'ready'>('choose');
  const title = useRef<HTMLHeadingElement>(null);
  const identity = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const previous = document.title;
    document.title = 'Professional Organizer · Hustly';
    title.current?.focus({ preventScroll: true });
    return () => {
      document.title = previous;
    };
  }, []);

  useEffect(() => {
    if (step === 'ready') identity.current?.focus();
  }, [step]);

  function showChoices() {
    if (step === 'ready') {
      setPlan(plans[0]);
      setOrganization(organizations[0]);
    }
    setStep('choose');
    title.current?.focus();
  }

  return (
    <div
      lang="vi"
      onFocus={({ target }) => {
        // Shift+Tab can leave a focused control behind the app's sticky header.
        if (!target.matches(':focus-visible')) return;
        const header = document.querySelector('header.sticky');
        if (!header || getComputedStyle(header).position !== 'sticky') return;
        const gap =
          target.getBoundingClientRect().top -
          header.getBoundingClientRect().bottom;
        if (gap < 8) window.scrollBy(0, gap - 8);
      }}
      className="mx-auto max-w-5xl space-y-4 py-4 wrap-anywhere sm:space-y-5 sm:py-5"
    >
      <div className="profile-cover rounded-2xl p-4 sm:p-8">
        <p className="flex items-center gap-2 text-sm font-semibold text-sky-200">
          <UsersRound size={18} aria-hidden />
          Ban tổ chức · Bản mô phỏng
        </p>
        <h1
          ref={title}
          tabIndex={-1}
          className="mt-2 w-fit scroll-mt-28 text-3xl font-bold tracking-tight sm:text-4xl"
        >
          Professional Organizer
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-white/90 sm:text-base">
          Thu hút thí sinh, tìm nhà tài trợ và kết nối chuyên gia cho cuộc thi.
        </p>
      </div>
      <p className="text-sm leading-6 text-muted">
        Chỉ dùng dữ liệu mẫu. Tải lại trang sẽ xóa phiên. Gói trả phí không ảnh
        hưởng đến O-Rank.
      </p>

      {step === 'choose' ? (
        <div className="grid gap-4 sm:gap-5 md:grid-cols-2">
          <section className={panel}>
            <fieldset className="min-w-0 space-y-3">
              <legend className="mb-4 text-xl font-bold">
                Chọn gói dự kiến
              </legend>
              {plans.map((item) => (
                <label
                  key={item.term}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-4 hover:border-brand has-checked:border-brand has-checked:bg-brand/10"
                >
                  <input
                    className="size-5 shrink-0 cursor-pointer accent-brand"
                    type="radio"
                    name={group}
                    value={item.term}
                    checked={plan === item}
                    onChange={() => setPlan(item)}
                  />
                  <span>
                    <span className="block text-sm text-muted">
                      {item.term}
                    </span>
                    <span className="text-lg font-bold">{item.price}</span>
                    {item.note && (
                      <span className="block text-xs font-medium text-emerald-300">
                        {item.note}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </fieldset>
          </section>
          <section className={panel}>
            <h2 className="text-xl font-bold">Hồ sơ ban tổ chức</h2>
            <label className="mt-4 block text-sm font-medium">
              Tổ chức mẫu
              <select
                className={select}
                value={organization}
                onChange={(event) => setOrganization(event.target.value)}
              >
                {organizations.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <p className="my-4 text-sm leading-6 text-muted">
              Bước tiếp theo dùng mã mẫu để xác minh tổ chức.
            </p>
            <button
              type="button"
              className={primary + ' w-full sm:w-auto'}
              onClick={() => setStep('verify')}
            >
              Đăng nhập mô phỏng <ArrowRight size={18} aria-hidden />
            </button>
          </section>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
            <div>
              <h2
                ref={identity}
                tabIndex={-1}
                className="flex scroll-mt-28 flex-wrap items-center gap-x-3 gap-y-1 text-xl font-bold"
              >
                {organization}
                {step === 'ready' && (
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand">
                    <BadgeCheck aria-hidden size={21} />
                    Tích xanh mô phỏng
                  </span>
                )}
              </h2>
              <p className="mt-1 text-sm text-muted">
                Giá dự kiến · {plan.price}
              </p>
            </div>
            <button type="button" className={secondary} onClick={showChoices}>
              {step === 'ready' ? 'Đăng xuất' : 'Quay lại'}
            </button>
          </div>
          {step === 'verify' ? (
            <Verification onVerified={() => setStep('ready')} />
          ) : (
            <div className="grid gap-4 sm:gap-5 md:grid-cols-2">
              <Promotion />
              <Experts />
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Verification({ onVerified }: { onVerified: () => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  return (
    <form
      className={panel + ' mx-auto max-w-md'}
      onSubmit={(event) => {
        event.preventDefault();
        const value = input.current?.value.trim();
        if (value === sampleCode) {
          onVerified();
          return;
        }
        setError(
          value ? 'Mã chưa đúng. Hãy thử lại bằng mã mẫu.' : 'Hãy nhập mã mẫu.',
        );
        input.current?.focus();
        input.current?.select();
      }}
    >
      <h2 className="flex items-center gap-2 text-xl font-bold">
        <ShieldCheck className="shrink-0 text-brand" aria-hidden />
        Xác minh tổ chức
      </h2>
      <p id={id} className="my-4 text-sm leading-6 text-muted">
        Dùng mã mẫu{' '}
        <strong className="text-lg tracking-wider text-white">
          {sampleCode}
        </strong>
        . Không nhập mã thật.
      </p>
      <label className="block text-sm font-medium">
        Mã xác minh mẫu
        <input
          autoFocus
          ref={input}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={12}
          className="input mt-2 block w-full scroll-mt-36 border-muted! tracking-widest"
          aria-invalid={!!error}
          aria-describedby={error ? id + ' ' + id + '-error' : id}
          onChange={() => setError('')}
        />
      </label>
      {error && (
        <p
          id={id + '-error'}
          role="alert"
          className="mt-2 text-sm text-rose-300"
        >
          {error}
        </p>
      )}
      <button className={primary + ' mt-5 w-full'} type="submit">
        Xác minh mô phỏng
      </button>
    </form>
  );
}

const audiences = [
  {
    name: 'Thí sinh',
    title: 'Mở đơn dự thi',
    message:
      'Lập đội và trình bày giải pháp tiết kiệm năng lượng cho trường học.',
  },
  {
    name: 'Doanh nghiệp',
    title: 'Tìm nhà tài trợ',
    message: 'Đồng hành cùng các đội thi qua tài trợ thiết bị và giải thưởng.',
  },
];

function Promotion() {
  const group = useId();
  const [audience, setAudience] = useState(audiences[0]);
  const [active, setActive] = useState<string[]>([]);
  const running = active.includes(audience.name);
  return (
    <section className={panel}>
      <h3 className="flex items-center gap-2 text-lg font-bold">
        <Megaphone className="shrink-0 text-brand" aria-hidden />
        Quảng bá cuộc thi
      </h3>
      <fieldset className="mt-4 min-w-0">
        <legend className="text-sm font-medium">Đối tượng xem quảng cáo</legend>
        <div className="mt-2 flex flex-wrap gap-x-5">
          {audiences.map((item) => (
            <label
              key={item.name}
              className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"
            >
              <input
                type="radio"
                name={group}
                value={item.name}
                className="size-4 cursor-pointer accent-brand"
                checked={audience === item}
                onChange={() => setAudience(item)}
              />
              {item.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div
        aria-live="polite"
        aria-atomic="true"
        className="my-4 rounded-xl border border-line bg-panel-2 p-4"
      >
        <p className="text-xs font-semibold text-brand">
          Quảng cáo mô phỏng · {running ? 'Đang bật' : 'Bản nháp'}
        </p>
        <p className="mt-2 text-sm text-muted">Hackathon Năng lượng xanh</p>
        <h4 className="mt-1 font-bold">{audience.title}</h4>
        <p className="mt-1 text-sm leading-6">{audience.message}</p>
      </div>
      <button
        type="button"
        className={secondary}
        onClick={() =>
          setActive(
            running
              ? active.filter((name) => name !== audience.name)
              : [...active, audience.name],
          )
        }
      >
        {running ? 'Tắt' : 'Bật'} quảng cáo mẫu
      </button>
    </section>
  );
}

const experts = [
  { role: 'Cố vấn', name: 'Minh An', topic: 'Phát triển ý tưởng dự thi' },
  { role: 'Giám khảo', name: 'Hải Hà', topic: 'Đánh giá nguyên mẫu' },
  {
    role: 'Chuyên gia',
    name: 'Nam Khôi',
    topic: 'Luyện hỏi đáp trước vòng chung kết',
  },
];

function Experts() {
  const [role, setRole] = useState('');
  const [connections, setConnections] = useState<string[]>([]);
  const expert = experts.find((item) => item.role === role);
  const connected = connections.includes(role);
  return (
    <section className={panel}>
      <h3 className="flex items-center gap-2 text-lg font-bold">
        <Handshake className="shrink-0 text-brand" aria-hidden />
        Kết nối chuyên gia
      </h3>
      <label className="mt-4 block text-sm font-medium">
        Vai trò
        <select
          className={select}
          value={role}
          onChange={(event) => setRole(event.target.value)}
        >
          <option value="">Chọn vai trò</option>
          {experts.map((item) => (
            <option key={item.role}>{item.role}</option>
          ))}
        </select>
      </label>
      <div
        aria-live="polite"
        aria-atomic="true"
        className="my-4 rounded-xl border border-line bg-panel-2 p-4"
      >
        {expert ? (
          <>
            <p className="text-xs font-semibold text-brand">
              {connected ? 'Đã kết nối mô phỏng' : 'Hồ sơ mẫu'}
            </p>
            <p className="mt-2 text-sm text-muted">{role}</p>
            <h4 className="mt-1 font-bold">{expert.name}</h4>
            <p className="mt-1 text-sm leading-6">{expert.topic}</p>
          </>
        ) : (
          <>
            <p className="font-semibold">Chưa chọn vai trò</p>
            <p className="mt-1 text-sm leading-6 text-muted">
              Chọn cố vấn, giám khảo hoặc chuyên gia để xem hồ sơ mẫu.
            </p>
          </>
        )}
      </div>
      {expert && (
        <button
          type="button"
          className={secondary}
          onClick={() =>
            setConnections(
              connected
                ? connections.filter((item) => item !== role)
                : [...connections, role],
            )
          }
        >
          {connected ? 'Hủy kết nối' : 'Kết nối mô phỏng'}
        </button>
      )}
    </section>
  );
}
