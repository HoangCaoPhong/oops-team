import { ChevronDown } from 'lucide-react';
import { criteria, gateNames } from '../contest-ranking/orankContent';
import {
  rankRules,
  rubric,
  type Assessment,
  type scoreSeason,
} from '../contest-ranking/scoring';
import { formatRankPoints, RANK_COLOR } from './shared';

function EvidenceState({
  value,
  vi,
}: {
  value: Assessment['eligibility'][number] | undefined;
  vi: boolean;
}) {
  if (value === 1)
    return <span className="text-emerald-300">{vi ? 'Đạt' : 'Met'}</span>;
  if (value === 0)
    return (
      <span className="text-rose-300">{vi ? 'Không đạt' : 'Not met'}</span>
    );
  if (value === null)
    return (
      <span className="text-amber-200">
        {vi ? 'Chờ xác minh' : 'Pending verification'}
      </span>
    );
  return (
    <span className="text-white/60">
      {vi ? 'Chưa đánh giá' : 'Not assessed'}
    </span>
  );
}

export default function ORankPanel({
  assessment: input,
  expert,
  vi,
}: {
  assessment?: Assessment;
  expert: ReturnType<typeof scoreSeason>;
  vi: boolean;
}) {
  // This panel currently receives only the fictional assessments from insights.ts.
  const assessment = expert ? input : undefined;
  const l = vi ? 'vi' : 'en';
  const fmt = (n: number) => formatRankPoints(n, vi);
  return (
    <section
      id="o-rank"
      tabIndex={-1}
      aria-labelledby="o-rank-title"
      className="cd-section scroll-mt-20"
    >
      <h2 id="o-rank-title" className="cd-h2">
        {vi ? 'Phân hạng O-Rank' : 'O-Rank classification'}
      </h2>
      <p className="mb-2 text-sm font-semibold text-amber-200">
        {assessment ? (
          <>
            {vi ? 'Dữ liệu minh họa' : 'Demo data'}
            {!assessment.reviewed
              ? vi
                ? ' · Chưa thẩm định'
                : ' · Not yet reviewed'
              : expert?.awaitingReview
                ? vi
                  ? ' · Chờ xác minh'
                  : ' · Pending verification'
                : vi
                  ? ' · Kết quả thẩm định mô phỏng'
                  : ' · Simulated review result'}
          </>
        ) : input !== undefined ? (
          vi ? (
            'Dữ liệu thẩm định không hợp lệ'
          ) : (
            'Invalid assessment data'
          )
        ) : vi ? (
          'Chưa có dữ liệu thẩm định'
        ) : (
          'No assessment data'
        )}
      </p>
      <p className="max-w-[68ch] text-sm leading-6 text-white/70">
        {vi
          ? 'Mùa thi phải đáp ứng cả 6 điều kiện mới được xét hạng. Điểm chuyên gia trên thang 5 sao bằng tổng điểm chia 20.'
          : 'A season must meet all 6 eligibility checks to qualify for ranking. The expert rating out of 5 is the total divided by 20.'}
      </p>

      <ul className="mt-5 grid gap-2 sm:grid-cols-3">
        {rankRules.map((rule) => {
          const current = expert?.rank === rule.rank;
          return (
            <li
              key={rule.rank}
              aria-current={current ? 'true' : undefined}
              className="flex items-center gap-3 rounded-2xl border p-3"
              style={{
                borderColor: current
                  ? RANK_COLOR[rule.rank] + 'aa'
                  : 'rgb(255 255 255 / .1)',
                background: current ? RANK_COLOR[rule.rank] + '14' : undefined,
              }}
            >
              <span
                className="w-8 text-center text-3xl leading-none font-extrabold"
                style={{
                  color: `color-mix(in srgb, ${RANK_COLOR[rule.rank]} var(--rank-strength, 100%), black)`,
                }}
              >
                {rule.rank}
              </span>
              <span className="text-xs leading-5 text-white/75">
                {rule[l]}
                {current && (
                  <span className="block font-semibold text-white">
                    {vi ? 'Hạng minh họa' : 'Demo rank'}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <h3 className="mt-6 text-base font-semibold">
        {vi ? '6 điều kiện xét hạng' : '6 eligibility checks'}
      </h3>
      <ol className="mt-2 grid gap-x-6 text-sm sm:grid-cols-2">
        {gateNames.map((gate, i) => (
          <li
            key={gate.vi}
            className="flex items-baseline gap-2 border-b border-white/10 py-2.5"
          >
            <span className="text-xs text-white/60 tabular-nums">0{i + 1}</span>
            <span className="flex-1 text-white/85">{gate[l]}</span>
            <span className="max-w-[30%] text-right text-xs font-medium">
              <EvidenceState value={assessment?.eligibility[i]} vi={vi} />
            </span>
          </li>
        ))}
      </ol>

      <h3 className="mt-6 text-base font-semibold">
        {vi ? '10 tiêu chí · 40 chỉ báo' : '10 criteria · 40 indicators'}
      </h3>
      <p className="mt-1 text-sm text-white/70">
        {vi
          ? 'Mở từng tiêu chí để xem 4 chỉ báo có trọng số bằng nhau. Khi thiếu minh chứng, chỉ báo chờ xác minh và tiêu chí chưa có điểm.'
          : 'Expand each criterion to see its 4 equally weighted indicators. Missing evidence leaves an indicator pending and its criterion unscored.'}
      </p>
      <div className="mt-4 overflow-hidden rounded-2xl border border-white/10 text-sm">
        {rubric.map((group) => (
          <div key={group.id}>
            <h4 className="flex justify-between gap-3 bg-white/[.06] px-3 py-2.5 font-semibold sm:px-4">
              {group[l]}
              <span className="shrink-0 text-white/75">
                {group.criteria[0] + group.criteria[1]} {vi ? 'điểm' : 'pts'}
              </span>
            </h4>
            {group.criteria.map((weight, i) => {
              const criterion = criteria[group.id][i];
              const code = group.id + (i + 1);
              const evidence = assessment?.groups[group.id][i];
              const pending = evidence?.includes(null);
              const hits = evidence?.filter((value) => value === 1).length;
              return (
                <details key={code} className="group border-t border-white/10">
                  <summary className="flex min-h-12 list-none items-center gap-2 px-3 py-3 hover:bg-white/5 focus-visible:-outline-offset-2 sm:gap-4 sm:px-4 [&::-webkit-details-marker]:hidden">
                    <span className="w-8 shrink-0 text-xs font-semibold text-sky-300">
                      {code}
                    </span>
                    <span className="flex-1 font-medium">{criterion[l]}</span>
                    <span className="max-w-[32%] text-right text-sm tabular-nums">
                      {pending ? (
                        <span className="text-xs text-amber-200">
                          {vi ? 'Chờ xác minh' : 'Pending verification'}
                        </span>
                      ) : (
                        <>
                          {hits === undefined ? '–' : fmt((weight * hits) / 4)}
                          <span className="text-white/60">/{weight}</span>
                        </>
                      )}
                    </span>
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className="shrink-0 text-white/65 group-open:rotate-180"
                    />
                  </summary>
                  <div className="bg-white/[.02] px-3 pb-3 sm:pr-12 sm:pl-16">
                    <p className="py-2 text-xs text-white/65">
                      {vi ? 'Tối đa' : 'Maximum'} {weight} · {fmt(weight / 4)}{' '}
                      {vi ? 'điểm mỗi chỉ báo' : 'pts per indicator'}
                      {!pending &&
                        hits !== undefined &&
                        (vi ? ` · Đạt ${hits}/4` : ` · ${hits}/4 met`)}
                    </p>
                    <ol className="divide-y divide-white/10">
                      {criterion.indicators.map((indicator, j) => (
                        <li
                          key={indicator.vi}
                          className="flex items-baseline justify-between gap-3 py-2"
                        >
                          <span className="text-white/85">{indicator[l]}</span>
                          <span className="w-1/3 shrink-0 text-right text-xs font-medium sm:w-40">
                            <EvidenceState value={evidence?.[j]} vi={vi} />
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </details>
              );
            })}
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-white/15 px-3 py-3 font-semibold tabular-nums sm:px-4">
          <span>{vi ? 'Tổng' : 'Total'}</span>
          <span>{expert?.score != null ? fmt(expert.score) : '–'}/100</span>
        </div>
      </div>
      <p className="mt-3 text-xs leading-5 text-white/60">
        {vi
          ? 'Nguồn · OOPS!_Tiêu chí xét O-Rank.pdf · Điều kiện và ngưỡng hạng tr. 1 · OC, AQ, JQ tr. 2 · SC, EI tr. 3.'
          : 'Source · OOPS!_Tiêu chí xét O-Rank.pdf (Vietnamese) · Checks and thresholds p. 1 · OC, AQ, JQ p. 2 · SC, EI p. 3.'}
      </p>
    </section>
  );
}
