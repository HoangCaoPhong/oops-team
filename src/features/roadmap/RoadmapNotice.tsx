import { ArrowRight, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useT } from '../../lib/i18n';

export default function RoadmapNotice() {
  const { lang } = useT();
  const vi = lang === 'vi';
  return (
    <Link
      to="/roadmap"
      className="card group flex items-start gap-3 p-3.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-panel-2 text-brand">
        <Compass size={19} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block text-sm leading-snug">
          {vi ? 'Bài test lộ trình cá nhân' : 'Personal roadmap test'}
        </strong>
        <span className="mt-1 block text-xs leading-relaxed text-white/60">
          {vi
            ? 'Sắp ứng tuyển? Xem mình còn thiếu kỹ năng gì.'
            : 'Applying soon? Find out which skills to work on.'}
        </span>
        <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand group-hover:underline">
          {vi ? 'Bắt đầu ngay' : 'Take the test now'}{' '}
          <ArrowRight size={13} aria-hidden="true" />
        </span>
      </span>
    </Link>
  );
}
