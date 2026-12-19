import { RANK_COLOR, type Rank } from '../lib/orank';

/** Compact O-Rank letter for lists and tables. */
export default function ORankChip({
  rank,
  provisional = false,
  vi = true,
}: {
  rank: Rank;
  provisional?: boolean;
  vi?: boolean;
}) {
  const color = RANK_COLOR[rank];
  const note = provisional ? (vi ? ' (tạm tính)' : ' (provisional)') : '';
  return (
    <span
      title={`O-Rank ${rank}${note}`}
      className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-bold tracking-wide"
      style={{
        color: `color-mix(in srgb, ${color} var(--rank-strength, 100%), black)`,
        border: `1px solid ${color}66`,
        background: `${color}14`,
      }}
    >
      O-Rank {rank}
    </span>
  );
}
