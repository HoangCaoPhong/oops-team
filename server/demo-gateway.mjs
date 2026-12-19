import { retryDelayMs } from './retryAfter.mjs';

// Shared limits for the public demo when only a free Gemini key is configured.
// There is no user identity here, so the limit is global for this instance.
const CACHE_MS = 10 * 60 * 1000;
const WINDOW_MS = 60_000;
const MAX_CALLS = 20;

export function createDemoGateway() {
  const cache = new Map();
  const flights = new Map();
  let calls = [];
  let blockedUntil = 0;
  async function run(
    request,
    key,
    invoke,
    signal,
    bodySha256,
    valid = () => true,
  ) {
    if (signal.aborted || !valid()) return { note: 'rules' };
    const now = Date.now();
    const cached = cache.get(key);
    if (cached && now - cached.at < CACHE_MS) return { value: cached.value };
    if (now < blockedUntil)
      return { note: 'rate-limited', cooldownMs: blockedUntil - now };
    let flight = flights.get(key);
    if (!flight) {
      calls = calls.filter((t) => now - t < WINDOW_MS);
      if (calls.length >= MAX_CALLS || flights.size >= 8)
        return { note: 'rate-limited', cooldownMs: WINDOW_MS };
      calls.push(now);
      const controller = new AbortController();
      flight = invoke(controller.signal)
        .then((value) => {
          if (cache.size >= 500) cache.delete(cache.keys().next().value);
          cache.set(key, { at: Date.now(), value });
          return { value };
        })
        .catch((error) => {
          if (error?.status === 429 || error?.status === 503) {
            const cooldownMs = retryDelayMs(error.headers) || WINDOW_MS;
            blockedUntil = Date.now() + cooldownMs;
            return {
              note: error.status === 429 ? 'rate-limited' : 'fallback',
              cooldownMs,
            };
          }
          if (/TimeoutError$/.test(error?.name)) return { note: 'timeout' };
          return { note: 'fallback' };
        })
        .finally(() => flights.delete(key));
      flights.set(key, flight);
    }
    const result = await Promise.race([
      flight,
      new Promise((resolve) => {
        if (signal.aborted) resolve({ note: 'rules' });
        signal.addEventListener('abort', () => resolve({ note: 'rules' }), {
          once: true,
        });
      }),
    ]);
    return result;
  }
  run.demo = true;
  return run;
}
