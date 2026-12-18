import type { Rank } from '../contest-ranking/scoring';
import SectionLink from './SectionLink';
import { formatRankPoints, RANK_COLOR } from './shared';

/** A crest-like tile: the rank letter is the loudest thing on the page header. */
export default function ORankBadge({
  rank,
  score,
  vi,
  demo,
  provisional = false,
}: {
  rank: Rank | null;
  score: number | null;
  vi: boolean;
  demo: boolean;
  provisional?: boolean;
}) {
  const color = rank ? RANK_COLOR[rank] : '#8b8f98';
  const points = score === null ? null : formatRankPoints(score, vi);
  const demoLabel = vi ? 'Minh họa' : 'Demo';
  const pending = vi ? 'Tạm tính' : 'Provisional';
  const description = rank
    ? `O-Rank ${rank}${points !== null ? `, ${points}/100` : provisional ? `, ${pending.toLowerCase()}` : ''}`
    : vi
      ? 'O-Rank: chưa xếp hạng'
      : 'O-Rank: unranked';
  const label = demo ? `${description} · ${demoLabel}` : description;
  return (
    <SectionLink
      hash="#o-rank"
      aria-label={label}
      title={label}
      className="orank-crest relative flex shrink-0 flex-col items-center justify-center rounded-[18px] text-center"
      style={{ ['--rank' as string]: color }}
    >
      <span
        className="text-[10px] leading-none font-semibold tracking-wide"
        style={{ color }}
      >
        O-Rank
      </span>
      <span className="orank-letter font-extrabold" style={{ color }}>
        {rank ?? '–'}
      </span>
      <span className="text-[10px] leading-none text-white/60 tabular-nums">
        {rank && points !== null
          ? `${points}/100`
          : rank && provisional
            ? pending
            : vi
              ? 'Chưa xếp'
              : 'Unranked'}
      </span>
      {demo && (
        <span className="absolute top-full mt-1.5 whitespace-nowrap text-xs font-semibold text-amber-200">
          {demoLabel}
        </span>
      )}
    </SectionLink>
  );
}
