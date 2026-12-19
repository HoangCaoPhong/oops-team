import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Trophy } from 'lucide-react';
import { useStore } from '../../lib/store';
import { useT } from '../../lib/i18n';
import { peopleByHandle } from '../../data/people';
import { rankOf, rankRows } from './ranking';
import { normalize } from '../../lib/search';
import Avatar from '../../components/Avatar';
import LevelBadge from './LevelBadge';
import ORankNotice from './ORankNotice';

export default function Leaderboard() {
  const { lang } = useT();
  const vi = lang === 'vi';
  const me = useStore((s) => s.me);
  const following = useStore((s) => s.following);
  const [params, setParams] = useSearchParams();
  const query = (params.get('q') ?? '').slice(0, 100);
  const terms = normalize(query).split(' ').filter(Boolean);
  const scope =
    params.get('scope') === 'following'
      ? 'following'
      : params.get('scope') === 'hanoi'
        ? 'hanoi'
        : 'all';
  const rows = useMemo(() => rankRows(me), [me]);
  function update(text: string, next: string, replace = false) {
    const url = new URLSearchParams();
    if (text) url.set('q', text);
    if (next !== 'all') url.set('scope', next);
    setParams(url, { replace });
  }
  const shown = rows.filter((r) => {
    if (scope === 'following' && !r.isMe && !following.includes(r.handle))
      return false;
    if (
      scope === 'hanoi' &&
      normalize(r.location).replace(/ /g, '') !== 'hanoi'
    )
      return false;
    const person = peopleByHandle.get(r.handle) ?? me;
    const achievements = person.achievements
      .filter((a) => a.verified)
      .map((a) => a.title);
    const text = normalize(
      [
        r.name,
        r.handle,
        r.school,
        r.location,
        ...person.skills,
        ...achievements,
      ].join(' '),
    );
    return terms.every((term) => text.includes(term));
  });

  return (
    <div className="mx-auto min-w-0 max-w-4xl space-y-5 pt-5">
      <div className="flex items-start gap-3">
        <Trophy size={26} className="mt-1 shrink-0 text-amber-300" />
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">
            {vi ? 'Bảng xếp hạng người thi' : 'Competitor leaderboard'}
          </h1>
          <p className="mt-1 text-sm text-white/70">
            {vi
              ? 'Xếp hạng chung theo điểm O-Rank. Các hồ sơ mẫu là hư cấu.'
              : 'Overall rank by O-Rank points. Sample profiles are fictional.'}
          </p>
        </div>
      </div>
      <div className="space-y-3">
        <label className="relative block">
          <Search
            size={17}
            className="absolute top-1/2 left-4 -translate-y-1/2 text-white/60"
          />
          <input
            type="search"
            name="q"
            aria-label={vi ? 'Tìm người thi' : 'Find competitors'}
            className="input w-full py-3 pr-4 pl-11"
            value={query}
            maxLength={100}
            onChange={(e) => update(e.target.value, scope, true)}
            placeholder={
              vi ? 'Tên, kỹ năng hoặc cuộc thi' : 'Name, skill or competition'
            }
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['all', vi ? 'Tất cả' : 'Everyone'],
              ['following', vi ? 'Đang theo dõi' : 'Following'],
              ['hanoi', 'Hà Nội'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => update(query, k)}
              aria-pressed={scope === k}
              className={`min-h-10 rounded-full px-3 text-sm ${scope === k ? 'bg-white text-black' : 'bg-white/5 text-white/80 hover:bg-white/10'}`}
            >
              {label}
            </button>
          ))}
          <p role="status" className="ml-auto text-sm text-white/65">
            {shown.length} {vi ? 'hồ sơ' : 'profiles'}
          </p>
        </div>
      </div>
      <ORankNotice />
      {!shown.length && (
        <div className="card space-y-3 p-6 text-center">
          <p>
            {vi ? 'Không tìm thấy hồ sơ phù hợp.' : 'No matching profiles.'}
          </p>
          <button
            className="btn-ghost min-h-11 px-4"
            onClick={() => update('', 'all')}
          >
            {vi ? 'Xem tất cả' : 'Show everyone'}
          </button>
        </div>
      )}
      <ol
        className="card divide-y divide-white/10 overflow-hidden"
        hidden={!shown.length}
      >
        {shown.map((r) => {
          const rank = rankOf(rows, r.handle);
          const href = r.isMe ? '/me' : '/u/' + r.handle;
          const desc = [r.school, r.location].filter(Boolean).join(' · ');
          return (
            <li
              key={r.handle}
              className={`flex items-center gap-2 px-3 py-4 sm:gap-4 sm:px-5 ${r.isMe ? 'bg-brand/10' : ''}`}
            >
              <span
                className={`w-7 shrink-0 text-center text-base font-semibold tabular-nums ${rank <= 3 ? 'text-amber-300' : 'text-white/70'}`}
              >
                #{rank}
              </span>
              <Avatar name={r.name} size={36} />
              <div className="min-w-0 flex-1">
                <Link
                  to={href}
                  className="text-[15px] font-semibold hover:underline sm:text-base"
                >
                  {r.name}
                </Link>
                {desc && (
                  <p className="truncate text-xs text-white/65 sm:text-sm">
                    {desc}
                  </p>
                )}
                <span className="mt-1 block sm:hidden">
                  <LevelBadge score={r.score} lang={lang} />
                </span>
              </div>
              <Link
                to={href + '?tab=achievements'}
                aria-label={
                  (vi ? 'Thành tích của ' : 'Results for ') +
                  r.name +
                  ' · ' +
                  r.score +
                  (vi ? ' điểm O-Rank' : ' O-Rank points')
                }
                className="flex min-h-11 items-center gap-4 text-right hover:text-sky-300"
              >
                <div className="hidden text-sm text-white/70 sm:block">
                  {r.verifiedCount} {vi ? 'đã duyệt' : 'approved'}
                  {r.pendingCount > 0 && (
                    <span className="block text-xs text-amber-300">
                      {r.pendingCount} {vi ? 'chờ duyệt' : 'pending'}
                    </span>
                  )}
                </div>
                <div className="hidden sm:block">
                  <LevelBadge score={r.score} lang={lang} />
                </div>
                <div className="w-12 text-lg font-bold tabular-nums">
                  {r.score}
                  <span className="block text-[10px] leading-4 font-medium text-white/60">
                    O-Rank
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>
      <p className="text-sm text-white/65">
        {vi
          ? 'Bộ lọc giữ nguyên hạng chung. Người bằng điểm cùng hạng.'
          : 'Filters preserve overall rank. Equal scores share a rank.'}
      </p>
    </div>
  );
}
