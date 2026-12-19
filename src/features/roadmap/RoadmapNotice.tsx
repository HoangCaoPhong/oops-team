import { ArrowRight, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useT } from '../../lib/i18n';
import './roadmap-notice.css';

export default function RoadmapNotice() {
  const { lang } = useT();
  const vi = lang === 'vi';
  return (
    <Link
      to="/roadmap"
      className="roadmap-notice flex items-start gap-3 rounded-2xl border p-3.5"
    >
      <span className="roadmap-notice-icon grid size-9 shrink-0 place-items-center rounded-lg">
        <Compass size={19} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block text-sm leading-snug">
          {vi ? 'Bài test lộ trình cá nhân' : 'Personal roadmap test'}
        </strong>
        <span className="roadmap-notice-copy mt-1 block text-xs leading-relaxed">
          {vi
            ? 'Sắp ứng tuyển? Xem mình còn thiếu kỹ năng gì.'
            : 'Applying soon? Find out which skills to work on.'}
        </span>
        <span className="roadmap-notice-action mt-2 inline-flex items-center gap-1 text-xs font-semibold">
          {vi ? 'Bắt đầu ngay' : 'Take the test now'}{' '}
          <ArrowRight size={13} aria-hidden="true" />
        </span>
      </span>
    </Link>
  );
}
