// Test doubles only. Authority is bound to the server object, never its headers.
import { initialQuota } from '../server/summary-quota.mjs';
import { createOverviewHandlers } from '../server/overview.mjs';

export const ids = [
  'diamond-challenge-2026-2027',
  'earth-prize-2027',
  'hack-at-hustly',
];
export const input = (query) => ({ query, ids, lang: 'vi' });
export const response = () =>
  Response.json({
    candidates: [
      {
        finishReason: 'STOP',
        content: {
          parts: [{ text: JSON.stringify({ axis: 'team', order: [1] }) }],
        },
      },
    ],
  });

export function fakeStore() {
  return {
    state: initialQuota(),
    now: 0,
    async atomic(update) {
      const next = update(structuredClone(this.state), this.now);
      this.state = next.state;
      return next.value;
    },
  };
}

// Hold just the next settlement's ACK, not the durable write or later tickets.
export function holdSettlement(t, store) {
  const ack = Promise.withResolvers();
  const ticket = store.state.sequence + 1;
  const atomic = store.atomic.bind(store);
  t.mock.method(store, 'atomic', async (update) => {
    const settling = store.state.pending && store.state.sequence === ticket;
    const value = await atomic(update);
    if (settling && !store.state.pending) await ack.promise;
    return value;
  });
  return ack.resolve;
}

export function principal(subject) {
  return {
    authenticated: true,
    authorized: true,
    originVerified: true,
    subject,
    expiresAt: Date.now() + 60_000,
  };
}

export function instance(store, options = {}) {
  const trusted = new WeakMap();
  const handlers = createOverviewHandlers({
    enabled: true,
    store,
    verify: (req) => trusted.get(req),
    ...options,
  });
  function attest(req, subject) {
    trusted.set(req, principal(subject));
    return req;
  }
  function post(body, subject = 'alice', init = {}) {
    const req = new Request('https://example.invalid/api/ai-overview', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      ...init,
    });
    return handlers.handleOverviewRequest(attest(req, subject));
  }
  return { ...handlers, attest, post };
}

export function fakeOpenAI(model = 'fake-model') {
  return {
    model,
    send(url, options) {
      if (!globalThis.fetch.mock)
        throw new Error('Fake transport requires a mock');
      return globalThis.fetch(url, options);
    },
  };
}
