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
  today,
} from '../../../server/deadlines.mjs';
import { retryDelayMs } from '../../../server/retryAfter.mjs';
import { ideaMiss, sourceHost } from '../../../server/mockOverview.mjs';
import {
  localSummary,
  refreshedSummary,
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

type Failure = { note: string; until?: number; serverOrigin?: number };

function hasCandidate(input: SearchInput, serverOrigin?: number) {
  const now =
    serverOrigin === undefined ? Date.now() : serverOrigin + performance.now();
  const day = today(now);
  return input.ids.some((id) => {
    const c = byId.get(id)!;
    return (
      isActiveCandidate(c, day, now) ||
      registrationState(c, day, now) === 'check'
    );
  });
}

function deadlinesDiffer(ids: string[], origin?: number) {
  if (origin === undefined) return false;
  const now = origin + performance.now();
  const day = today(now);
  return ids.some((id) => {
    const c = byId.get(id)!;
    return (
      registrationState(c, day, now) !== registrationState(c) ||
      isActiveCandidate(c, day, now) !== isActiveCandidate(c)
    );
  });
}

// A fast device can cross a timed deadline first. Let the server check it
// on submission, but never send an explicitly closed listing like HIR alone.
function canCheck(input: SearchInput) {
  return (
    input.ids.some((id) => {
      const c = byId.get(id)!;
      return c.status === 'Open' && c.registrationRule !== 'closed';
    }) || hasCandidate(input)
  );
}

function historyFailure(): Failure | undefined {
  const saved = window.history?.state?.overviewRetry;
  if (
    !saved ||
    !['rate-limited', 'timeout', 'offline', 'fallback'].includes(saved.note)
  )
    return;
  if (!Number.isFinite(saved.until)) return;
  const until = saved.until - performance.timeOrigin;
  if (until <= performance.now()) return;
  const serverOrigin = Number.isFinite(saved.serverOffset)
    ? performance.timeOrigin + saved.serverOffset
    : undefined;
  return { note: saved.note, until, serverOrigin };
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
  const [attempt, retry] = useState<{
    id: number;
    version?: number;
    origin?: number;
  }>({ id: 0 });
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
      key={version + ':' + attempt.id}
      retryOrigin={attempt.version === version ? attempt.origin : undefined}
      input={request}
      resultCount={results.length}
      retryRef={retryRef ?? null}
      failures={failures}
      onRetry={(origin) => {
        failures.delete(payload);
        retry({ id: attempt.id + 1, version, origin });
      }}
    />
  );
}

function Overview({
  input: latest,
  resultCount,
  retryRef,
  failures,
  retryOrigin,
  onRetry,
}: {
  input: SearchInput;
  resultCount: number;
  retryRef: React.Ref<() => void>;
  failures: Map<string, Failure>;
  retryOrigin?: number;
  onRetry: (origin?: number) => void;
}) {
  const { t, lang } = useT();
  const { search, key } = useLocation();
  const navigation = useNavigationType();
  const vi = lang === 'vi';
  const [input] = useState(latest);
  const [previous] = useState(() =>
    navigation === 'POP' && typeof window !== 'undefined'
      ? (failures.get(JSON.stringify(input)) ?? historyFailure())
      : undefined,
  );
  // A manual retry remounts this view. Keep the validated clock for this
  // search until a new server response supplies its replacement.
  const [serverOrigin, setServerOrigin] = useState(
    previous?.serverOrigin ?? retryOrigin,
  );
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
    if (retried.current || !hasCandidate(latest, serverOrigin)) return;
    retried.current = true;
    onRetry(serverOrigin);
  }, [latest, onRetry, serverOrigin]);

  // A page change can keep this panel mounted but create a new history
  // entry. Copy only timing and the failure category. Preserve router state.
  useEffect(() => {
    const history = window.history;
    if (
      !history ||
      retryState === 'idle' ||
      (history.state?.key ?? 'default') !== key
    )
      return;
    const state = { ...history.state };
    if (retryState === 'waiting') {
      const failure = failures.get(JSON.stringify(input));
      if (failure?.until === undefined) return;
      const { note, until, serverOrigin } = failure;
      state.overviewRetry = {
        note,
        until: performance.timeOrigin + until,
        serverOffset:
          serverOrigin === undefined
            ? undefined
            : serverOrigin - performance.timeOrigin,
      };
    } else if (state.overviewRetry) delete state.overviewRetry;
    else return;
    try {
      history.replaceState(state, '');
    } catch {
      // The in-memory timer still works when history writes are restricted.
    }
  }, [failures, input, key, retryState]);

  useEffect(() => {
    if (!input.ids.length) return;
    const payload = JSON.stringify(input);
    let delay: number | undefined;
    let retryAt: number | undefined;
    function remember(note: string, serverOrigin = retryOrigin) {
      let ms = delay ?? (note === 'rate-limited' ? 60_000 : undefined);
      if (retryAt !== undefined)
        ms = Math.max(0, Math.ceil(retryAt - performance.now()));
      if (note === 'quota-exhausted') ms = undefined;
      failures.set(payload, {
        note,
        serverOrigin,
        until: ms === undefined ? undefined : performance.now() + ms,
      });
      if (failures.size > 12) failures.delete(failures.keys().next().value!);
      waitForRetry(ms);
    }
    // A fetch timeout must not cancel the fallback's day watcher.
    const lifetime = new AbortController();
    const controller = new AbortController();
    let timeout: number | undefined;
    let cooldown: number | undefined;
    function waitForRetry(ms: number | undefined) {
      if (ms === undefined) return;
      if (ms === 0) return setRetryState('ready');
      setRetryState('waiting');
      // Longer Retry-After delays would overflow a single browser timer.
      const step = Math.min(ms, 2_147_483_647);
      cooldown = window.setTimeout(() => {
        if (ms > step) waitForRetry(ms - step);
        else setRetryState('ready');
      }, step);
    }
    function local(note: string, origin = retryOrigin) {
      recheck.current = watchLocalSummary(
        input,
        note,
        lifetime.signal,
        setData,
        origin,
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
        // Anchor HTTP dates once at receipt. Decoding counts toward the
        // deadline, but a device clock adjustment must not move it.
        delay = retryDelayMs(response.headers);
        const hint = response.headers?.get?.('retry-after')?.trim();
        if (delay !== undefined && hint && !/^\d+$/.test(hint))
          retryAt = performance.now() + delay;
        if (!response.ok) {
          const note =
            response.status === 429
              ? 'rate-limited'
              : [408, 504].includes(response.status)
                ? 'timeout'
                : 'offline';
          local(note);
          remember(note);
          return;
        }
        const json = await response.json();
        if (!controller.signal.aborted) {
          const note = json?.source === 'mock' ? json.note : undefined;
          if (note === 'rate-limited') failure = note;
          recheck.current = watchAnswer(
            json,
            input,
            started,
            lifetime.signal,
            setData,
          );
          const origin =
            json.serverStartedAt === undefined
              ? undefined
              : json.serverStartedAt - started;
          setServerOrigin(origin);
          if (
            note === 'quota-exhausted' ||
            note === 'rate-limited' ||
            note === 'fallback' ||
            note === 'timeout'
          ) {
            remember(note, origin);
          } else failures.delete(payload);
        }
      } catch {
        if (!controller.signal.aborted) {
          local(failure);
          remember(failure);
        }
      } finally {
        clearTimeout(timeout);
      }
    }
    if (import.meta.env.VITE_ROUTER === 'memory' || !canCheck(input)) {
      local(input.related ? 'no-match' : 'rules');
    } else if (previous) {
      failures.set(payload, previous);
      local(previous.note, previous.serverOrigin);
      if (previous.until !== undefined)
        waitForRetry(Math.max(0, previous.until - performance.now()));
    } else {
      timeout = window.setTimeout(() => {
        controller.abort();
        local('timeout');
        remember('timeout');
      }, 18_000);
      // StrictMode can dispose a mount immediately, before it needs a request.
      queueMicrotask(() => {
        if (controller.signal.aborted) return;
        if (canCheck(input)) void request();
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
  }, [failures, input, previous, retryOrigin]);

  const { related } = latest;
  const changed = !input.ids.length || input.related !== related;
  const ai = !changed && answer?.source === 'ai';
  // Reordering alone must not displace a server pick. A changed set of
  // matches does need fresh counts, still evaluated on the server clock.
  const { total, ids } = latest;
  const count = resultCount;
  const newMatches =
    input.total !== total ||
    ids.length !== input.ids.length ||
    ids.some((id) => !input.ids.includes(id));
  const data =
    changed || (answer?.source === 'mock' && newMatches)
      ? refreshedSummary(
          latest,
          changed ? 'changed' : (answer?.note ?? 'rules'),
          serverOrigin,
        )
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
  const eligible = hasCandidate(latest, serverOrigin);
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
                {deadlinesDiffer(input.ids, serverOrigin) && (
                  <p>
                    {vi
                      ? 'Trạng thái có thể khác nhau vì tóm tắt dùng giờ máy chủ, còn danh sách dùng giờ thiết bị.'
                      : 'Status may differ because the summary uses server time and the list uses device time.'}
                  </p>
                )}
                <p>
                  {vi ? 'Dữ liệu ngày ' : 'Data as of '}
                  {SNAPSHOT_DATE.split('-').reverse().join('/')}.
                  {count > ids.length &&
                    (vi
                      ? ` ${count} ${related ? 'ứng viên' : 'kết quả'} · ${total} có nguồn về thời hạn · ${ids.length} được chọn.`
                      : ` ${count} ${related ? 'candidates' : 'matches'} · ${total} with deadline sources · ${ids.length} selected.`)}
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
