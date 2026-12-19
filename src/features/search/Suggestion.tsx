import { useState } from 'react';
import { Bell, Mail, Search } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { HUSTLY_LOGIN_URL } from '../../lib/hustly';

export default function Suggestion() {
  const { lang, t } = useT();
  const [preview, setPreview] = useState(false);
  return (
    <>
      <div className="card mb-5 flex flex-wrap items-center gap-3 p-3 sm:p-3.5">
        <div className="flex items-center gap-3 sm:min-w-[42%]">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-pink-500 to-orange-400">
            <Search size={18} />
          </div>
          <div>
            <p className="text-sm font-bold">{t('cantFind')}</p>
            <p className="text-xs text-white/60">{t('cantFindSub')}</p>
          </div>
        </div>
        <form
          className="flex h-11 min-w-0 flex-[1_1_255px] items-center rounded-full border border-line bg-ink py-[3px] pr-1 pl-4"
          onSubmit={(e) => {
            e.preventDefault();
            setPreview(true);
          }}
        >
          <input
            required
            pattern=".*\S.*"
            maxLength={250}
            className="min-w-0 flex-1 bg-transparent text-sm placeholder:text-white/60"
            placeholder={t('pasteLink')}
            aria-label={t('pasteLink')}
            onChange={() => setPreview(false)}
          />
          <button type="submit" className="btn-white h-9 px-5">
            {t('submit')}
          </button>
        </form>
        {preview && (
          <p role="status" className="basis-full text-sm">
            {lang === 'vi'
              ? 'Bản dựng thử chưa gửi đề xuất. Bạn có thể gửi tại '
              : 'Demo only. To submit, go to '}
            <a
              className="text-brand underline"
              rel="noreferrer"
              href="https://www.hustlyspace.com/"
            >
              hustly.space ↗
            </a>
          </p>
        )}
      </div>
      <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-line bg-panel px-3 py-[11px] sm:px-4 sm:py-2.5">
        <p className="flex items-center gap-3 text-sm leading-[17px] font-medium">
          <Bell size={16} className="shrink-0" />
          {t('signupBar')}
        </p>
        <a
          className="btn-white inline-flex h-8 shrink-0 items-center gap-2 px-3.5 !text-xs"
          href={HUSTLY_LOGIN_URL}
          rel="noreferrer"
        >
          <Mail size={14} />
          {t('signUp')}
        </a>
      </div>
    </>
  );
}
