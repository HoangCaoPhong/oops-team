const COLORS = [
  '#7c3aed',
  '#2563eb',
  '#be185d',
  '#047857',
  '#b45309',
  '#0e7490',
  '#4f46e5',
];

export default function Avatar({
  name,
  size = 40,
}: {
  name: string;
  size?: number;
}) {
  const parts = name
    .replace(/\(.*\)/, '')
    .trim()
    .split(/\s+/);
  const initials = (
    (parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')
  ).toUpperCase();
  const color =
    COLORS[
      [...name].reduce((s, ch) => s + ch.charCodeAt(0), 0) % COLORS.length
    ];
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{
        width: size,
        height: size,
        background: color,
        fontSize: size * 0.38,
      }}
      aria-hidden
    >
      {initials || '?'}
    </div>
  );
}
