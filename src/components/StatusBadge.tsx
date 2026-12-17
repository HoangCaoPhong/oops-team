const STYLE: Record<string, string> = {
  Open: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
  Ongoing: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  Upcoming: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  Completed: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/40',
};
const VI: Record<string, string> = {
  Open: 'Đang mở',
  Ongoing: 'Đang diễn ra',
  Upcoming: 'Sắp mở',
  Completed: 'Đã kết thúc',
};

export default function StatusBadge({
  status,
  lang,
}: {
  status: string;
  lang: 'vi' | 'en';
}) {
  return (
    <span
      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STYLE[status] ?? STYLE.Completed}`}
    >
      {lang === 'vi' ? (VI[status] ?? status) : status}
    </span>
  );
}
