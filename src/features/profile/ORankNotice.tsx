import { Info } from 'lucide-react';
import {
  ORANK_IS_PROVISIONAL,
  RESULTS,
  RESULT_VI,
  RESULT_WEIGHT,
  RANK_POINTS,
} from '../../lib/orank';
import { useT } from '../../lib/i18n';

export default function ORankNotice({
  compact = false,
}: {
  compact?: boolean;
}) {
  const { lang } = useT();
  const vi = lang === 'vi';
  if (!ORANK_IS_PROVISIONAL) return null;
  return (
    <details className="rounded-xl border border-amber-300/20 bg-amber-400/5 px-4 text-sm">
      <summary className="flex min-h-12 items-center gap-2 py-2 text-amber-100">
        <Info size={16} className="shrink-0" />
        <span className="flex-1">
          {vi
            ? 'O-Rank đang dùng thang điểm thử nghiệm'
            : 'O-Rank uses provisional scoring'}
        </span>
        <span className="text-xs underline">
          {vi ? 'Cách tính' : 'Scoring'}
        </span>
      </summary>
      <p className="pb-3 leading-relaxed text-white/75">
        {vi
          ? 'Cuộc thi đã thẩm định dùng hạng O-Rank theo bộ tiêu chí. Cuộc thi chưa thẩm định được tạm xếp: quốc tế là A, có từ 100 người đăng ký hoặc giải nhất từ 10 triệu đồng là B, còn lại là C. Điểm bằng điểm hạng nhân hệ số giải, làm tròn đến số nguyên. Mỗi cuộc thi mỗi năm chỉ tính giải đã duyệt cao nhất. Việc duyệt chỉ là mô phỏng.'
          : 'Assessed contests use their O-Rank from the rubric. Others get a provisional rank: international contests are A, those with at least 100 entrants or a top prize of at least VND 10 million are B, the rest are C. Multiply rank points by the award weight and round to a whole number. Only the highest approved result per competition per year counts. Approval is simulated.'}
      </p>
      <div className="flex flex-wrap gap-2 pb-4">
        {(['A', 'B', 'C'] as const).map((t) => (
          <span key={t} className="chip">
            O-Rank {t} · {RANK_POINTS[t]}
          </span>
        ))}
        {!compact &&
          RESULTS.map((r) => (
            <span key={r} className="chip">
              {vi ? RESULT_VI[r] : r} ×{RESULT_WEIGHT[r]}
            </span>
          ))}
      </div>
    </details>
  );
}
