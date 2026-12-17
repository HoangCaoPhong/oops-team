import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
import { useT } from '../../lib/i18n';

// Mirrors the public projects page on hustly.space (two listed projects on 17/12/2026).
const PROJECTS = [
  {
    id: 'qa',
    name: 'Dự án Thử Nghiệm QA Hustly 2026',
    owner: 'Hustly Test 1',
    status: 'Active',
    recruiting: true,
    desc: 'Dự án thử nghiệm QA kiểm tra luồng tạo dự án và mời thành viên.',
    duration: '1-2 weeks',
    roles: ['QA Tester 0/1'],
    members: '1/2',
    followers: 0,
  },
  {
    id: 't2',
    name: 'Test2',
    owner: 'Hustly Test 4',
    status: 'Active',
    recruiting: false,
    desc: 'Competition for student',
    duration: 'Custom',
    roles: [],
    members: '1/1',
    followers: 0,
  },
];

export default function Projects() {
  const { lang } = useT();
  const [onlyOpen, setOnlyOpen] = useState(false);
  const list = PROJECTS.filter((p) => !onlyOpen || p.recruiting);
  const stats = [
    [
      PROJECTS.length,
      lang === 'vi' ? 'Dự án đang hoạt động' : 'Active projects',
    ],
    [
      PROJECTS.reduce((s, p) => s + p.roles.length, 0),
      lang === 'vi' ? 'Vị trí đang tuyển' : 'Open roles right now',
    ],
    [
      PROJECTS.filter((p) => p.recruiting).length,
      lang === 'vi' ? 'Đội đang hình thành' : 'Teams still forming',
    ],
  ] as const;
  return (
    <div className="space-y-6 pt-6">
      <h1 className="text-2xl font-bold">
        {lang === 'vi' ? 'Dự án' : 'Projects'}
      </h1>
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map(([n, label]) => (
          <div key={label} className="card p-5">
            <p className="text-3xl font-extrabold">{n}</p>
            <p className="text-white/60">{label}</p>
          </div>
        ))}
      </div>
      <div className="card flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-lg font-semibold">
            {lang === 'vi'
              ? 'Bạn đang tìm đồng đội?'
              : 'Looking for teammates?'}
          </p>
          <p className="text-white/65">
            {lang === 'vi'
              ? 'Thử tìm theo kỹ năng, sau đó xem thành tích của từng người.'
              : 'Search by skill and check past competition results.'}
          </p>
        </div>
        <Link to="/leaderboard" className="btn-white px-5 py-2 text-center">
          {lang === 'vi' ? 'Tìm đồng đội' : 'Find teammates'}
        </Link>
      </div>
      <label className="flex items-center gap-2 text-white/70">
        <input
          type="checkbox"
          className="accent-blue-500"
          checked={onlyOpen}
          onChange={() => setOnlyOpen(!onlyOpen)}
        />
        {lang === 'vi' ? 'Chỉ dự án đang tuyển' : 'Recruiting only'}
      </label>
      <p className="text-white/60">
        {lang === 'vi'
          ? `Hiển thị ${list.length} dự án`
          : `Showing ${list.length} projects`}
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {list.map((p) => (
          <article key={p.id} className="card space-y-3 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">{p.name}</h2>
                <p className="text-sm text-white/55">{p.owner}</p>
              </div>
              <div className="flex gap-2 text-xs">
                <span className="rounded-full border border-emerald-500/40 px-2 py-0.5 text-emerald-400">
                  {p.status}
                </span>
                <span className="rounded-full border border-white/20 px-2 py-0.5">
                  {p.recruiting ? 'Open' : 'Closed'}
                </span>
              </div>
            </div>
            <p className="text-white/75">{p.desc}</p>
            <div className="flex flex-wrap gap-2">
              <span className="chip">{p.duration}</span>
              {p.roles.map((r) => (
                <span key={r} className="chip">
                  {r}
                </span>
              ))}
            </div>
            <p className="flex items-center gap-2 text-sm text-white/55">
              <Users size={15} /> {p.members} members · {p.followers} followers
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}
