import { levelFor } from '../../lib/hcore';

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
        color: l.color,
        background: l.color + '14',
      }}
    >
      ◆ {lang === 'vi' ? l.nameVi : l.name}
    </span>
  );
}
