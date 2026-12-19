import { levelFor } from '../../lib/orank';

export default function LevelBadge({
  score,
  lang,
}: {
  score: number;
  lang: 'vi' | 'en';
}) {
  const l = levelFor(score);
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
      style={{
        borderColor: l.color + '66',
        color: `color-mix(in srgb, ${l.color} var(--rank-strength, 100%), black)`,
        background: l.color + '14',
      }}
    >
      ◆ {lang === 'vi' ? l.nameVi : l.name}
    </span>
  );
}
