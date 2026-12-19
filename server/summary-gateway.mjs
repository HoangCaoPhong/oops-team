import { createHash } from 'node:crypto';
import { retryDelayMs } from './retryAfter.mjs';
import {
  refusalStatus,
  reserve,
  settle,
  settlementStatus,
} from './summary-quota.mjs';

const denied = { note: 'rules' };
const busy = { note: 'rate-limited' };
const timeout = { note: 'timeout' };
const providerTimeout = { note: 'timeout', cooldownMs: 60_000 };
const digest = (value) => createHash('sha256').update(value).digest('hex');

// No request, adapter exception or provider error body crosses this boundary.
function failure(error, interrupted) {
  if (error?.quotaExhausted === true || error?.status === 402)
    return { note: 'quota-exhausted', exhausted: true };
  if (error?.status !== 429 && error?.status !== 503) {
    // The adapter can stop before our signal, after the request was sent.
    if (
      interrupted ||
      /TimeoutError$/.test(error?.name) ||
      error?.code === 'ETIMEDOUT'
    )
      return providerTimeout;
    if (/AbortError$/.test(error?.name) || error?.code === 'ABORT_ERR')
      return { note: 'fallback', cooldownMs: 60_000 };
    if ([408, 504].includes(error?.status)) return timeout;
    return { note: 'fallback' };
  }
  // Match the client's HTTP-date parser, including RFC 850 and asctime.
  const delay = retryDelayMs(error.headers, error.retryReference);
  // A numeric delay that cannot be represented must not silently become 60s.
  if (
    delay === undefined &&
    /^\d+$/.test(error.headers?.get?.('retry-after')?.trim())
  )
    return { note: 'quota-exhausted', exhausted: true };
  return {
    note: error.status === 429 ? 'rate-limited' : 'fallback',
    cooldownMs: delay || 60_000,
  };
}

// Abort one waiter independently. A late completion cannot revive a cancelled flight.
function untilAbort(promise, signal, onAbort) {
  return new Promise((resolve, reject) => {
    const stop = () => {
      onAbort?.();
      resolve(denied);
    };
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
    promise
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', stop));
  });
}

async function dispatch(store, subject, eligible, flight, invoke) {
  const deadline = AbortSignal.timeout(15_000);
  const signal = AbortSignal.any([flight.controller.signal, deadline]);
  const ticket = await reserve(store, subject, signal, eligible, {
    reportLimits: true,
  });
  if (ticket === null) {
    if (!eligible()) return denied;
    return deadline.aborted ? timeout : busy;
  }
  if (typeof ticket === 'object') {
    if (!ticket.cooldownMs || flight.controller.signal.aborted) return ticket;
    // The model's deadline only gates dispatch. While a waiter remains,
    // refresh a confirmed refusal once, never reserving a second slot.
    flight.confirmedFallback = ticket;
    const check = AbortSignal.any([
      flight.controller.signal,
      AbortSignal.timeout(250),
    ]);
    const status = await untilAbort(refusalStatus(store, subject), check).catch(
      () => null,
    );
    if (!status || check.aborted) return ticket;
    if (status.note) return status;
    return { note: ticket.note, cooldownMs: status.cooldownMs };
  }
  if (!Number.isSafeInteger(ticket) || ticket < 1) return denied;
  let result = denied;
  try {
    // A cancelled transport can still deliver a late provider decision.
    // Hold the ticket through settlement, even after the last waiter leaves.
    if (!signal.aborted && eligible()) {
      flight.ticket = ticket;
      result = { value: await invoke(signal, deadline) };
    } else if (deadline.aborted && eligible()) result = timeout;
  } catch (error) {
    result = failure(error, signal.aborted);
  }
  if ((deadline.aborted || flight.timedOut) && result.value)
    result = providerTimeout;
  flight.settlementNote = result.note ?? 'timeout';
  // Never refund after admission. An unknown commit outcome leaves the gate
  // locked until reconciliation. Don't settle using the disconnected caller's signal.
  const wait = await settle(store, ticket, {
    exhausted: result.exhausted,
    cooldownMs: result.cooldownMs,
    retryFor: subject,
  });
  if (!Number.isSafeInteger(wait) || wait < 0) return denied;
  // The ACK can arrive during a waiter's readback. Keep the confirmed delay
  // for that waiter, never the AI answer that a later peer may still receive.
  const fallback = result.value ? timeout : result;
  flight.confirmedFallback =
    wait && !fallback.exhausted && fallback.note !== 'rules'
      ? { ...fallback, cooldownMs: wait }
      : fallback;
  return result.value && !deadline.aborted && !flight.timedOut
    ? result
    : flight.confirmedFallback;
}

// Only the server composition root can install these dependencies. A verified
// user session and an attested ingress path are separate trust decisions.
export function createSummaryGateway({ enabled, verify, store } = {}) {
  if (
    enabled !== true ||
    typeof verify !== 'function' ||
    typeof store?.atomic !== 'function'
  )
    return null;
  const cache = new Map();
  const flights = new Map();
  return async function run(
    request,
    key,
    invoke,
    callerSignal,
    bodySha256,
    valid = () => true,
  ) {
    if (callerSignal.aborted) return denied;
    const signal = AbortSignal.any([callerSignal, AbortSignal.timeout(17_000)]);
    try {
      const identity = await untilAbort(
        Promise.resolve(verify(request, signal, bodySha256)),
        signal,
      );
      if (
        signal.aborted ||
        identity?.authenticated !== true ||
        identity.authorized !== true ||
        identity.originVerified !== true ||
        typeof identity.subject !== 'string' ||
        !/^[\x21-\x7E]{1,256}$/.test(identity.subject) ||
        !Number.isSafeInteger(identity.expiresAt) ||
        identity.expiresAt <= Date.now()
      )
        return denied;
      const expiresAt = identity.expiresAt;
      const authorized = () => Date.now() < expiresAt;
      const eligible = () => authorized() && valid();
      if (!eligible()) return denied;
      const subject = digest(identity.subject);
      const id = digest(JSON.stringify([subject, key]));
      const cached = cache.get(id);
      if (cached && Date.now() - cached.at < 600_000)
        return { value: cached.value };
      let flight = flights.get(id);
      if (!flight) {
        if (flights.size >= 8) return busy;
        const controller = new AbortController();
        flight = { controller, waiters: 0 };
        flights.set(id, flight);
        flight.promise = dispatch(store, subject, eligible, flight, invoke)
          .then((result) => {
            if (controller.signal.aborted) return denied;
            if (result.value && eligible()) {
              if (cache.size >= 500) cache.delete(cache.keys().next().value);
              cache.set(id, { at: Date.now(), value: result.value });
            }
            return result;
          })
          .catch(() => denied)
          .finally(() => {
            if (flights.get(id) === flight) flights.delete(id);
          });
      }
      flight.waiters++;
      // Drop the last waiter synchronously, even if a store commit and an
      // abort arrive in the same turn. A completed flight removes itself.
      const result = await untilAbort(flight.promise, signal, () => {
        if (--flight.waiters === 0 && flights.get(id) === flight) {
          flights.delete(id);
          flight.timedOut = !callerSignal.aborted;
          flight.controller.abort();
        }
      });
      if (callerSignal.aborted || !authorized()) return denied;
      // Even a timely ACK can arrive after a short cooldown has expired.
      // A settled ticket's delay is relative to the commit, not the response.
      if (!signal.aborted && !(flight.ticket && result.cooldownMs))
        return result;
      // The catalog cutoff gates dispatch and caching, not a provider's
      // committed cooldown. Only read back tickets that reached the provider.
      if (!flight.ticket)
        return valid() ? (flight.confirmedFallback ?? timeout) : denied;
      if (!flight.settlementNote)
        return flight.timedOut ? providerTimeout : timeout;

      // Leave room before the client's 18s timeout. Never replay the model
      // or publish its late answer while the original store ACK is missing.
      const check = AbortSignal.any([callerSignal, AbortSignal.timeout(250)]);
      const status = await untilAbort(
        settlementStatus(store, flight.ticket, subject),
        check,
      ).catch(() => flight.confirmedFallback ?? denied);
      if (callerSignal.aborted || !authorized()) return denied;
      if (check.aborted || !status)
        return flight.confirmedFallback ?? providerTimeout;
      if (status.note) return status;
      if (!status.cooldownMs) {
        if (signal.aborted) return timeout;
        // A missing hint on a 429 would start a fresh 60s client cooldown.
        return result.note === 'rate-limited'
          ? { note: result.note, cooldownMs: 0 }
          : { note: result.note };
      }
      return { note: flight.settlementNote, cooldownMs: status.cooldownMs };
    } catch {
      return denied;
    }
  };
}
