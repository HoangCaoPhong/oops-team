// One durable record per billing scope, shared by every origin and instance.
// Provision explicitly. Missing state after an outage must never restore quota.
export function initialQuota() {
  return {
    clock: 0,
    sequence: 0,
    pending: false,
    exhausted: false,
    cooldownUntil: 0,
    calls: [],
  };
}

const MINUTE = 60_000;
const DAY = 86_400_000;
const minuteLimit = 12;
const dayLimit = 200;
const validSubject = (id) =>
  typeof id === 'string' && /^[a-f0-9]{64}$/.test(id);
const count = (n) => Number.isSafeInteger(n) && n >= 0;

function validate(state, now) {
  if (
    !count(now) ||
    !count(state?.clock) ||
    now < state.clock ||
    !count(state.sequence) ||
    !count(state.cooldownUntil) ||
    typeof state.pending !== 'boolean' ||
    typeof state.exhausted !== 'boolean' ||
    !Array.isArray(state.calls) ||
    state.calls.length > dayLimit + minuteLimit ||
    state.calls.length > state.sequence ||
    (!state.calls.length && (state.sequence || state.pending))
  )
    throw new Error('Invalid quota state or clock');
  let previous = 0;
  for (const call of state.calls) {
    if (
      !Array.isArray(call) ||
      call.length !== 2 ||
      !count(call[0]) ||
      call[0] < previous ||
      call[0] > state.clock ||
      !validSubject(call[1])
    )
      throw new Error('Invalid quota history');
    previous = call[0];
  }
}

// atomic(update) must serialize read, store time (Unix ms), and write in one
// transaction. Return the committed value only. A failed transaction throws.
async function transact(store, transition) {
  let expected;
  const result = await store.atomic((state, now) => {
    validate(state, now);
    const next = transition({ ...state, clock: now }, state);
    expected = next.value;
    return next;
  });
  if (expected === undefined || result !== expected)
    throw new Error('Quota commit not confirmed');
  return result;
}

// Each full rolling window opens when its oldest required call ages out.
// A subject's reset time must never extend the project's stored cooldown.
function waitMs({ calls, clock, cooldownUntil }, subject) {
  const midnight = clock - (clock % DAY);
  const today = calls.filter(([at]) => at >= midnight);
  const recent = calls.filter(([at]) => at > clock - MINUTE);
  const mine = ([, id]) => id === subject;
  const opens = (rows, limit) =>
    rows.length >= limit ? rows.at(-limit)[0] + MINUTE : 0;
  const daily = today.length >= dayLimit || today.filter(mine).length >= 20;
  return (
    Math.max(
      clock,
      cooldownUntil,
      daily ? midnight + DAY : 0,
      opens(recent, minuteLimit),
      opens(recent.filter(mine), 3),
    ) - clock
  );
}

export async function settlementStatus(store, ticket, subject) {
  if (!count(ticket) || !ticket) throw new Error('Invalid quota lookup');
  return readLimit(store, subject, ticket);
}

// A refusal has no ticket. Never reserve again to refresh its delay.
export const refusalStatus = (store, subject) => readLimit(store, subject);

// Observe a committed snapshot without changing the clock, history or pending ticket.
async function readLimit(store, subject, ticket) {
  if (!validSubject(subject)) throw new Error('Invalid quota lookup');
  let status;
  await transact(store, (current, original) => {
    if (ticket !== undefined && current.sequence < ticket)
      throw new Error('Stale quota snapshot');
    const cooldownMs = waitMs(current, subject);
    if (current.exhausted) status = { note: 'quota-exhausted' };
    // A newer pending ticket cannot erase this subject's committed limit.
    else if (current.pending && (current.sequence === ticket || !cooldownMs))
      status = null;
    else status = { cooldownMs };
    return { state: original, value: true };
  });
  return status;
}

export async function reserve(
  store,
  subject,
  signal,
  eligible = () => true,
  { reportLimits = false } = {},
) {
  if (!validSubject(subject)) throw new Error('Invalid quota subject');
  if (signal?.aborted) return null;
  let refusal;
  const ticket = await transact(store, (state) => {
    refusal = null;
    const { clock, sequence, calls } = state;
    const denied = { state, value: null };
    if (signal?.aborted || !eligible()) return denied;
    if (state.exhausted) {
      refusal = { note: 'quota-exhausted' };
      return denied;
    }
    const wait = waitMs(state, subject);
    if (wait > 0) {
      if (reportLimits || clock < state.cooldownUntil)
        refusal = { note: 'rate-limited', cooldownMs: wait };
      return denied;
    }
    if (state.pending) return denied;
    const midnight = clock - (clock % DAY);
    const ticket = sequence + 1;
    if (!count(ticket)) throw new Error('Quota sequence overflow');
    // Retain the previous day's last minute across midnight.
    const history = calls.filter(
      ([at]) => at >= midnight || at > clock - MINUTE,
    );
    history.push([clock, subject]);
    return {
      state: { ...state, sequence: ticket, pending: true, calls: history },
      value: ticket,
    };
  });
  return ticket ?? refusal;
}

// No refund or automatic unlock on crash. A lost settlement requires manual
// reconciliation so another instance cannot slip past a provider cooldown.
export async function settle(
  store,
  ticket,
  { cooldownMs = 0, exhausted = false, retryFor } = {},
) {
  if (
    !count(ticket) ||
    !ticket ||
    !count(cooldownMs) ||
    typeof exhausted !== 'boolean'
  )
    throw new Error('Invalid quota settlement');
  let retryMs;
  const committed = await transact(store, (state) => {
    if (!state.pending || state.sequence !== ticket)
      throw new Error('Stale quota ticket');
    const until = state.clock + cooldownMs;
    if (!count(until)) throw new Error('Invalid quota cooldown');
    const next = {
      ...state,
      pending: false,
      exhausted: state.exhausted || exhausted,
      cooldownUntil: Math.max(state.cooldownUntil, until),
    };
    // A failed attempt can itself consume the last slot of the day.
    if (retryFor) retryMs = waitMs(next, retryFor);
    return { state: next, value: true };
  });
  return retryMs ?? committed;
}
