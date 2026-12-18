import { Check, Minus, X } from 'lucide-react';
import {
  criterionNames,
  gateNames,
  rankRules,
  rubric,
  type Assessment,
  type scoreSeason,
} from '../contest-ranking/scoring';
import { RANK_COLOR } from './shared';

export default function ORankPanel({
  assessment,
  expert,
  vi,
}: {
  assessment?: Assessment;
  expert: ReturnType<typeof scoreSeason>;
  vi: boolean;
}) {
  const l = vi ? 'vi' : 'en';
  const fmt = (n: number) =>
    n.toLocaleString(vi ? 'vi-VN' : 'en-US', { maximumFractionDigits: 2 });
  return (
    <section
      id="o-rank"
      aria-labelledby="o-rank-title"
      className="cd-section scroll-mt-20"
    >
      <h2 id="o-rank-title" className="cd-h2">
        {vi ? 'Phân hạng O-Rank' : 'O-Rank classification'}
      </h2>
      <p className="max-w-[68ch] text-sm leading-6 text-white/70">
        {vi
          ? 'Hội đồng chấm 10 tiêu chí, mỗi tiêu chí có 4 chỉ báo cần minh chứng. Mùa thi phải qua đủ 6 điều kiện đầu vào mới được xếp hạng. Điểm chuyên gia trên 5 sao bằng tổng điểm chia 20.'
          : 'The panel scores 10 criteria, each with 4 evidence indicators. A season must clear all 6 eligibility checks before it is ranked. The expert star score is the total divided by 20.'}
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
                style={{ color: RANK_COLOR[rule.rank] }}
              >
                {rule.rank}
              </span>
              <span className="text-xs leading-5 text-white/75">
                {rule[l]}
                {current && (
                  <span className="block font-semibold text-white">
                    {vi ? 'Hạng của mùa này' : 'This season'}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <div
        tabIndex={0}
        role="region"
        aria-label={vi ? 'Bảng tiêu chí O-Rank' : 'O-Rank criteria table'}
        className="mt-6 overflow-x-auto rounded-2xl border border-white/10"
      >
        <table className="w-full min-w-[560px] text-left text-sm">
          <caption className="sr-only">
            {vi ? 'Bảng tiêu chí O-Rank' : 'O-Rank criteria'}
          </caption>
          <thead className="bg-white/[.04] text-xs text-white/60">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">
                {vi ? 'Nhóm' : 'Group'}
              </th>
              <th scope="col" className="px-4 py-2.5 font-medium">
                {vi ? 'Tiêu chí' : 'Criterion'}
              </th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">
                {vi ? 'Tối đa' : 'Max'}
              </th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">
                {vi ? 'Mùa này' : 'This season'}
              </th>
            </tr>
          </thead>
          <tbody>
            {rubric.map((group) =>
              group.criteria.map((weight, i) => {
                const evidence = assessment?.groups[group.id][i];
                const hits = evidence?.filter((x) => x === 1).length;
                return (
                  <tr
                    key={group.id + i}
                    className={i === 0 ? 'border-t border-white/10' : ''}
                  >
                    {i === 0 && (
                      <th
                        scope="rowgroup"
                        rowSpan={2}
                        className="px-4 py-2.5 align-top font-semibold"
                      >
                        {group[l]}
                        <span className="block text-xs font-normal text-white/60">
                          {group.criteria[0] + group.criteria[1]}{' '}
                          {vi ? 'điểm' : 'pts'}
                        </span>
                      </th>
                    )}
                    <td className="px-4 py-2.5 text-white/80">
                      {criterionNames[group.id][i][l]}
                    </td>
                    <td className="px-4 py-2.5 text-right text-white/60 tabular-nums">
                      {weight}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {evidence && hits !== undefined ? (
                        <span
                          title={`${hits}/4 ${vi ? 'chỉ báo' : 'indicators'}`}
                        >
                          {fmt((weight * hits) / 4)}
                          <span className="ml-1.5 text-xs text-white/60">
                            {hits}/4
                          </span>
                        </span>
                      ) : (
                        <span className="text-white/40">–</span>
                      )}
                    </td>
                  </tr>
                );
              }),
            )}
          </tbody>
          <tfoot className="border-t border-white/15 bg-white/[.03]">
            <tr>
              <th scope="row" colSpan={2} className="px-4 py-2.5 font-semibold">
                {vi ? 'Tổng' : 'Total'}
              </th>
              <td className="px-4 py-2.5 text-right text-white/60 tabular-nums">
                100
              </td>
              <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                {expert?.score != null ? fmt(expert.score) : '–'}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <h3 className="mt-6 text-sm font-semibold">
        {vi ? 'Điều kiện đầu vào' : 'Eligibility checks'}
      </h3>
      <ul className="mt-2 grid gap-x-6 gap-y-1.5 text-sm text-white/75 sm:grid-cols-2">
        {gateNames.map((gate, i) => {
          const state = assessment?.eligibility[i];
          return (
            <li key={gate.en} className="flex items-start gap-2">
              <span className="mt-0.5 shrink-0" aria-hidden="true">
                {state === 1 ? (
                  <Check size={15} className="text-emerald-300" />
                ) : state === 0 ? (
                  <X size={15} className="text-rose-300" />
                ) : (
                  <Minus size={15} className="text-white/40" />
                )}
              </span>
              <span>
                <span className="sr-only">
                  {state === 1
                    ? vi
                      ? 'Đạt: '
                      : 'Met: '
                    : state === 0
                      ? vi
                        ? 'Không đạt: '
                        : 'Not met: '
                      : vi
                        ? 'Chưa đánh giá: '
                        : 'Not assessed: '}
                </span>
                {gate[l]}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
