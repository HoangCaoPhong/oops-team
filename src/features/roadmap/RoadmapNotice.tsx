import { ArrowRight, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useT } from '../../lib/i18n';

export default function RoadmapNotice() {
  const { lang } = useT();
  const vi = lang === 'vi';
  return (
    <Link
      to="/roadmap"
      className="group flex items-start gap-3 rounded-2xl border border-indigo-300/35 bg-[#20223b] p-3.5 text-[#f5f5ff] hover:border-indigo-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-200"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-indigo-300/15 text-indigo-200">
        <Compass size={19} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block text-sm leading-snug">
          {vi ? 'Bài test lộ trình cá nhân' : 'Personal roadmap test'}
        </strong>
        <span className="mt-1 block text-xs leading-relaxed text-[#cbd5e1]">
          {vi ? 'Demo Khoa học dữ liệu · Intern' : 'Data Science · Intern demo'}
        </span>
        <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-200">
          {vi ? 'Làm bài test' : 'Take the test'}{' '}
          <ArrowRight size={13} aria-hidden="true" />
        </span>
      </span>
    </Link>
  );
}
