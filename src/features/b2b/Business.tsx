import { useState } from 'react';
import { Building2, School, CalendarClock } from 'lucide-react';
import { useT } from '../../lib/i18n';
import Coordination from './Coordination';

export default function Business() {
  const vi = useT().lang === 'vi';
  const [period, setPeriod] = useState(12);
  const plans = [
    {
      title: 'Enterprise',
      icon: Building2,
      monthly: 499000,
      term: 4990000,
      months: 12,
      description: vi
        ? 'Doanh nghiệp muốn tìm ứng viên đã đồng ý nhận liên hệ và tài trợ cuộc thi.'
        : 'For companies looking to reach candidates who opted in and sponsor competitions.',
    },
    {
      title: 'Professional Organizer',
      icon: School,
      monthly: 199000,
      term: 499000,
      months: 3,
      description: vi
        ? 'Ban tổ chức muốn quảng bá cuộc thi, tìm nhà tài trợ, cố vấn và giám khảo.'
        : 'For organizers looking to promote competitions and find sponsors, mentors and judges.',
    },
  ];
  const money = (amount: number) =>
    amount.toLocaleString(vi ? 'vi-VN' : 'en-US') + ' ₫';
  return (
    <div className="mx-auto max-w-5xl space-y-7 py-9 sm:py-14">
      <div>
        <p className="mb-2 text-sm font-semibold text-brand">
          {vi ? 'B2B · Giá dự kiến' : 'B2B · Proposed pricing'}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {vi ? 'Doanh nghiệp và ban tổ chức' : 'Companies and organizers'}
        </h1>
        <p className="mt-3 max-w-3xl text-white/75">
          {vi
            ? 'Hai gói đang được đề xuất. Chưa mở đăng ký hay thu phí. Trả phí không thay đổi điểm O-Rank.'
            : 'Both plans are proposals. Enrollment and billing are closed. Payment does not affect O-Rank.'}
        </p>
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
              className={`min-h-10 px-3 ${n === period ? 'btn-white' : 'rounded-full text-sm'}`}
            >
              {n} {vi ? 'tháng' : 'months'}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {plans.map(
          ({ icon: Icon, title, description, monthly, term, months }) => (
            <section
              key={title}
              className="card flex flex-col gap-3 p-5 sm:p-7"
            >
              <Icon aria-hidden className="text-brand" />
              <h3 className="text-xl font-semibold">{title}</h3>
              <p className="mb-2 flex-1 text-white/75">{description}</p>
              <div className="border-t border-line pt-4">
                <strong className="text-2xl tabular-nums">
                  {money(monthly)}
                </strong>{' '}
                / {vi ? 'tháng' : 'month'}
                <p className="mt-2 font-medium">
                  {money(term)} / {months} {vi ? 'tháng' : 'months'}
                </p>
                <div
                  aria-live="polite"
                  aria-atomic="true"
                  className="mt-4 space-y-1 rounded-xl bg-panel-2 p-3 text-sm tabular-nums"
                >
                  <p className="font-semibold">
                    {title} · {period} {vi ? 'tháng' : 'months'}
                  </p>
                  <p>
                    {vi ? 'Trả từng tháng' : 'Monthly payments'} ·{' '}
                    {money(monthly * period)}
                  </p>
                  {period % months === 0 ? (
                    <>
                      <p>
                        {period / months}{' '}
                        {vi
                          ? 'kỳ trả trước'
                          : period === months
                            ? 'prepaid term'
                            : 'prepaid terms'}{' '}
                        · {money((term * period) / months)}
                      </p>
                      <p className="font-medium text-brand">
                        {vi ? 'Chênh lệch' : 'Difference'} ·{' '}
                        {money(monthly * period - (term * period) / months)}
                      </p>
                    </>
                  ) : (
                    <p className="text-muted">
                      {vi
                        ? 'Chưa đủ một kỳ 12 tháng để so sánh.'
                        : 'Choose 12 months to compare the annual plan.'}
                    </p>
                  )}
                </div>
              </div>
            </section>
          ),
        )}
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
