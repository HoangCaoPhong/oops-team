import { useState } from 'react';
import { competitions } from '../../data';
import { actions } from '../../lib/store';
import { useT } from '../../lib/i18n';

export default function PostComposer() {
  const { lang } = useT();
  const [text, setText] = useState('');
  const [comp, setComp] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    actions.addPost(v.slice(0, 1000), comp || undefined);
    setText('');
    setComp('');
  };
  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <textarea
        aria-label={lang === 'vi' ? 'Nội dung bài đăng' : 'Post text'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={1000}
        rows={3}
        className="input w-full"
        placeholder={
          lang === 'vi'
            ? 'Chia sẻ kinh nghiệm, tìm đồng đội, khoe thành tích…'
            : 'Share a tip, find teammates, celebrate a result…'
        }
      />
      <p className="text-xs text-white/65">
        {lang === 'vi'
          ? 'Bài đăng demo chỉ hiển thị trên trình duyệt này.'
          : 'Demo posts are visible in this browser only.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={lang === 'vi' ? 'Gắn cuộc thi' : 'Tag competition'}
          value={comp}
          onChange={(e) => setComp(e.target.value)}
          className="input w-full min-w-0 text-sm sm:max-w-xs sm:flex-1"
        >
          <option value="">
            {lang === 'vi'
              ? 'Gắn cuộc thi (tuỳ chọn)'
              : 'Tag a competition (optional)'}
          </option>
          {competitions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        <span className="ml-auto text-xs text-white/65">
          {text.length}/1000
        </span>
        <button
          disabled={!text.trim()}
          className="btn-white min-h-11 px-5 py-2 disabled:opacity-40"
        >
          {lang === 'vi' ? 'Đăng' : 'Post'}
        </button>
      </div>
    </form>
  );
}
