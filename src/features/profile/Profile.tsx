import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ChevronRight,
  Eye,
  MapPin,
  Pencil,
  School,
  Trophy,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { peopleByHandle } from '../../data/people';
import { actions, useStore } from '../../lib/store';
import { creditedResults, personScore } from '../../lib/orank';
import { rankOf, rankRows } from './ranking';
import { useT } from '../../lib/i18n';
import Avatar from '../../components/Avatar';
import LevelBadge from './LevelBadge';
import Achievements from './Achievements';
import { ContactPanel, EditProfile } from './ProfileContact';
import PostCard from './PostCard';
import PostComposer from './PostComposer';
import NotFound from '../../pages/NotFound';

export default function Profile() {
  const { handle } = useParams();
  const [params] = useSearchParams();
  const { t, lang } = useT();
  const vi = lang === 'vi';
  const me = useStore((s) => s.me);
  const posts = useStore((s) => s.posts);
  const following = useStore((s) => s.following);
  const friends = useStore((s) => s.friends);
  const [editing, setEditing] = useState(false);
  const key = handle ?? 'me';
  const editable = !handle;
  const preview = handle === 'me';
  const person = peopleByHandle.get(key);
  const rows = useMemo(() => rankRows(me), [me]);
  if (key !== 'me' && !person) return <NotFound />;

  const tab = ['contact', 'achievements'].includes(params.get('tab') ?? '')
    ? params.get('tab')
    : 'posts';
  const view = person ?? me;
  const contact = person?.contact ?? me;
  const achievements = preview
    ? me.achievements.filter((a) => a.verified)
    : view.achievements;
  const score = personScore(achievements);
  const rank = rankOf(rows, key);
  const myPosts = posts.filter((p) => p.author === key);
  const friend = friends[key];
  const followed = following.includes(key);
  const friendCount = Object.values(friends).filter(
    (f) => f === 'friends',
  ).length;
  const stats = [
    {
      label: vi ? 'Điểm O-Rank' : 'O-Rank points',
      value: score,
      href: '?tab=achievements',
    },
    {
      label: vi ? 'Hạng chung' : 'Overall rank',
      value: '#' + rank + ' / ' + rows.length,
      href: '/leaderboard/people',
    },
    person
      ? {
          label: vi ? 'Người theo dõi' : 'Followers',
          value: person.followers + Number(followed),
        }
      : {
          label: t('friends'),
          value: friendCount,
          href: editable ? '/your-activities' : undefined,
        },
    { label: t('posts'), value: myPosts.length, href: '?tab=posts' },
  ];
  return (
    <div className="mx-auto min-w-0 max-w-5xl space-y-5 pt-4 sm:pt-6">
      {preview && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-blue-500/10 p-3 text-sm text-blue-100">
          <Eye size={18} />
          {vi
            ? 'Chế độ xem của nhà tuyển dụng trên máy này'
            : 'Recruiter preview in this browser'}
          <Link to="/me?tab=contact" className="ml-auto underline">
            {vi ? 'Trở về hồ sơ' : 'Exit preview'}
          </Link>
        </div>
      )}
      <section className="card overflow-hidden">
        <div aria-hidden="true" className="profile-cover h-20 sm:h-28" />
        <div className="relative flex min-w-0 flex-col gap-3 px-4 pb-5 sm:flex-row sm:items-start sm:gap-5 sm:px-6">
          <div className="-mt-10 w-fit shrink-0 rounded-full border-4 border-panel bg-panel">
            <Avatar name={view.name} size={88} />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5 sm:pt-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="min-w-0 text-2xl leading-tight font-bold">
                {view.name}
              </h1>
              <LevelBadge score={score} lang={lang} />
            </div>
            {person && (
              <p className="text-sm text-white/65">
                @{key} · {vi ? 'Hồ sơ mẫu' : 'Demo profile'}
              </p>
            )}
            {view.headline && <p className="text-white/85">{view.headline}</p>}
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/65">
              {view.school && (
                <span className="flex min-w-0 items-center gap-1">
                  <School size={15} className="shrink-0" />
                  {view.school}
                </span>
              )}
              {view.location && (
                <span className="flex min-w-0 items-center gap-1">
                  <MapPin size={15} className="shrink-0" />
                  {view.location}
                </span>
              )}
            </p>
          </div>
          {!preview && (
            <div className="flex flex-wrap items-center gap-2 text-sm sm:max-w-64 sm:justify-end sm:pt-4">
              {editable ? (
                <button
                  onClick={() => setEditing(!editing)}
                  aria-expanded={editing}
                  className="btn-ghost flex min-h-11 items-center gap-2 px-4"
                >
                  <Pencil size={15} />
                  {vi ? 'Sửa hồ sơ' : 'Edit profile'}
                </button>
              ) : (
                <>
                  <button
                    onClick={() => actions.toggleFollow(key)}
                    aria-pressed={followed}
                    className={
                      'min-h-11 px-4 ' + (followed ? 'btn-ghost' : 'btn-white')
                    }
                  >
                    {followed ? t('following') : t('follow')}
                  </button>
                  {friend === 'incoming' ? (
                    <button
                      onClick={() => actions.acceptFriend(key)}
                      className="btn-white min-h-11 px-4"
                    >
                      {t('accept')}
                    </button>
                  ) : friend === 'friends' ? (
                    <button
                      onClick={() => {
                        if (
                          window.confirm(vi ? 'Huỷ kết bạn?' : 'Remove friend?')
                        )
                          actions.removeFriend(key);
                      }}
                      className="btn-ghost flex min-h-11 items-center gap-2 px-4"
                    >
                      <UserCheck size={16} />
                      {t('friends')}
                    </button>
                  ) : friend === 'pending' ? (
                    <button
                      onClick={() => actions.removeFriend(key)}
                      className="btn-ghost min-h-11 px-4"
                    >
                      {vi ? 'Huỷ lời mời' : 'Cancel request'}
                    </button>
                  ) : (
                    <button
                      onClick={() => actions.addFriend(key)}
                      className="btn-ghost flex min-h-11 items-center gap-2 px-4"
                    >
                      <UserPlus size={16} />
                      {t('addFriend')}
                    </button>
                  )}
                  {friend === 'pending' && (
                    <p role="status" className="w-full text-xs text-white/65">
                      {vi
                        ? 'Lời mời đang chờ (demo)'
                        : 'Request pending (demo)'}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 border-t border-white/10 text-center sm:grid-cols-4">
          {stats.map(({ label, value, href }) => {
            const content = (
              <>
                <span className="block text-lg font-bold tabular-nums sm:text-xl">
                  {value}
                </span>
                <span className="text-xs text-white/65">{label}</span>
              </>
            );
            return href ? (
              <Link
                key={label}
                to={href}
                className="p-3 hover:bg-white/5 focus-visible:-outline-offset-4"
              >
                {content}
              </Link>
            ) : (
              <div key={label} className="p-3">
                {content}
              </div>
            );
          })}
        </div>
      </section>

      {editable && editing && (
        <EditProfile me={me} onDone={() => setEditing(false)} />
      )}
      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_285px]">
        <div className="min-w-0 space-y-4">
          <nav
            aria-label={vi ? 'Mục hồ sơ' : 'Profile sections'}
            className="flex min-w-0 gap-1 border-b border-white/10 sm:gap-4"
          >
            {(['posts', 'achievements', 'contact'] as const).map((k) => (
              <Link
                key={k}
                to={'?tab=' + k}
                aria-current={tab === k ? 'page' : undefined}
                className={`flex min-h-11 flex-1 items-center justify-center gap-2 border-b-2 px-1 pb-2 text-center text-sm font-medium sm:flex-none sm:px-3 ${tab === k ? 'border-sky-300 text-sky-200' : 'border-transparent text-white/70 hover:text-white'}`}
              >
                {k === 'contact' ? (vi ? 'Liên hệ' : 'Contact') : t(k)}
                {k === 'achievements' && (
                  <span
                    aria-hidden
                    className="hidden text-xs text-white/60 sm:inline"
                  >
                    {creditedResults(achievements).length}
                  </span>
                )}
              </Link>
            ))}
          </nav>
          {tab === 'posts' && (
            <div className="space-y-3">
              {editable && <PostComposer />}
              {!myPosts.length && (
                <p className="text-sm text-white/60">
                  {vi ? 'Chưa có bài đăng.' : 'No posts yet.'}
                </p>
              )}
              {myPosts.map((p) => (
                <PostCard key={p.id} post={p} preview={preview} />
              ))}
            </div>
          )}
          {tab === 'achievements' && (
            <Achievements list={achievements} editable={editable} />
          )}
          {tab === 'contact' && (
            <ContactPanel editable={editable} contact={contact} />
          )}
        </div>
        <aside className="min-w-0 space-y-4">
          <div className="card min-w-0 space-y-3 p-4">
            <h2 className="font-semibold">{vi ? 'Kỹ năng' : 'Skills'}</h2>
            <div className="flex flex-wrap gap-2">
              {view.skills.length ? (
                view.skills.map((s) => (
                  <span key={s} className="chip">
                    {s}
                  </span>
                ))
              ) : (
                <span className="text-sm text-white/60">—</span>
              )}
            </div>
            <h2 className="pt-2 font-semibold">
              {vi ? 'Đang tìm' : 'Looking for'}
            </h2>
            <p className="text-sm text-white/75">{view.lookingFor || '—'}</p>
          </div>
          <Link
            to="/leaderboard/people"
            className="card flex items-center gap-3 p-4 text-sm hover:border-white/25"
          >
            <Trophy size={18} className="shrink-0 text-amber-300" />
            <span>
              {vi ? 'Bảng xếp hạng O-Rank' : 'O-Rank leaderboard'}
              <small className="mt-1 block text-white/65">
                {vi ? 'Thang điểm thử nghiệm' : 'Provisional rules'}
              </small>
            </span>
            <ChevronRight size={16} className="ml-auto shrink-0" />
          </Link>
        </aside>
      </div>
    </div>
  );
}
