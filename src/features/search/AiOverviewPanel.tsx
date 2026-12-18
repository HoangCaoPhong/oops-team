import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronDown,
  ListChecks,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { AiOverview, Competition } from '../../types';
import { byId } from '../../data';
import { nextCutoff } from '../../../server/deadlines.mjs';
import { overviewSelection } from '../../lib/search';
import { mockOverview } from '../../../server/mockOverview.mjs';
import { useT } from '../../lib/i18n';

function valid(data: AiOverview, ids: string[], related: boolean) {
  if (
    related &&
    data?.source === 'mock' &&
    Array.isArray(data.picks) &&
    !data.picks.length
  )
    return true;
  const text = (v: unknown) =>
    typeof v === 'string' && !!v.trim() && v.length <= 1500;
  return (
    (data?.source === 'mock' ||
      (data?.source === 'ai' &&
        ['ollama', 'anthropic'].includes(data.provider ?? ''))) &&
    text(data.summary) &&
    Array.isArray(data.picks) &&
    data.picks.length > 0 &&
    data.picks.length <= (related ? 1 : 3) &&
    data.picks.every((p) => ids.includes(p?.id) && text(p.reason)) &&
    new Set(data.picks.map((p) => p.id)).size === data.picks.length &&
    Array.isArray(data.tips) &&
    data.tips.length <= 2 &&
    data.tips.every(text)
  );
}

export default function AiOverviewPanel({
  query,
  results,
  related = false,
}: {
  query: string;
  results: Competition[];
  related?: boolean;
}) {
  const { lang } = useT();
  const [attempt, retry] = useState(0);
  const request = useMemo(() => {
    const { ids, total } = overviewSelection(results);
    return { query, related, ids, lang, total };
  }, [query, results, lang, related]);
  if (!request.ids.length) return null;
  return (
    <Overview
      key={JSON.stringify(request) + attempt}
      input={request}
      resultCount={results.length}
      onRetry={() => retry((x) => x + 1)}
    />
  );
}

type SearchInput = {
  query: string;
  related: boolean;
  ids: string[];
  total: number;
  lang: 'vi' | 'en';
};
function localSummary(
  { query, ids, lang, total, related }: SearchInput,
  note: 'rules' | 'offline',
): AiOverview {
  const items = related ? [] : ids.map((id) => byId.get(id)!).filter(Boolean);
  return { ...mockOverview(query, items, lang, total), source: 'mock', note };
}

function Overview({
  input: initial,
  resultCount,
  onRetry,
}: {
  input: SearchInput;
  resultCount: number;
  onRetry: () => void;
}) {
  const { t, lang } = useT();
  const { search } = useLocation();
  const vi = lang === 'vi';
  // The parent keys this component by the complete request. A clock refresh with
  // the same IDs must not repeat the POST or display an expired provider answer.
  const [input] = useState(initial);
  const { total, related } = input;
  const expires = nextCutoff(input.ids.map((id) => byId.get(id)!));
  const [validUntil] = useState(expires);
  const [answer, setData] = useState<AiOverview | null>(() =>
    import.meta.env.VITE_ROUTER === 'memory'
      ? localSummary(input, 'rules')
      : null,
  );
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    if (import.meta.env.VITE_ROUTER === 'memory') return;
    const controller = new AbortController();
    let current = true;
    const timeout = window.setTimeout(() => controller.abort(), 18_000);
    async function request() {
      try {
        const base =
          import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '') ?? '';
        const response = await fetch(base + '/api/ai-overview', {
          method: 'POST',
          credentials: 'omit',
          redirect: 'error',
          referrerPolicy: 'no-referrer',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(input),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Overview unavailable');
        const answer = await response.json();
        if (!valid(answer, input.ids, related))
          throw new Error('Invalid response');
        if (current) setData(answer);
      } catch {
        if (current) setData(localSummary(input, 'offline'));
      } finally {
        clearTimeout(timeout);
      }
    }
    void request();
    return () => {
      current = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [input, related]);

  const data = expires === validUntil ? answer : localSummary(input, 'rules');
  const ai = data?.source === 'ai';
  const title = !data
    ? t('aiThinking')
    : related
      ? vi
        ? 'Gợi ý AI theo ý tưởng'
        : 'Related idea from AI'
      : ai
        ? t('aiOverview')
        : t('aiMock');
  const failed = data?.note === 'fallback' || data?.note === 'offline';
  if (related && data && !ai) {
    if (!failed) return null;
    return (
      <p className="text-sm text-white/75" role="status">
        {vi ? 'Chưa thể tìm theo ý tưởng. ' : 'Idea search unavailable. '}
        <button onClick={onRetry} className="min-h-10 px-2 text-sky-300">
          {vi ? 'Thử lại' : 'Retry'}
        </button>
      </p>
    );
  }
  return (
    <section
      className="overflow-hidden rounded-2xl border border-blue-400/30 bg-[#141b28]"
      aria-label={title}
    >
      <button
        className="flex w-full items-center gap-2.5 p-4 text-left sm:px-5"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        aria-controls="overview-body"
      >
        {ai ? (
          <Sparkles size={18} className="text-sky-300" />
        ) : (
          <ListChecks size={18} className="text-sky-300" />
        )}
        <span className="font-semibold text-blue-100">{title}</span>
        {ai && (
          <span className="text-xs text-blue-200/80">
            {data.provider === 'ollama' ? 'Qwen 2.5' : 'Claude'}
          </span>
        )}
        <ChevronDown
          size={18}
          className={
            'ml-auto shrink-0 text-white/70 ' + (expanded ? 'rotate-180' : '')
          }
        />
      </button>
      <div
        id="overview-body"
        hidden={!expanded}
        aria-live="polite"
        aria-busy={!data}
        className="space-y-3 px-4 pb-4 sm:px-5"
      >
        {!data ? (
          <div className="space-y-2">
            <div className="shimmer h-4 w-11/12" />
            <div className="shimmer h-4 w-3/5" />
          </div>
        ) : (
          <>
            <p className="text-[15px] leading-relaxed text-slate-100">
              {data.summary}
            </p>
            <ol className="divide-y divide-white/10 border-y border-white/10">
              {data.picks.map((pick, index) => {
                const c = byId.get(pick.id)!;
                return (
                  <li key={c.id} className="flex items-start gap-3 py-3">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded bg-sky-300/15 text-xs font-semibold text-sky-200">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={{ pathname: '/c/' + c.id, search }}
                        state={{ search }}
                        className="block text-sm leading-snug font-semibold hover:underline"
                      >
                        {c.title}
                      </Link>
                      <p className="mt-1 text-[13px] leading-5 text-slate-300">
                        {pick.reason}
                      </p>
                    </div>
                    <a
                      href={c.deadlineSource}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 py-1 text-xs text-sky-300 hover:underline"
                      aria-label={(vi ? 'Nguồn ' : 'Source ') + c.title}
                    >
                      <span className="hidden sm:inline">
                        {vi ? 'Nguồn' : 'Source'}
                      </span>
                      <ArrowUpRight size={17} />
                    </a>
                  </li>
                );
              })}
            </ol>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs leading-5 text-slate-300/85">
              <p>
                {related
                  ? vi
                    ? 'AI gợi ý theo chủ đề gần nhất. Hãy kiểm tra thể lệ tại nguồn.'
                    : 'AI suggests a related topic. Check the original rules.'
                  : ai
                    ? vi
                      ? 'AI chọn gợi ý và tiêu chí so sánh. Thông tin lấy từ dữ liệu Hustly.'
                      : 'AI selects picks and a comparison criterion. Facts come from Hustly data.'
                    : data.note === 'rate-limited'
                      ? vi
                        ? 'Đã đạt giới hạn AI. Đang dùng quy tắc.'
                        : 'AI limit reached. Showing rule-based results.'
                      : failed
                        ? vi
                          ? 'AI tạm thời không phản hồi. Đang dùng quy tắc.'
                          : 'AI unavailable. Showing rule-based results.'
                        : vi
                          ? 'Tóm tắt bằng quy tắc, không dùng AI.'
                          : 'Rule-based summary without AI.'}
                {resultCount > input.ids.length &&
                  (vi
                    ? ` ${resultCount} ${related ? 'ứng viên' : 'kết quả'} · ${total} có nguồn về thời hạn · ${input.ids.length} được chọn.`
                    : ` ${resultCount} ${related ? 'candidates' : 'matches'} · ${total} with deadline sources · ${input.ids.length} selected.`)}
              </p>
              {failed && (
                <button
                  onClick={onRetry}
                  className="flex items-center gap-1.5 py-2 text-sm text-sky-300"
                >
                  <RefreshCw size={14} />
                  {vi ? 'Thử lại' : 'Retry'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
