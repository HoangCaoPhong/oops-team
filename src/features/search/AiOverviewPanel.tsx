import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronDown,
  ListChecks,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { AiOverview, Competition } from '../../types';
import { byId, SNAPSHOT_DATE } from '../../data';
import { overviewSelection } from '../../lib/search';
import {
  isActiveCandidate,
  registrationState,
} from '../../../server/deadlines.mjs';
import { retryDelayMs } from '../../../server/retryAfter.mjs';
import { ideaMiss, sourceHost } from '../../../server/mockOverview.mjs';
import {
  localSummary,
  watchAnswer,
  watchLocalSummary,
  type SearchInput,
} from './overviewAnswer';
import { useT } from '../../lib/i18n';

const providerNames = {
  ollama: 'Qwen 2.5',
  anthropic: 'Claude',
  openai: 'OpenAI',
};

type Failure = { note: string; until?: number };

function hasCandidate(input: SearchInput) {
  return input.ids.some((id) => {
    const c = byId.get(id)!;
    return isActiveCandidate(c) || registrationState(c) === 'check';
  });
}

export default function AiOverviewPanel({
  query,
  results,
  related = false,
  submitted,
  retryRef,
}: {
  query: string;
  results: Competition[];
  related?: boolean;
  submitted?: string;
  retryRef?: React.Ref<() => void>;
}) {
  const { lang } = useT();
  const [attempt, retry] = useState(0);
  const [failures] = useState(() => new Map<string, Failure>());
  const request = useMemo(
    () => ({
      query: query.trim(),
      related,
      ...overviewSelection(results),
      lang,
    }),
    [query, results, lang, related],
  );
  // Only a new submitted search with a different payload starts a request.
  // Clock updates, equivalent filters and history navigation keep the existing effect.
  const route = JSON.stringify([submitted ?? [query, related], lang]);
  const payload = JSON.stringify(request);
  const [previous, setPrevious] = useState({ route, payload, version: 0 });
  const version =
    previous.version +
    Number(previous.route !== route && previous.payload !== payload);
  if (previous.route !== route || previous.payload !== payload)
    setPrevious({ route, payload, version });
  return (
    <Overview
      key={version + ':' + attempt}
      input={request}
      resultCount={results.length}
      retryRef={retryRef ?? null}
      failures={failures}
      onRetry={() => {
        failures.delete(payload);
        retry((x) => x + 1);
      }}
    />
  );
}

function Overview({
  input: latest,
  resultCount,
  retryRef,
  failures,
  onRetry,
}: {
  input: SearchInput;
  resultCount: number;
  retryRef: React.Ref<() => void>;
  failures: Map<string, Failure>;
  onRetry: () => void;
}) {
  const { t, lang } = useT();
  const { search } = useLocation();
  const navigation = useNavigationType();
  const vi = lang === 'vi';
  const [input] = useState(latest);
  const [restore] = useState(navigation === 'POP');
  const [initialCount] = useState(resultCount);
  const [answer, setData] = useState<AiOverview | null>(() =>
    import.meta.env.VITE_ROUTER === 'memory'
      ? localSummary(input, 'rules')
      : null,
  );
  const [expanded, setExpanded] = useState(true);
  const recheck = useRef<(() => void) | undefined>(undefined);
  const [retryState, setRetryState] = useState<'idle' | 'waiting' | 'ready'>(
    'idle',
  );
  const retryReady = retryState === 'ready';
  const retried = useRef(false);
  const retry = useCallback(() => {
    if (retried.current || !hasCandidate(latest)) return;
    retried.current = true;
    onRetry();
  }, [latest, onRetry]);

  useEffect(() => {
    if (!input.ids.length) return;
    const payload = JSON.stringify(input);
    const previous = restore ? failures.get(payload) : undefined;
    // Only transport/error state, scoped to this mounted search, never credentials or responses.
    function remember(note: string, ms?: number) {
      failures.set(payload, {
        note,
        until: ms === undefined ? undefined : performance.now() + ms,
      });
      if (failures.size > 12) failures.delete(failures.keys().next().value!);
    }
    // A fetch timeout must not cancel the fallback's day watcher.
    const lifetime = new AbortController();
    const controller = new AbortController();
    let timeout: number | undefined;
    let cooldown: number | undefined;
    let delay: number | undefined;
    function waitForRetry(ms: number | undefined) {
      if (ms === undefined) return;
      setRetryState('waiting');
      // Longer Retry-After delays would overflow a single browser timer.
      const step = Math.min(ms, 2_147_483_647);
      cooldown = window.setTimeout(() => {
        if (ms > step) waitForRetry(ms - step);
        else setRetryState('ready');
      }, step);
    }
    function local(note: string) {
      recheck.current = watchLocalSummary(
        input,
        note,
        lifetime.signal,
        setData,
      );
    }
    async function request() {
      let failure = 'offline';
      try {
        const base =
          import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '') ?? '';
        const started = performance.now();
        const response = await fetch(base + '/api/ai-overview', {
          method: 'POST',
          credentials: 'omit',
          redirect: 'error',
          referrerPolicy: 'no-referrer',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(input),
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        // Keep the server's delay even if decoding or validating the body fails.
        delay = retryDelayMs(response.headers);
        if (!response.ok) {
          const note =
            response.status === 429
              ? 'rate-limited'
              : [408, 504].includes(response.status)
                ? 'timeout'
                : 'offline';
          if (response.status === 429) delay ??= 60_000;
          local(note);
          remember(note, delay);
          waitForRetry(delay);
          return;
        }
        const json = await response.json();
        if (!controller.signal.aborted) {
          const note = json?.source === 'mock' ? json.note : undefined;
          if (note === 'rate-limited') {
            failure = note;
            delay ??= 60_000;
          }
          recheck.current = watchAnswer(
            json,
            input,
            started,
            lifetime.signal,
            setData,
          );
          if (note === 'quota-exhausted') remember(note);
          else if (
            note === 'rate-limited' ||
            note === 'fallback' ||
            note === 'timeout'
          ) {
            remember(note, delay);
            waitForRetry(delay);
          } else failures.delete(payload);
        }
      } catch {
        if (!controller.signal.aborted) {
          local(failure);
          remember(failure, delay);
          waitForRetry(delay);
        }
      } finally {
        clearTimeout(timeout);
      }
    }
    if (import.meta.env.VITE_ROUTER === 'memory' || !hasCandidate(input)) {
      local(input.related ? 'no-match' : 'rules');
    } else if (previous) {
      local(previous.note);
      if (previous.until !== undefined)
        waitForRetry(Math.max(0, previous.until - performance.now()));
    } else {
      timeout = window.setTimeout(() => {
        controller.abort();
        local('timeout');
        remember('timeout', delay);
        waitForRetry(delay);
      }, 18_000);
      // StrictMode can dispose a mount immediately, before it needs a request.
      queueMicrotask(() => {
        if (controller.signal.aborted) return;
        if (hasCandidate(input)) void request();
        else {
          clearTimeout(timeout);
          local(input.related ? 'no-match' : 'rules');
        }
      });
    }
    return () => {
      lifetime.abort();
      recheck.current = undefined;
      clearTimeout(timeout);
      clearTimeout(cooldown);
      controller.abort();
    };
  }, [failures, input, restore]);

  const { related } = latest;
  const changed = !input.ids.length || input.related !== related;
  const ai = !changed && answer?.source === 'ai';
  const selected = ai ? input : latest;
  const count = ai ? initialCount : resultCount;
  const { total } = selected;
  const data =
    changed ||
    (answer?.source === 'mock' &&
      input !== latest &&
      JSON.stringify(input) !== JSON.stringify(latest))
      ? localSummary(latest, changed ? 'changed' : (answer?.note ?? 'rules'))
      : answer;
  const title = !data
    ? t('aiThinking')
    : related
      ? vi
        ? 'Gợi ý AI theo ý tưởng'
        : 'Related idea from AI'
      : ai
        ? t('aiOverview')
        : t('aiMock');
  const exhausted = data?.note === 'quota-exhausted';
  const eligible = hasCandidate(latest);
  const issue = !eligible
    ? ''
    : changed && import.meta.env.VITE_ROUTER !== 'memory'
      ? vi
        ? 'Danh sách cuộc thi đã thay đổi.'
        : 'The competition list has changed.'
      : exhausted
        ? vi
          ? 'Dịch vụ AI đã hết hạn mức sử dụng.'
          : 'The AI service has exhausted its quota.'
        : retryReady
          ? vi
            ? 'Bạn có thể thử lại ngay.'
            : 'You can try again now.'
          : data?.note === 'timeout'
            ? vi
              ? 'AI phản hồi quá hạn.'
              : 'AI timed out.'
            : data?.note === 'rate-limited'
              ? vi
                ? 'Đã đạt giới hạn AI. Vui lòng thử lại sau.'
                : 'AI limit reached. Try again later.'
              : data?.note === 'fallback' || data?.note === 'offline'
                ? vi
                  ? 'AI tạm thời không khả dụng.'
                  : 'AI is unavailable.'
                : '';
  const canRetry = Boolean(issue) && !exhausted && retryState !== 'waiting';
  useImperativeHandle(canRetry ? retryRef : null, () => retry, [retry]);
  if (!latest.ids.length) return null;
  const retryButton = canRetry && (
    <button
      onClick={retry}
      className="inline-flex min-h-10 items-center gap-1.5 px-2 text-sm text-sky-300"
    >
      <RefreshCw size={14} />
      {vi ? 'Thử lại' : 'Retry'}
    </button>
  );
  if (related && data && !ai) {
    return (
      <p className="text-sm text-white/75" role="status">
        {issue ||
          (data.note === 'no-match'
            ? ideaMiss(total, lang)
            : vi
              ? 'Chưa bật AI để tìm theo ý tưởng.'
              : 'AI idea search is off.')}
        {retryButton}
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
        onClick={() => {
          if (!expanded) recheck.current?.();
          setExpanded(!expanded);
        }}
        aria-expanded={expanded}
        aria-controls="overview-body"
      >
        {ai ? (
          <Sparkles size={18} className="text-sky-300" />
        ) : (
          <ListChecks size={18} className="text-sky-300" />
        )}
        <span className="font-semibold text-blue-100">{title}</span>
        {ai && data?.provider && (
          <span className="text-xs text-blue-200/80">
            {providerNames[data.provider]}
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
            {!!data.picks.length && (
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
                        <a
                          href={c.deadlineSource}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-7 items-center gap-1 text-xs text-sky-300 hover:underline"
                          aria-label={
                            (vi ? 'Nguồn ' : 'Source ') +
                            sourceHost(c) +
                            ' · ' +
                            c.title
                          }
                        >
                          {vi ? 'Nguồn' : 'Source'} · {sourceHost(c)}
                          <ArrowUpRight size={14} />
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs leading-5 text-slate-300/85">
              <div>
                <p>
                  {issue && issue + ' '}
                  {related
                    ? vi
                      ? 'AI gợi ý theo chủ đề liên quan.'
                      : 'AI suggests a related topic.'
                    : ai
                      ? vi
                        ? 'AI chọn cuộc thi. Nội dung dựa trên các nguồn ở trên.'
                        : 'AI selects listings. Details come from the linked records.'
                      : vi
                        ? 'Bản tóm tắt này được tạo theo quy tắc.'
                        : 'This summary was generated using rules.'}
                </p>
                <p>
                  {vi ? 'Dữ liệu ngày ' : 'Data as of '}
                  {SNAPSHOT_DATE.split('-').reverse().join('/')}.
                  {count > selected.ids.length &&
                    (vi
                      ? ` ${count} ${related ? 'ứng viên' : 'kết quả'} · ${total} có nguồn về thời hạn · ${selected.ids.length} được chọn.`
                      : ` ${count} ${related ? 'candidates' : 'matches'} · ${total} with deadline sources · ${selected.ids.length} selected.`)}
                  {!!data.picks.length &&
                    (vi
                      ? ' Kiểm tra hạn và thể lệ tại nguồn.'
                      : 'Verify deadlines and rules at the source.')}
                </p>
              </div>
              {retryButton}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
