import type { AiOverview, Competition } from '../../types';
import { byId } from '../../data';
import { isActiveCandidate, nextCutoff } from '../../../server/deadlines.mjs';
import {
  axes,
  canSuggest,
  describePlan,
  mockOverview,
  sourceHost,
  today,
} from '../../../server/mockOverview.mjs';

export type SearchInput = {
  query: string;
  related: boolean;
  ids: string[];
  total: number;
  lang: 'vi' | 'en';
};
export function localSummary(
  { query, ids, lang, related, total }: SearchInput,
  note: string,
  asOf?: string,
  now?: number,
  picks?: Competition[],
): AiOverview {
  const items = related ? [] : ids.map((id) => byId.get(id)!).filter(Boolean);
  return {
    ...mockOverview(query, items, lang, asOf, now, total, picks),
    source: 'mock',
    note,
  };
}

// Ignore all response prose and URLs. Rebuild the comparison from this search's records.
export function readAnswer(
  answer: AiOverview,
  input: SearchInput,
  elapsedMs: number,
): AiOverview {
  const { query, related, lang, ids } = input;
  // Preserve the server's Hanoi calendar day and selection across client clock skew.
  const asOf = answer?.asOf;
  if (
    asOf !== undefined &&
    (typeof asOf !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(asOf) ||
      new Date(asOf).toISOString().slice(0, 10) !== asOf)
  )
    throw new Error('Invalid overview date');
  if (!Array.isArray(answer?.picks) || answer.picks.length > (related ? 1 : 3))
    throw new Error('Invalid overview');
  // Upper bound at receipt: count the outbound leg too, never the client's wall clock.
  let selectedOn = asOf;
  let day = asOf;
  if (answer.serverStartedAt !== undefined) {
    if (!Number.isSafeInteger(answer.serverStartedAt))
      throw new Error('Invalid overview timestamp');
    selectedOn ??= today(answer.serverStartedAt);
    const received = today(answer.serverStartedAt + elapsedMs);
    if (!day || received > day) day = received;
  }
  // Legacy replies carry a calendar day only. Never substitute an unrelated
  // local date when comparing a submission with an explicit UTC offset.
  const selectedAt =
    answer.serverStartedAt ??
    (asOf && asOf !== today()
      ? Date.parse(asOf + 'T00:00:00+07:00')
      : Date.now());
  const now = selectedAt + elapsedMs;
  const selected = answer.picks.map((pick) => {
    const c = byId.get(pick?.id);
    if (!c || !ids.includes(c.id) || !sourceHost(c))
      throw new Error('Invalid pick');
    return c;
  });
  if (new Set(selected).size !== selected.length)
    throw new Error('Duplicate picks');
  if (answer.source === 'mock') {
    const { note } = answer;
    if (
      !note ||
      ![
        'no-match',
        'rules',
        'timeout',
        'fallback',
        'rate-limited',
        'quota-exhausted',
      ].includes(note) ||
      (related && selected.length)
    )
      throw new Error('Invalid fallback');
    return {
      ...localSummary(input, note, day, now, selected),
      serverStartedAt: answer.serverStartedAt,
    };
  }
  if (
    answer?.source !== 'ai' ||
    !['gemini', 'anthropic', 'openai'].includes(answer.provider ?? '') ||
    !answer.axis ||
    !axes.includes(answer.axis) ||
    (related && answer.axis !== 'topic') ||
    !selected.length ||
    !selected.every((c) =>
      canSuggest(c, query, related, selectedOn, selectedAt),
    )
  )
    throw new Error('Invalid overview');
  const open = selected.filter((c) => isActiveCandidate(c, day, now));
  if (!open.length)
    return localSummary(input, related ? 'no-match' : 'rules', day, now);
  return {
    ...describePlan(open, answer.axis, lang, query, day, now),
    source: 'ai',
    provider: answer.provider,
    axis: answer.axis,
    serverStartedAt: answer.serverStartedAt,
  };
}

// Re-evaluate the original selection, never ask the provider again on wake or reopen.
export function watchAnswer(
  answer: AiOverview,
  input: SearchInput,
  started: number,
  signal: AbortSignal,
  publish: (view: AiOverview) => void,
) {
  return watchCutoffs(
    input,
    signal,
    (tick) =>
      answer.serverStartedAt === undefined
        ? undefined
        : answer.serverStartedAt + (tick - started),
    (tick) => readAnswer(answer, input, tick - started),
    publish,
  );
}

// After navigation the validated server clock can be reconstructed without
// storing the response, the search or any listing in browser history.
export function refreshedSummary(
  input: SearchInput,
  note: string,
  origin?: number,
  tick = performance.now(),
) {
  const now = origin === undefined ? Date.now() : origin + tick;
  return localSummary(input, note, today(now), now);
}

export function watchLocalSummary(
  input: SearchInput,
  note: string,
  signal: AbortSignal,
  publish: (view: AiOverview) => void,
  origin?: number,
) {
  return watchCutoffs(
    input,
    signal,
    (tick) => (origin === undefined ? Date.now() : origin + tick),
    (tick) => refreshedSummary(input, note, origin, tick),
    publish,
  );
}

function watchCutoffs(
  input: SearchInput,
  signal: AbortSignal,
  clock: (tick: number) => number | undefined,
  describe: (tick: number, day?: string) => AiOverview,
  publish: (view: AiOverview) => void,
) {
  if (signal.aborted) return;
  let timer: number | undefined;
  const items = input.ids.map((id) => byId.get(id)!);
  let checkedUntil: number | undefined;
  let finished = false;
  const refresh = () => {
    if (signal.aborted || finished) return;
    const tick = performance.now();
    const now = clock(tick);
    const day = now === undefined ? undefined : today(now);
    window.clearTimeout(timer);
    if (
      checkedUntil === undefined ||
      (now !== undefined && now >= checkedUntil)
    ) {
      const view = describe(tick, day);
      publish(view);
      finished = !view.picks.length;
      if (finished) return;
      if (now !== undefined) checkedUntil = nextCutoff(items, now);
    }
    // A legacy date alone cannot locate midnight on a skewed client.
    if (now === undefined || checkedUntil === undefined) return;
    timer = window.setTimeout(
      refresh,
      Math.max(1, Math.ceil(checkedUntil - now)),
    );
  };
  refresh();
  if (timer === undefined) return;
  signal.addEventListener('abort', () => window.clearTimeout(timer), {
    once: true,
  });
  document.addEventListener('visibilitychange', refresh, { signal });
  window.addEventListener('focus', refresh, { signal });
  window.addEventListener('pageshow', refresh, { signal });
  return refresh;
}
