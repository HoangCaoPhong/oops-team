import { Link } from 'react-router-dom';
import { Heart, Trash2 } from 'lucide-react';
import type { Post } from '../../data/people';
import { peopleByHandle } from '../../data/people';
import { byId } from '../../data';
import { actions, useStore } from '../../lib/store';
import { timeAgo } from '../../lib/format';
import { useT } from '../../lib/i18n';
import Avatar from '../../components/Avatar';

export default function PostCard({
  post,
  preview = false,
}: {
  post: Post;
  preview?: boolean;
}) {
  const { lang } = useT();
  const liked = useStore((s) => s.liked.includes(post.id));
  const meName = useStore((s) => s.me.name);
  const isMe = post.author === 'me';
  const author = isMe
    ? { name: meName, handle: 'me' }
    : peopleByHandle.get(post.author);
  const comp = post.competitionId ? byId.get(post.competitionId) : undefined;
  if (!author) return null;
  const href = isMe && !preview ? '/me' : `/u/${author.handle}`;
  return (
    <article className="card space-y-3 p-4">
      <header className="flex items-center gap-3">
        <Avatar name={author.name} size={36} />
        <div className="min-w-0 flex-1">
          <Link to={href} className="font-semibold hover:underline">
            {author.name}
          </Link>
          <p className="text-xs text-white/60">
            {timeAgo(post.createdAt, lang)}
          </p>
        </div>
        {isMe && !preview && (
          <button
            onClick={() => {
              if (
                window.confirm(
                  lang === 'vi' ? 'Xoá bài đăng này?' : 'Delete this post?',
                )
              )
                actions.deletePost(post.id);
            }}
            className="rounded-full p-2 text-white/40 hover:bg-white/5 hover:text-red-300"
            aria-label={lang === 'vi' ? 'Xoá bài' : 'Delete post'}
          >
            <Trash2 size={16} />
          </button>
        )}
      </header>
      <p className="wrap-anywhere whitespace-pre-wrap text-white/85">
        {post.text}
      </p>
      {comp && (
        <Link
          to={`/c/${comp.id}`}
          className="inline-block rounded-lg bg-white/5 px-3 py-1.5 text-sm text-brand hover:bg-white/10"
        >
          🏆 {comp.title}
        </Link>
      )}
      <button
        disabled={preview}
        aria-pressed={liked}
        aria-label={
          (lang === 'vi'
            ? liked
              ? 'Bỏ thích'
              : 'Thích'
            : liked
              ? 'Unlike'
              : 'Like') +
          ' · ' +
          post.likes
        }
        onClick={() => actions.toggleLike(post.id)}
        className={`flex min-h-10 items-center gap-1.5 text-sm ${liked ? 'text-pink-400' : 'text-white/55 hover:text-white'}`}
      >
        <Heart size={16} fill={liked ? 'currentColor' : 'none'} /> {post.likes}
      </button>
    </article>
  );
}
