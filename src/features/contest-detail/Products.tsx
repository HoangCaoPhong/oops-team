import { useState, type FormEvent } from 'react';
import { ExternalLink, Trophy } from 'lucide-react';
import type { Product } from './insights';

const KEY = 'hustly-contest-products:';
function readSaved(id: string): Product[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY + id) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function safeUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

export default function Products({
  id,
  demo,
  vi,
}: {
  id: string;
  demo: Product[];
  vi: boolean;
}) {
  const [saved, setSaved] = useState(() => readSaved(id));
  const [error, setError] = useState('');
  const list = [
    ...saved.map((p) => ({ ...p, mine: true })),
    ...demo.map((p) => ({ ...p, mine: false })),
  ];

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const url = safeUrl(String(form.get('url') ?? ''));
    if (!url) {
      setError(
        vi
          ? 'Nhập đường dẫn bắt đầu bằng https://'
          : 'Enter a link starting with https://',
      );
      return;
    }
    const product: Product = {
      name: String(form.get('name')).trim().slice(0, 60),
      team: String(form.get('team') ?? '')
        .trim()
        .slice(0, 60),
      url: url.href,
      award:
        String(form.get('award') ?? '')
          .trim()
          .slice(0, 40) || undefined,
      summary: String(form.get('summary') ?? '')
        .trim()
        .slice(0, 160),
    };
    const next = [product, ...saved].slice(0, 20);
    try {
      localStorage.setItem(KEY + id, JSON.stringify(next));
      setSaved(next);
      setError('');
      event.currentTarget.reset();
      (event.currentTarget.closest('details') as HTMLDetailsElement).open =
        false;
    } catch {
      setError(
        vi ? 'Trình duyệt không lưu được.' : 'This browser could not save it.',
      );
    }
  }

  return (
    <section
      id="products"
      aria-labelledby="products-title"
      className="cd-section"
    >
      <h2 id="products-title" className="cd-h2">
        {vi ? 'Sản phẩm từ cuộc thi' : 'Built at this competition'}
      </h2>
      <p className="-mt-2 mb-4 text-sm text-white/60">
        {vi
          ? 'Dự án của các đội, có giải hay không đều được giới thiệu. Thêm sản phẩm là tùy chọn.'
          : 'Team projects, awarded or not. Adding one is optional.'}
      </p>
      {list.length ? (
        <ul
          tabIndex={0}
          aria-label={vi ? 'Danh sách sản phẩm' : 'Projects'}
          className="-mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:scroll-px-8 sm:px-8 [scrollbar-width:thin]"
        >
          {list.map((p) => {
            const host = safeUrl(p.url)?.hostname.replace(/^www\./, '');
            return (
              <li
                key={p.url + p.name}
                className="flex w-[min(78vw,260px)] shrink-0 snap-start flex-col rounded-2xl bg-[#202127] p-4"
              >
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-400/30 to-violet-500/30 text-lg font-bold"
                  >
                    {p.name.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold">{p.name}</h3>
                    <p className="truncate text-xs text-white/65">
                      {p.team || (vi ? 'Không ghi đội' : 'No team listed')}
                    </p>
                  </div>
                </div>
                {p.award && (
                  <p className="mt-3 inline-flex w-fit items-center gap-1 rounded-full bg-amber-300/12 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                    <Trophy size={12} aria-hidden="true" />
                    {p.award}
                  </p>
                )}
                {p.summary && (
                  <p className="mt-2 line-clamp-3 text-[13px] leading-5 text-white/75">
                    {p.summary}
                  </p>
                )}
                <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs">
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex min-h-8 min-w-0 items-center gap-1 text-sky-300 hover:underline"
                  >
                    <span className="truncate">{host}</span>
                    <ExternalLink
                      size={12}
                      className="shrink-0"
                      aria-hidden="true"
                    />
                  </a>
                  <span className="shrink-0 text-white/60">
                    {p.mine
                      ? vi
                        ? 'Bạn thêm'
                        : 'Added by you'
                      : vi
                        ? 'Minh họa'
                        : 'Demo'}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-white/60">
          {vi
            ? 'Chưa có sản phẩm nào. Nếu đội bạn đã thi, hãy thêm link sản phẩm.'
            : 'No projects yet. If your team took part, add your link.'}
        </p>
      )}
      <details className="mt-3">
        <summary className="inline-flex min-h-10 items-center rounded-full px-3 text-sm font-semibold text-sky-300 hover:bg-white/5">
          {vi ? 'Thêm sản phẩm' : 'Add a project'}
        </summary>
        <form
          onSubmit={add}
          className="mt-3 grid gap-3 rounded-2xl border border-white/10 bg-[#18191d] p-4 text-sm sm:grid-cols-2"
        >
          <label className="grid gap-1.5">
            {vi ? 'Tên sản phẩm' : 'Project name'}
            <input name="name" required maxLength={60} className="input" />
          </label>
          <label className="grid gap-1.5">
            {vi ? 'Đường dẫn' : 'Link'}
            <input
              name="url"
              required
              type="url"
              inputMode="url"
              placeholder="https://"
              className="input"
            />
          </label>
          <label className="grid gap-1.5">
            {vi ? 'Đội (không bắt buộc)' : 'Team (optional)'}
            <input name="team" maxLength={60} className="input" />
          </label>
          <label className="grid gap-1.5">
            {vi ? 'Giải đạt được (không bắt buộc)' : 'Award (optional)'}
            <input name="award" maxLength={40} className="input" />
          </label>
          <label className="grid gap-1.5 sm:col-span-2">
            {vi
              ? 'Mô tả ngắn (không bắt buộc)'
              : 'Short description (optional)'}
            <input name="summary" maxLength={160} className="input" />
          </label>
          {error && (
            <p role="alert" className="text-rose-300 sm:col-span-2">
              {error}
            </p>
          )}
          <div className="sm:col-span-2">
            <button className="btn-white min-h-11 px-5">
              {vi ? 'Thêm sản phẩm' : 'Add project'}
            </button>
          </div>
        </form>
      </details>
    </section>
  );
}
