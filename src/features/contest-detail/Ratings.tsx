import { useId, useState, type FormEvent } from 'react';
import {
  BadgeCheck,
  CircleAlert,
  CircleCheck,
  CircleX,
  Clock3,
  Star,
  Upload,
} from 'lucide-react';
import type { Competition } from '../../types';
import { fmtDate } from '../../lib/format';
import { useStore } from '../../lib/store';
import {
  participantScore,
  rubric,
  type Rating,
  type scoreSeason,
} from '../contest-ranking/scoring';
import type { Insight, ReviewNote } from './insights';
import { KEY, type MyReview } from './shared';
import { rememberHash, verifyProof, type ProofKind } from './verifyProof';

type Expert = ReturnType<typeof scoreSeason>;
export function StarRow({
  value,
  size = 12,
}: {
  value: number;
  size?: number;
}) {
  return (
    <span className="inline-flex gap-px" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={size}
          className={
            n <= Math.round(value)
              ? 'fill-amber-300 text-amber-300'
              : 'text-white/25'
          }
        />
      ))}
    </span>
  );
}

const fmt = (n: number, vi: boolean) =>
  n.toLocaleString(vi ? 'vi-VN' : 'en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

function Big({
  value,
  vi,
  who,
  note,
}: {
  value: number | null;
  vi: boolean;
  who: string;
  note: string;
}) {
  return (
    <div className="shrink-0">
      <p className="text-sm font-semibold">{who}</p>
      <p className="mt-1 text-[52px] leading-none font-bold tracking-tight tabular-nums">
        {value === null ? '–' : fmt(value, vi)}
      </p>
      <p className="mt-1 text-xs text-white/60">
        {value === null ? note : vi ? 'trên 5' : 'out of 5'}
      </p>
    </div>
  );
}

function ReviewCard({
  title,
  stars,
  date,
  author,
  body,
  badge,
  vi,
}: {
  title: string;
  stars: number;
  date: string;
  author: string;
  body: string;
  badge: React.ReactNode;
  vi: boolean;
}) {
  return (
    <li className="flex w-[min(86vw,340px)] shrink-0 snap-start flex-col rounded-2xl bg-[#202127] p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 truncate text-sm font-semibold">{title}</h3>
        <time className="shrink-0 text-xs text-white/60" dateTime={date}>
          {fmtDate(date)}
        </time>
      </div>
      <div className="mt-1 flex items-center justify-between gap-3 text-xs text-white/65">
        <span className="flex items-center gap-2">
          <StarRow value={stars} />
          <span className="sr-only">
            {stars} {vi ? 'trên 5 sao' : 'out of 5 stars'}
          </span>
        </span>
        <span className="truncate">{author}</span>
      </div>
      <p className="mt-3 line-clamp-4 text-[13px] leading-5 text-white/80">
        {body}
      </p>
      <div className="mt-auto pt-3">{badge}</div>
    </li>
  );
}

const evidenceLabel = (kind: ProofKind | undefined, vi: boolean) =>
  kind === 'certificate'
    ? vi
      ? 'Giấy chứng nhận'
      : 'Certificate'
    : vi
      ? 'Email BTC'
      : 'Organizer email';

function Verified({ kind, vi }: { kind?: ProofKind; vi: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
      <BadgeCheck size={13} aria-hidden="true" />
      {vi ? 'Đã xác minh' : 'Verified'} · {evidenceLabel(kind, vi)}
    </span>
  );
}

const CHECK_ICON = {
  pass: <CircleCheck size={15} className="text-emerald-300" />,
  fail: <CircleX size={15} className="text-rose-300" />,
  manual: <CircleAlert size={15} className="text-amber-200" />,
};

function ReviewComposer({
  c,
  onSaved,
}: {
  c: Competition;
  onSaved: (review: MyReview) => void;
}) {
  const me = useStore((s) => s.me);
  const lang = useStore((s) => s.lang);
  const vi = lang === 'vi';
  const [stars, setStars] = useState<Rating>(5);
  const [kind, setKind] = useState<ProofKind>('certificate');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const uid = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get('proof');
    if (!(file instanceof File) || !file.name) {
      setError(vi ? 'Chọn một tệp minh chứng.' : 'Choose a proof file.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const owner = c.id + '/me';
      const result = await verifyProof(file, kind, c, me.name, owner);
      if (result.verdict !== 'rejected' && result.hash)
        rememberHash(result.hash, owner);
      const review: MyReview = {
        stars,
        kind,
        title: String(form.get('title') ?? '')
          .trim()
          .slice(0, 80),
        body: String(form.get('body') ?? '')
          .trim()
          .slice(0, 600),
        file: file.name,
        date: new Date().toISOString().slice(0, 10),
        verdict: result.verdict,
        checks: result.checks,
      };
      localStorage.setItem(KEY + c.id, JSON.stringify(review));
      onSaved(review);
    } catch {
      setError(
        vi
          ? 'Trình duyệt không đọc hoặc lưu được tệp này.'
          : 'This browser could not read or save the file.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mt-4 grid gap-4 rounded-2xl border border-white/10 bg-[#18191d] p-4 sm:grid-cols-2 sm:p-5"
    >
      <fieldset className="sm:col-span-2">
        <legend className="mb-2 text-sm font-semibold">
          {vi ? 'Bạn chấm cuộc thi này mấy sao?' : 'How many stars?'}
        </legend>
        <div className="flex gap-1">
          {([1, 2, 3, 4, 5] as Rating[]).map((n) => (
            <label key={n} className="cursor-pointer">
              <input
                type="radio"
                name="stars"
                value={n}
                checked={stars === n}
                onChange={() => setStars(n)}
                className="peer sr-only"
              />
              <span className="grid size-10 place-items-center rounded-lg peer-focus-visible:outline-2 peer-focus-visible:outline-sky-300">
                <Star
                  size={24}
                  className={
                    n <= stars
                      ? 'fill-amber-300 text-amber-300'
                      : 'text-white/30'
                  }
                />
              </span>
              <span className="sr-only">
                {n} {vi ? 'sao' : 'stars'}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="grid gap-1.5 text-sm">
        {vi ? 'Tiêu đề' : 'Title'}
        <input
          name="title"
          required
          maxLength={80}
          className="input"
          placeholder={vi ? 'Một câu tóm tắt trải nghiệm' : 'Sum it up'}
        />
      </label>
      <fieldset className="text-sm">
        <legend className="mb-1.5">
          {vi ? 'Loại minh chứng' : 'Proof type'}
        </legend>
        <div className="flex flex-wrap gap-2">
          {(['certificate', 'organizer-email'] as ProofKind[]).map((k) => (
            <label
              key={k}
              className={`flex min-h-11 cursor-pointer items-center rounded-xl border px-3 ${kind === k ? 'border-sky-300/70 bg-sky-300/10' : 'border-white/15'}`}
            >
              <input
                type="radio"
                name="kind"
                value={k}
                checked={kind === k}
                onChange={() => setKind(k)}
                className="mr-2 accent-sky-300"
              />
              {evidenceLabel(k, vi)}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="grid gap-1.5 text-sm sm:col-span-2">
        {vi ? 'Nhận xét' : 'Review'}
        <textarea
          name="body"
          required
          maxLength={600}
          rows={3}
          className="input resize-y"
          placeholder={
            vi
              ? 'Đề bài, ban giám khảo, cách tổ chức, giá trị sau cuộc thi…'
              : 'Problem, judges, organisation, value afterwards…'
          }
        />
      </label>
      <div className="text-sm sm:col-span-2">
        <label htmlFor={uid} className="block">
          {kind === 'certificate'
            ? vi
              ? 'Tải giấy chứng nhận (PDF hoặc ảnh)'
              : 'Upload the certificate (PDF or image)'
            : vi
              ? 'Tải email BTC gửi (.eml tải từ hộp thư, hoặc ảnh chụp)'
              : 'Upload the organizer email (.eml from your inbox, or a screenshot)'}
        </label>
        <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-dashed border-white/20 p-2">
          <Upload size={16} className="ml-1 text-white/60" aria-hidden="true" />
          <input
            id={uid}
            name="proof"
            type="file"
            required
            accept=".pdf,.png,.jpg,.jpeg,.webp,.eml,.txt"
            className="min-w-0 flex-1 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-white"
          />
        </div>
        <p className="mt-1.5 text-xs text-white/65">
          {vi
            ? 'Tệp được kiểm tra ngay trên trình duyệt này và không được tải lên máy chủ.'
            : 'The file is checked in this browser and never leaves your device.'}
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-rose-300 sm:col-span-2">
          {error}
        </p>
      )}
      <div className="sm:col-span-2">
        <button
          className="btn-white min-h-11 px-5 disabled:opacity-60"
          disabled={busy}
        >
          {busy
            ? vi
              ? 'Đang xác minh…'
              : 'Verifying…'
            : vi
              ? 'Gửi và xác minh'
              : 'Submit and verify'}
        </button>
      </div>
    </form>
  );
}

const VERDICT = {
  approved: {
    vi: 'Đã xác minh tự động. Đánh giá của bạn được tính vào điểm.',
    en: 'Verified automatically. Your review now counts.',
    cls: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
    icon: <BadgeCheck size={16} />,
  },
  pending: {
    vi: 'Chờ kiểm duyệt. Đánh giá chưa được tính cho đến khi minh chứng được đối chiếu.',
    en: 'Waiting for a moderator. It counts once the proof is matched.',
    cls: 'border-amber-300/30 bg-amber-300/10 text-amber-100',
    icon: <Clock3 size={16} />,
  },
  rejected: {
    vi: 'Không xác minh được. Sửa mục bị đánh dấu rồi gửi lại.',
    en: 'Could not verify. Fix the marked checks and submit again.',
    cls: 'border-rose-400/30 bg-rose-400/10 text-rose-200',
    icon: <CircleX size={16} />,
  },
};

export type ReviewTab = 'participants' | 'experts';

export default function Ratings({
  c,
  tab,
  setTab,
  insight,
  expert,
  vi,
  reviews,
  mine,
  setMine,
}: {
  c: Competition;
  tab: ReviewTab;
  setTab: (tab: ReviewTab) => void;
  insight?: Insight;
  expert: Expert;
  vi: boolean;
  reviews: ReviewNote[];
  mine: MyReview | null;
  setMine: (review: MyReview) => void;
}) {
  const [composing, setComposing] = useState(false);
  const counted = participantScore(reviews);
  const approved = reviews.filter((r) => r.verification === 'approved');
  const pendingCount = reviews.length - approved.length;
  const histogram = [5, 4, 3, 2, 1].map((n) => ({
    n,
    count: approved.filter((r) => r.stars === n).length,
  }));
  const experts = insight?.experts ?? [];

  return (
    <section
      id="ratings"
      tabIndex={-1}
      aria-labelledby="ratings-title"
      className="cd-section scroll-mt-20"
    >
      <h2 id="ratings-title" className="cd-h2">
        {vi ? 'Xếp hạng & nhận xét' : 'Ratings & reviews'}
      </h2>

      <div className="grid gap-8 md:grid-cols-2 md:gap-10">
        <div className="flex gap-6">
          <Big
            value={expert?.stars ?? null}
            vi={vi}
            who={vi ? 'Chuyên gia' : 'Experts'}
            note={vi ? 'Chưa thẩm định' : 'Not assessed'}
          />
          <dl className="min-w-0 flex-1 space-y-1.5 self-end text-xs">
            {rubric.map((group, i) => {
              const g = expert?.groups[i];
              const pct = g?.score != null ? (g.score / g.maximum) * 100 : 0;
              return (
                <div
                  key={group.id}
                  className="grid grid-cols-[minmax(0,7.5rem)_1fr] items-center gap-2"
                >
                  <dt
                    className="truncate text-white/60"
                    title={group[vi ? 'vi' : 'en']}
                  >
                    {group[vi ? 'vi' : 'en']}
                  </dt>
                  <dd className="flex items-center gap-2">
                    <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                      <span
                        className="block h-full rounded-full bg-white/80"
                        style={{ width: pct + '%' }}
                      />
                    </span>
                    <span className="w-9 text-right text-white/65 tabular-nums">
                      {g?.score != null
                        ? `${Math.round(g.score)}/${g.maximum}`
                        : '–'}
                    </span>
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>

        <div className="flex gap-6">
          <Big
            value={counted.average}
            vi={vi}
            who={vi ? 'Người thi đã xác minh' : 'Verified entrants'}
            note={vi ? 'Chưa có đánh giá' : 'No reviews yet'}
          />
          <div className="min-w-0 flex-1 self-end">
            <dl className="space-y-1 text-xs">
              {histogram.map(({ n, count }) => (
                <div key={n} className="flex items-center gap-2">
                  <dt className="w-14 shrink-0 text-right">
                    <StarRow value={n} size={8} />
                    <span className="sr-only">
                      {n} {vi ? 'sao' : 'stars'}
                    </span>
                  </dt>
                  <dd className="flex flex-1 items-center gap-2">
                    <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                      <span
                        className="block h-full rounded-full bg-white/80"
                        style={{
                          width:
                            (approved.length
                              ? (count / approved.length) * 100
                              : 0) + '%',
                        }}
                      />
                    </span>
                    <span className="w-4 text-right text-white/65 tabular-nums">
                      {count}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-right text-xs text-white/65">
              {counted.count} {vi ? 'lượt đã xác minh' : 'verified'}
              {pendingCount > 0 &&
                (vi
                  ? ` · ${pendingCount} chờ xác minh, chưa tính`
                  : ` · ${pendingCount} pending, not counted`)}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={vi ? 'Nguồn nhận xét' : 'Review source'}
          onKeyDown={(event) => {
            if (
              event.altKey ||
              event.ctrlKey ||
              event.metaKey ||
              event.shiftKey
            )
              return;
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            const next = tab === 'participants' ? 'experts' : 'participants';
            setTab(next);
            event.currentTarget
              .querySelector<HTMLButtonElement>(
                `[aria-controls="reviews-${next}"]`,
              )
              ?.focus();
          }}
          className="inline-flex rounded-full bg-white/[.06] p-1 text-sm"
        >
          {(
            [
              ['participants', vi ? 'Người thi' : 'Entrants', reviews.length],
              ['experts', vi ? 'Chuyên gia' : 'Experts', experts.length],
            ] as const
          ).map(([id, label, count]) => (
            <button
              key={id}
              role="tab"
              type="button"
              tabIndex={tab === id ? 0 : -1}
              aria-selected={tab === id}
              aria-controls={'reviews-' + id}
              onClick={() => setTab(id)}
              className={`min-h-9 rounded-full px-4 ${tab === id ? 'bg-white text-black' : 'text-white/75 hover:text-white'}`}
            >
              {label} <span className="tabular-nums opacity-60">{count}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="min-h-10 rounded-full px-3 text-sm font-semibold text-sky-300 hover:bg-white/5"
          aria-expanded={composing}
          onClick={() => setComposing((v) => !v)}
        >
          {mine
            ? vi
              ? 'Sửa đánh giá của bạn'
              : 'Edit your review'
            : vi
              ? 'Viết đánh giá'
              : 'Write a review'}
        </button>
      </div>

      {composing && (
        <ReviewComposer
          c={c}
          onSaved={(review) => {
            setMine(review);
            setComposing(false);
            setTab('participants');
          }}
        />
      )}

      {mine && (
        <div
          role="status"
          className={`mt-4 rounded-2xl border p-4 text-sm ${VERDICT[mine.verdict].cls}`}
        >
          <p className="flex items-center gap-2 font-semibold">
            {VERDICT[mine.verdict].icon}
            {VERDICT[mine.verdict][vi ? 'vi' : 'en']}
          </p>
          <ul className="mt-3 space-y-1.5 text-white/80">
            {mine.checks.map((check) => (
              <li key={check.id} className="flex items-start gap-2">
                <span className="mt-0.5 shrink-0" aria-hidden="true">
                  {CHECK_ICON[check.state]}
                </span>
                <span>
                  <span className="sr-only">
                    {check.state === 'pass'
                      ? vi
                        ? 'Đạt: '
                        : 'Passed: '
                      : check.state === 'fail'
                        ? vi
                          ? 'Không đạt: '
                          : 'Failed: '
                        : vi
                          ? 'Cần kiểm duyệt: '
                          : 'Needs review: '}
                  </span>
                  {check[vi ? 'vi' : 'en']}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-white/65">{mine.file}</p>
        </div>
      )}

      <div
        id={'reviews-' + tab}
        role="tabpanel"
        tabIndex={-1}
        className="-mx-5 mt-4 sm:-mx-8"
      >
        {(tab === 'experts' ? experts.length : reviews.length) ? (
          <ul
            tabIndex={0}
            aria-label={
              tab === 'experts'
                ? vi
                  ? 'Nhận xét chuyên gia'
                  : 'Expert reviews'
                : vi
                  ? 'Nhận xét người thi'
                  : 'Entrant reviews'
            }
            className="relative flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 sm:scroll-px-8 sm:px-8 [scrollbar-width:thin]"
          >
            {tab === 'experts'
              ? experts.map((r) => (
                  <ReviewCard
                    key={r.name}
                    title={r.title}
                    stars={r.stars}
                    date={r.date}
                    author={r.name}
                    body={r.body}
                    vi={vi}
                    badge={
                      <span className="text-[11px] text-white/65">
                        {r.role} · {vi ? 'Minh họa' : 'Demo'}
                      </span>
                    }
                  />
                ))
              : reviews.map((r) => (
                  <ReviewCard
                    key={r.participantId}
                    title={r.title}
                    stars={r.stars}
                    date={r.date}
                    author={r.name}
                    body={r.body}
                    vi={vi}
                    badge={
                      r.verification === 'approved' ? (
                        <Verified kind={r.evidence} vi={vi} />
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-amber-200">
                          <Clock3 size={13} aria-hidden="true" />
                          {vi
                            ? 'Chờ xác minh, chưa tính điểm'
                            : 'Pending, not counted'}
                        </span>
                      )
                    }
                  />
                ))}
          </ul>
        ) : (
          <p className="px-5 text-sm text-white/60 sm:px-8">
            {tab === 'experts'
              ? vi
                ? 'Hội đồng chưa gửi nhận xét cho mùa thi này.'
                : 'The panel has not reviewed this season yet.'
              : vi
                ? 'Chưa có đánh giá. Nếu bạn đã thi, hãy là người đầu tiên đánh giá kèm minh chứng.'
                : 'No reviews yet. If you took part, add the first one with proof.'}
          </p>
        )}
      </div>

      <details className="mt-5 text-sm text-white/70">
        <summary className="min-h-10 py-2 font-medium text-white/85">
          {vi ? 'Cách xác minh người thi' : 'How entrants are verified'}
        </summary>
        <ol className="mt-1 list-decimal space-y-1.5 pl-5">
          {(vi
            ? [
                'Kiểm tra định dạng (PDF, ảnh, .eml, .txt) và dung lượng dưới 10 MB.',
                'Băm SHA-256 tệp để chặn một minh chứng dùng cho nhiều tài khoản.',
                'Email BTC: tên miền người gửi phải trùng tên miền BTC, ưu tiên có chữ ký DKIM, ngày gửi nằm trong thời gian cuộc thi.',
                'Đối chiếu nội dung có tên cuộc thi và tên trên hồ sơ của bạn. Ảnh và PDF cần đọc chữ (OCR) hoặc kiểm duyệt viên.',
                'Đạt hết: tự động xác minh. Có mục cần đối chiếu: chờ kiểm duyệt. Có mục sai: từ chối.',
              ]
            : [
                'Check the format (PDF, image, .eml, .txt) and a size under 10 MB.',
                'Hash the file with SHA-256 so one proof cannot back several accounts.',
                'Organizer email: the sender domain must match the organizer, ideally DKIM-signed, sent during the competition.',
                'Match the competition name and your profile name in the content. Images and PDFs need OCR or a moderator.',
                'All pass: verified automatically. Something to match: moderator queue. Any failure: rejected.',
              ]
          ).map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </details>
    </section>
  );
}
