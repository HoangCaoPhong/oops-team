import { useState, type FormEvent } from 'react';
import { useT } from '../../lib/i18n';
import { seasons, type Season } from './seasons';

const keyPrefix = 'hustly-contest-review-draft:';

function readDraft(id: string): { stars: number; file: string } | null {
  try {
    const draft = JSON.parse(localStorage.getItem(keyPrefix + id) ?? 'null');
    return draft &&
      Number.isInteger(draft.stars) &&
      draft.stars >= 1 &&
      draft.stars <= 5 &&
      typeof draft.file === 'string'
      ? draft
      : null;
  } catch {
    return null;
  }
}

function SeasonReview({ season }: { season: Season }) {
  const { lang } = useT();
  const vi = lang === 'vi';
  const [draft, setDraft] = useState(() => readDraft(season.id));
  const [error, setError] = useState(false);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const stars = Number(form.get('stars'));
    const proof = form.get('evidence');
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) return;
    if (!(proof instanceof File) || !proof.name) return;
    const submission = { stars, file: proof.name };
    try {
      localStorage.setItem(keyPrefix + season.id, JSON.stringify(submission));
      setDraft(submission);
      setError(false);
      event.currentTarget.reset();
    } catch {
      setError(true);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
        <label className="grid gap-1.5">
          {vi ? 'Số sao' : 'Stars'}
          <select
            className="input"
            name="stars"
            defaultValue={draft?.stars ?? 5}
          >
            {[5, 4, 3, 2, 1].map((stars) => (
              <option value={stars} key={stars}>
                {stars}/5
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-1.5">
          {vi
            ? 'Chứng nhận hoặc email từ ban tổ chức'
            : 'Certificate or organizer email'}
          <input
            className="input w-full text-sm"
            type="file"
            name="evidence"
            accept=".pdf,.png,.jpg,.jpeg,.eml"
            required
          />
        </label>
      </div>
      <button className="btn-white min-h-10 px-4" type="submit">
        {vi ? 'Lưu đánh giá chờ xác minh' : 'Save review pending verification'}
      </button>
      {draft && (
        <p role="status" className="text-amber-200">
          {vi ? 'Chờ xác minh' : 'Pending verification'} · {draft.stars}/5 ·{' '}
          {draft.file}
        </p>
      )}
      {error && (
        <p role="alert" className="text-rose-300">
          {vi
            ? 'Trình duyệt không thể lưu đánh giá.'
            : 'This browser could not save the review.'}
        </p>
      )}
    </form>
  );
}

export default function ReviewForm() {
  const { lang } = useT();
  const vi = lang === 'vi';
  const [seasonId, select] = useState(seasons[0].id);
  const season = seasons.find((item) => item.id === seasonId) ?? seasons[0];
  return (
    <details className="card px-4 text-sm">
      <summary className="py-3.5 font-semibold">
        {vi ? 'Đánh giá sau khi tham gia' : 'Review a competition you attended'}
      </summary>
      <div className="space-y-3 pb-4">
        <p className="text-white/70">
          {vi
            ? 'Bản demo lưu số sao và tên tệp trên trình duyệt. Tệp không được tải lên. Đánh giá chờ xác minh chưa tính vào điểm.'
            : 'The demo saves your rating and filename in this browser. The file stays on your device. Pending reviews are excluded from the score.'}
        </p>
        <label className="grid gap-1.5">
          {vi ? 'Mùa thi' : 'Competition season'}
          <select
            value={seasonId}
            onChange={(event) => select(event.target.value)}
            className="input w-full"
          >
            {seasons.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title} ({item.year})
                {item.sample ? (vi ? ' · Minh họa' : ' · Demo') : ''}
              </option>
            ))}
          </select>
        </label>
        <SeasonReview key={season.id} season={season} />
      </div>
    </details>
  );
}
