import { Link, useSearchParams } from 'react-router-dom';
import { BadgeCheck, Search, Star, Trophy } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { normalize } from '../../lib/search';
import { seasons } from './seasons';
import { participantScore, rubric, scoreSeason } from './scoring';
import ReviewForm from './ReviewForm';

const rankWeight = { A: 3, B: 2, C: 1 };
const rows = seasons.map((season) => ({
  season,
  expert: scoreSeason(season.assessment),
  participants: participantScore(season.reviews ?? []),
}));
const metrics = [
  { id: 'expert', vi: 'Chuyên gia', en: 'Expert' },
  { id: 'participants', vi: 'Người tham gia', en: 'Participants' },
  { id: 'o-rank', vi: 'O-Rank', en: 'O-Rank' },
] as const;
type Metric = (typeof metrics)[number]['id'];
type Row = (typeof rows)[number];

function sortValue(row: Row, metric: Metric) {
  if (metric === 'expert') return row.expert?.stars ?? -1;
  if (metric === 'participants') return row.participants.average ?? -1;
  return row.expert?.rank
    ? rankWeight[row.expert.rank] * 101 + (row.expert.score ?? 0)
    : -1;
}

function Stars({ score, vi }: { score: number | null; vi: boolean }) {
  if (score === null) {
    return (
      <span className="text-xs text-white/65">
        {vi ? 'Chưa có điểm' : 'No rating yet'}
      </span>
    );
  }
  const value = score.toLocaleString(vi ? 'vi-VN' : 'en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold tabular-nums">
      <Star
        className="size-4 shrink-0 fill-amber-300 text-amber-300"
        aria-hidden="true"
      />
      {value}
      <span className="text-xs font-normal text-white/65">/5</span>
    </span>
  );
}

export default function ContestLeaderboard() {
  const { lang } = useT();
  const vi = lang === 'vi';
  const [params, setParams] = useSearchParams();
  const sort =
    metrics.find(({ id }) => id === params.get('by'))?.id ?? 'expert';
  const query = (params.get('q') ?? '').slice(0, 100);
  const terms = normalize(query).split(' ').filter(Boolean);
  const ordered = [...rows].sort(
    (a, b) =>
      sortValue(b, sort) - sortValue(a, sort) ||
      a.season.title.localeCompare(b.season.title, lang),
  );
  const shown = ordered
    .map((row) => {
      const value = sortValue(row, sort);
      return {
        ...row,
        position:
          value < 0
            ? null
            : ordered.findIndex((item) => sortValue(item, sort) === value) + 1,
      };
    })
    .filter(({ season }) => {
      const name = normalize(
        [season.title, season.organizer, season.year].join(' '),
      );
      return terms.every((term) => name.includes(term));
    });

  const update = (key: string, value: string, replace = false) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace });
  };

  return (
    <div className="space-y-4 pt-5 sm:space-y-5">
      <header className="flex items-start gap-3">
        <Trophy
          size={26}
          className="mt-1 shrink-0 text-amber-300"
          aria-hidden="true"
        />
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">
            {vi ? 'Bảng xếp hạng cuộc thi' : 'Competition leaderboard'}
          </h1>
          <p className="mt-1 text-sm text-white/70">
            {vi
              ? 'So sánh điểm chuyên gia, đánh giá đã xác minh và phân hạng O-Rank theo mùa.'
              : 'Compare expert scores, verified participant reviews and O-Rank by season.'}
          </p>
        </div>
      </header>

      <div className="space-y-3">
        <label className="relative block">
          <Search
            size={17}
            className="absolute top-1/2 left-4 -translate-y-1/2 text-white/60"
            aria-hidden="true"
          />
          <input
            className="input w-full pl-11!"
            type="search"
            aria-label={
              vi ? 'Tìm cuộc thi xếp hạng' : 'Find ranked competitions'
            }
            placeholder={
              vi
                ? 'Tên cuộc thi, ban tổ chức hoặc năm'
                : 'Competition, organizer or year'
            }
            value={query}
            maxLength={100}
            onChange={(event) => update('q', event.target.value, true)}
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label={vi ? 'Sắp xếp theo' : 'Sort by'}
            className="flex flex-wrap gap-2"
          >
            {metrics.map((metric) => (
              <button
                key={metric.id}
                type="button"
                onClick={() => update('by', metric.id)}
                aria-pressed={sort === metric.id}
                className={`min-h-10 rounded-full px-3 text-sm ${sort === metric.id ? 'bg-white text-black' : 'bg-white/5 text-white/80 hover:bg-white/10'}`}
              >
                {metric[lang]}
              </button>
            ))}
          </div>
          <p role="status" className="text-sm text-white/65">
            {shown.length} {vi ? 'mùa thi' : 'seasons'}
          </p>
        </div>
      </div>

      {shown.length ? (
        <ol
          className="card divide-y divide-white/10 overflow-hidden"
          aria-label={vi ? 'Xếp hạng theo mùa' : 'Season rankings'}
        >
          {shown.map(({ season, expert, participants, position }) => (
            <li
              key={season.id}
              className="grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-2 gap-y-3 p-3 sm:grid-cols-[2rem_minmax(0,1fr)_minmax(0,19rem)] sm:gap-4 sm:px-5 sm:py-4"
            >
              <span className="text-center font-semibold text-amber-300 tabular-nums">
                {position === null ? '—' : '#' + position}
              </span>
              <div className="min-w-0">
                {season.competitionId ? (
                  <Link
                    to={'/c/' + season.competitionId}
                    state={{ search: '' }}
                    className="font-semibold hover:underline"
                  >
                    {season.title}
                  </Link>
                ) : (
                  <p className="font-semibold">{season.title}</p>
                )}
                <p className="mt-1 text-xs text-white/70">
                  {season.organizer ? season.organizer + ' · ' : ''}
                  {season.year}
                  {season.sample && (vi ? ' · Minh họa' : ' · Demo')}
                </p>
              </div>
              <dl className="col-span-2 grid min-w-0 grid-cols-3 gap-2 rounded-xl bg-black/15 p-2.5 text-sm sm:col-span-1 sm:px-3">
                <div>
                  <dt className="mb-1 text-xs text-white/70">
                    {metrics[0][lang]}
                  </dt>
                  <dd>
                    <Stars score={expert?.stars ?? null} vi={vi} />
                  </dd>
                </div>
                <div>
                  <dt className="mb-1 text-xs text-white/70">
                    {metrics[1][lang]}
                  </dt>
                  <dd>
                    <Stars score={participants.average} vi={vi} />
                    {participants.count > 0 && (
                      <span className="mt-0.5 flex items-start gap-1 text-[11px] text-emerald-200">
                        <BadgeCheck
                          className="mt-0.5 size-3 shrink-0"
                          aria-hidden="true"
                        />
                        {participants.count} {vi ? 'đã xác minh' : 'verified'}
                      </span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="mb-1 text-xs text-white/70">
                    {metrics[2][lang]}
                  </dt>
                  <dd>
                    {season.assessment !== undefined && !expert ? (
                      <span className="text-xs text-amber-200">
                        {vi
                          ? 'Dữ liệu thẩm định không hợp lệ'
                          : 'Invalid assessment data'}
                      </span>
                    ) : expert?.rank ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <span className="rounded-md bg-sky-300/15 px-1.5 text-sky-200">
                          {expert.rank}
                        </span>
                        <span className="text-xs font-normal text-white/70">
                          {expert.score?.toLocaleString(lang)}/100
                        </span>
                      </span>
                    ) : (
                      <>
                        <span className="text-[11px] font-semibold text-white/75">
                          {season.upcoming ? 'NEW' : 'UNRANKED'}
                        </span>
                        <span className="block text-[11px] text-white/65">
                          {season.upcoming
                            ? vi
                              ? 'Chưa có kết quả'
                              : 'No results yet'
                            : expert?.awaitingReview
                              ? vi
                                ? 'Chờ thẩm định'
                                : 'Awaiting review'
                              : expert
                                ? vi
                                  ? 'Chưa đạt chuẩn'
                                  : 'Below requirements'
                                : vi
                                  ? 'Thiếu minh chứng'
                                  : 'Insufficient evidence'}
                        </span>
                      </>
                    )}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ol>
      ) : (
        <div className="card space-y-3 p-6 text-center">
          <p className="text-white/75">
            {vi
              ? 'Không tìm thấy mùa thi phù hợp.'
              : 'No matching competition seasons.'}
          </p>
          <button
            type="button"
            className="btn-ghost min-h-11 px-4"
            onClick={() => update('q', '')}
          >
            {vi ? 'Xóa tìm kiếm' : 'Clear search'}
          </button>
        </div>
      )}

      <details className="card px-4 text-sm">
        <summary className="py-3.5 font-semibold">
          {vi ? 'Cách tính điểm và phân hạng' : 'Scoring and classification'}
        </summary>
        <div className="space-y-3 pb-4 text-white/75">
          <p>
            {vi
              ? 'Sao Chuyên gia bằng điểm bộ tiêu chí chia 20. Sao Người tham gia là trung bình của các đánh giá đã xác minh bằng chứng nhận hoặc email của ban tổ chức.'
              : 'Expert stars are the rubric score divided by 20. Participant stars average reviews verified against a certificate or email from the organizer.'}
          </p>
          <p>
            {vi
              ? 'O-Rank tính 10 tiêu chí, mỗi tiêu chí có bốn chỉ báo cùng trọng số. Mùa thi cần đạt cả 6 điều kiện đầu vào, có đủ minh chứng và được thẩm định để công bố hạng.'
              : 'O-Rank scores 10 criteria with four equally weighted indicators per criterion. All six eligibility checks, complete evidence and a review are required for publication.'}
          </p>
          <ul className="flex flex-wrap gap-2">
            {rubric.map((group) => (
              <li key={group.id} className="chip">
                {group[lang]} · {group.criteria[0] + group.criteria[1]}
              </li>
            ))}
          </ul>
          <p>
            {vi
              ? 'A từ 85, B từ 70, C từ 55 điểm. A/B yêu cầu cả 5 nhóm đạt ít nhất nửa số điểm. C yêu cầu nhóm Học thuật và Hội đồng đạt ít nhất nửa số điểm.'
              : 'A starts at 85, B at 70 and C at 55. A/B require at least half the points in all five groups. C requires at least half in Academic and Judging quality.'}
          </p>
          <a
            href="https://docs.google.com/document/d/1mvHJZGEkOzF3l1WgwO9qCtY-Tq7tmMPpucaw0gzt_Hg/edit?tab=t.c8auttndj7uw"
            target="_blank"
            rel="noreferrer"
            className="text-sky-300 underline"
          >
            {vi ? 'Bộ tiêu chí O-Rank của OOPS!' : 'O-Rank criteria by OOPS!'}
          </a>
        </div>
      </details>
      <ReviewForm />
    </div>
  );
}
