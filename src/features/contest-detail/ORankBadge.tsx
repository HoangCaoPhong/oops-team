import type { Rank } from '../contest-ranking/scoring';
import { RANK_COLOR } from './shared';

/** A crest-like tile: the rank letter is the loudest thing on the page header. */
export default function ORankBadge({
  rank,
  score,
  vi,
}: {
  rank: Rank | null;
  score: number | null;
  vi: boolean;
}) {
  const color = rank ? RANK_COLOR[rank] : '#8b8f98';
  const points = score === null ? null : Math.round(score);
  const label = rank
    ? `O-Rank ${rank}${points !== null ? `, ${points}/100` : ''}`
    : vi
      ? 'O-Rank: chưa xếp hạng'
      : 'O-Rank: unranked';
  return (
    <a
      href="#o-rank"
      aria-label={label}
      title={label}
      className="orank-crest flex shrink-0 flex-col items-center justify-center rounded-[18px] text-center"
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
          : vi
            ? 'Chưa xếp'
            : 'Unranked'}
      </span>
    </a>
  );
}
