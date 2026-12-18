import { Link } from 'react-router-dom';
import { people, peopleByHandle } from '../../data/people';
import { actions, useStore } from '../../lib/store';
import { useT } from '../../lib/i18n';
import Avatar from '../../components/Avatar';
import PostCard from './PostCard';
import PostComposer from './PostComposer';

export default function Activities() {
  const { t, lang } = useT();
  const posts = useStore((s) => s.posts);
  const following = useStore((s) => s.following);
  const friends = useStore((s) => s.friends);
  const circle = new Set([
    'me',
    ...following,
    ...Object.entries(friends)
      .filter(([, v]) => v === 'friends')
      .map(([k]) => k),
  ]);
  const feed = posts
    .filter((p) => circle.has(p.author))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const incoming = Object.entries(friends)
    .filter(([, v]) => v === 'incoming')
    .map(([k]) => peopleByHandle.get(k))
    .filter(Boolean);
  const sent = people.filter((p) => friends[p.handle] === 'pending');
  const connections = people.filter(
    (p) => following.includes(p.handle) || friends[p.handle] === 'friends',
  );
  const suggestions = people
    .filter((p) => !following.includes(p.handle) && !friends[p.handle])
    .slice(0, 4);

  return (
    <div className="mx-auto grid max-w-5xl gap-6 pt-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <h1 className="text-2xl font-extrabold">{t('activities')}</h1>
        <PostComposer />
        {feed.length === 0 ? (
          <p className="text-white/55">
            {lang === 'vi'
              ? 'Theo dõi vài người để thấy bài đăng của họ ở đây.'
              : 'Follow a few people to see their posts here.'}
          </p>
        ) : (
          feed.map((p) => <PostCard key={p.id} post={p} />)
        )}
      </div>
      <aside className="min-w-0 space-y-4">
        {incoming.length > 0 && (
          <div className="card space-y-3 p-4">
            <h2 className="font-semibold">
              {lang === 'vi' ? 'Lời mời kết bạn' : 'Friend requests'}
            </h2>
            {incoming.map((p) => (
              <div
                key={p!.handle}
                className="flex flex-wrap items-center gap-2"
              >
                <Avatar name={p!.name} size={32} />
                <Link
                  to={`/u/${p!.handle}`}
                  className="min-w-0 flex-1 text-sm hover:underline"
                >
                  {p!.name}
                </Link>
                <button
                  onClick={() => actions.acceptFriend(p!.handle)}
                  className="btn-white min-h-10 px-3 py-1 text-xs"
                >
                  {t('accept')}
                </button>
                <button
                  onClick={() => actions.removeFriend(p!.handle)}
                  className="btn-ghost min-h-10 px-3 py-1 text-xs"
                >
                  {lang === 'vi' ? 'Bỏ qua' : 'Ignore'}
                </button>
              </div>
            ))}
          </div>
        )}
        {sent.length > 0 && (
          <section className="card space-y-3 p-4">
            <h2 className="font-semibold">
              {lang === 'vi' ? 'Lời mời đang chờ' : 'Pending invitations'}
            </h2>
            {sent.map((p) => (
              <div key={p.handle} className="flex items-center gap-2">
                <Avatar name={p.name} size={32} />
                <Link
                  to={'/u/' + p.handle}
                  className="min-w-0 flex-1 text-sm hover:underline"
                >
                  {p.name}
                </Link>
                <button
                  onClick={() => actions.removeFriend(p.handle)}
                  className="btn-ghost min-h-10 px-3 text-xs"
                >
                  {lang === 'vi' ? 'Huỷ lời mời' : 'Cancel request'}
                </button>
              </div>
            ))}
          </section>
        )}
        {!!connections.length && (
          <section className="card space-y-2 p-4">
            <h2 className="font-semibold">
              {lang === 'vi' ? 'Kết nối của bạn' : 'Your connections'}
            </h2>
            {connections.map((p) => (
              <div key={p.handle} className="flex items-center gap-2 py-1">
                <Avatar name={p.name} size={32} />
                <div className="min-w-0 flex-1">
                  <Link
                    to={'/u/' + p.handle}
                    className="text-sm hover:underline"
                  >
                    {p.name}
                  </Link>
                  <p className="text-xs text-white/65">
                    {[
                      friends[p.handle] === 'friends' && t('friends'),
                      following.includes(p.handle) && t('following'),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>
            ))}
          </section>
        )}
        <div className="card space-y-3 p-4">
          <h2 className="font-semibold">
            {lang === 'vi' ? 'Gợi ý theo dõi' : 'People to follow'}
          </h2>
          {suggestions.length === 0 && (
            <p className="text-sm text-white/60">
              {lang === 'vi' ? 'Chưa có gợi ý mới.' : 'No new suggestions.'}
            </p>
          )}
          {suggestions.map((p) => (
            <div key={p.handle} className="flex flex-wrap items-center gap-2">
              <Avatar name={p.name} size={32} />
              <div className="min-w-0 flex-1">
                <Link
                  to={`/u/${p.handle}`}
                  className="block truncate text-sm hover:underline"
                >
                  {p.name}
                </Link>
                <p className="truncate text-xs text-white/60">{p.headline}</p>
              </div>
              <button
                onClick={() => actions.toggleFollow(p.handle)}
                className="btn-white min-h-10 px-3 py-1 text-xs"
              >
                {t('follow')}
              </button>
            </div>
          ))}
        </div>
        <div className="card p-4 text-sm text-white/60">
          <p className="mb-2">
            {lang === 'vi'
              ? 'Các kết nối là mô phỏng trong trình duyệt này. Không có lời mời thật được gửi đi.'
              : 'Connections are simulated in this browser. No invitations are sent.'}
          </p>
          {lang === 'vi'
            ? `Đang theo dõi ${following.length} · Bạn bè ${Object.values(friends).filter((v) => v === 'friends').length}`
            : `Following ${following.length} · Friends ${Object.values(friends).filter((v) => v === 'friends').length}`}
        </div>
      </aside>
    </div>
  );
}
