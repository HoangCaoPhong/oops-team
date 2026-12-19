// Competition sponsorship requests between a business and a competition
// organizer, recorded on the server only. Closed unless the server composition
// root supplies a verified session, a trusted organization and competition
// directory, a durable store, a rate limit and the side that may start a
// request. Nothing here sends a message, takes a payment or commits anyone to
// a sponsorship: every request stays "recorded, not sent, no payment" until
// delivery and payment slices exist.
import { createHash, randomUUID } from 'node:crypto';
import { AccessRefused, transactionGuard } from './b2b-access.mjs';

// Temporary bounds borrowed from the recruitment invitation form (E4). No
// sponsorship form exists yet, so the product owner may still change them.
export const TITLE_MAX = 80;
export const MESSAGE_MAX = 500;
export const LIST_MAX = 100;
const BODY_MAX = 8192;
const DEADLINE_MS = 10_000;
const READ_MS = 5_000;

// The two organization sides that server/b2b-auth.mjs knows about.
const sides = ['organizer', 'enterprise'];
const printable = /^[\x21-\x7E]{1,256}$/;
// Same shape as the competition ids in src/data/competitions.json.
const slug = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const digest = /^[a-f0-9]{64}$/;
const email = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/;
// Vietnamese numbers (0xx…, 84xx…) and international ones (+…, 00…), with
// at most two separators between digits, so "15.000.000 - 20.000.000" passes.
const phone =
  /(?<!\d)(?:(?:\+|00)\d(?:[ .()-]{0,2}\d){7,13}|0(?:[ .()-]{0,2}\d){9,10}|84(?:[ .()-]{0,2}\d){9})(?!\d)/;

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
// Key order may change when a store serializes the committed value.
const canonical = (value) =>
  JSON.stringify(value, (_key, item) =>
    item !== null && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : item,
  );
const plain = (value) =>
  value !== null &&
  typeof value === 'object' &&
  Object.getPrototypeOf(value) === Object.prototype;
const exactKeys = (value, keys) =>
  plain(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));
const reply = (status, json, headers) => ({ status, json, headers });
const closed = reply(503, { error: 'not_enabled' });
const unavailable = reply(503, { error: 'unavailable' });
const interrupted = reply(408, { error: 'interrupted' });

// Same temporary rule as server/recruitment.mjs: contact details stay on the
// platform until a policy for sharing them is approved.
export function hasContactDetails(text) {
  const folded = text.normalize('NFKC');
  return email.test(folded) || phone.test(folded);
}

// Control and bidirectional override characters can hide or reorder text.
function hasControl(text, multiline) {
  for (const char of text) {
    const code = char.codePointAt(0);
    if (multiline && (code === 9 || code === 10)) continue;
    if (
      code < 32 ||
      (code >= 0x7f && code <= 0x9f) ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2066 && code <= 0x2069)
    )
      return true;
  }
  return false;
}

function cleanText(value, max, multiline) {
  if (typeof value !== 'string' || !value.isWellFormed()) return null;
  const text = value.replace(/\r\n?/g, '\n').normalize('NFC').trim();
  const length = [...text].length;
  if (length < 1 || length > max || hasControl(text, multiline)) return null;
  return text;
}

// No amount, currency or payment field is accepted: an amount written in the
// text is not read, priced or treated as a commitment.
export function parseSponsorshipRequest(body) {
  if (exactKeys(body, ['action']) && body.action === 'list')
    return { action: 'list' };
  if (
    !exactKeys(body, [
      'action',
      'recipient',
      'competition',
      'title',
      'message',
    ]) ||
    body.action !== 'create'
  )
    return reply(400, { error: 'invalid_request' });
  if (typeof body.recipient !== 'string' || !printable.test(body.recipient))
    return reply(400, { error: 'invalid_recipient' });
  if (typeof body.competition !== 'string' || !slug.test(body.competition))
    return reply(400, { error: 'invalid_competition' });
  const title = cleanText(body.title, TITLE_MAX, false);
  if (title === null) return reply(400, { error: 'invalid_title' });
  const message = cleanText(body.message, MESSAGE_MAX, true);
  if (message === null) return reply(400, { error: 'invalid_message' });
  if (hasContactDetails(title) || hasContactDetails(message))
    return reply(400, { error: 'contact_details_not_allowed' });
  return {
    action: 'create',
    recipient: body.recipient,
    competition: body.competition,
    title,
    message,
  };
}

export function identityStatus(identity, now = Date.now()) {
  if (
    identity?.authenticated !== true ||
    typeof identity.subject !== 'string' ||
    !printable.test(identity.subject) ||
    !Number.isSafeInteger(identity.expiresAt) ||
    identity.expiresAt <= now
  )
    return 401;
  if (
    identity.authorized !== true ||
    identity.originVerified !== true ||
    identity.organizationVerified !== true ||
    typeof identity.organization !== 'string' ||
    !printable.test(identity.organization) ||
    !sides.includes(identity.side)
  )
    return 403;
  return 0;
}

const notDemo = (entry) => entry.demo === undefined || entry.demo === false;

// The recipient must be a verified organization on the other side that opted
// in to sponsorship requests, and the competition must belong to whichever of
// the two is the organizer. Demo entries never qualify, so sample data cannot
// pass for production data. Whether a finished competition still qualifies is
// left to the directory.
async function eligible(directory, identity, request, signal) {
  const target = await bounded(
    () => directory.organization(request.recipient, signal),
    signal,
  );
  if (
    !plain(target) ||
    target.id !== request.recipient ||
    !sides.includes(target.side) ||
    target.side === identity.side ||
    target.verified !== true ||
    target.acceptsSponsorshipRequests !== true ||
    !notDemo(target)
  )
    return false;
  const competition = await bounded(
    () => directory.competition(request.competition, signal),
    signal,
  );
  const organizer =
    identity.side === 'organizer' ? identity.organization : request.recipient;
  return (
    plain(competition) &&
    competition.id === request.competition &&
    competition.organizer === organizer &&
    notDemo(competition)
  );
}

const emptyState = () => ({ version: 1, requests: [] });

// One durable record per sending organization. A record that does not match
// this shape stops the request (503).
function checkState(state, now) {
  if (
    !exactKeys(state, ['version', 'requests']) ||
    state.version !== 1 ||
    !Array.isArray(state.requests)
  )
    throw new Error('Invalid sponsorship state');
  const pairs = new Set();
  const ids = new Set();
  let previous = 0;
  for (const item of state.requests) {
    // Neither part can hold a newline, so the key is unambiguous.
    const pair = `${item?.recipient}\n${item?.competition}`;
    if (
      !exactKeys(item, [
        'id',
        'recipient',
        'competition',
        'title',
        'message',
        'sender',
        'createdAt',
      ]) ||
      typeof item.id !== 'string' ||
      !uuidPattern.test(item.id) ||
      ids.has(item.id) ||
      typeof item.recipient !== 'string' ||
      !printable.test(item.recipient) ||
      typeof item.competition !== 'string' ||
      !slug.test(item.competition) ||
      pairs.has(pair) ||
      cleanText(item.title, TITLE_MAX, false) !== item.title ||
      cleanText(item.message, MESSAGE_MAX, true) !== item.message ||
      typeof item.sender !== 'string' ||
      !digest.test(item.sender) ||
      !Number.isSafeInteger(item.createdAt) ||
      item.createdAt < previous ||
      item.createdAt > now
    )
      throw new Error('Invalid sponsorship record');
    ids.add(item.id);
    pairs.add(pair);
    previous = item.createdAt;
  }
  return state;
}

// At most one request per sending organization, recipient and competition: a
// repeated identical request replays the stored one.
function createTransition(state, now, request, limit) {
  const existing = state.requests.find(
    (item) =>
      item.recipient === request.recipient &&
      item.competition === request.competition,
  );
  if (existing) {
    const same =
      existing.title === request.title && existing.message === request.message;
    return {
      state,
      value: same
        ? { kind: 'replay', request: existing }
        : { kind: 'conflict', id: existing.id },
    };
  }
  const recent = state.requests.filter(
    (item) => item.createdAt > now - limit.windowMs,
  );
  if (recent.length >= limit.max) {
    const opens = recent[recent.length - limit.max].createdAt + limit.windowMs;
    return {
      state,
      value: { kind: 'limited', retryAfterMs: Math.max(1, opens - now) },
    };
  }
  const record = {
    id: request.id,
    recipient: request.recipient,
    competition: request.competition,
    title: request.title,
    message: request.message,
    sender: request.sender,
    createdAt: now,
  };
  return {
    state: { ...state, requests: [...state.requests, record] },
    value: { kind: 'created', request: record },
  };
}

function listTransition(state) {
  const newest = state.requests.slice(-LIST_MAX).reverse();
  return {
    state,
    value: { kind: 'list', requests: newest, total: state.requests.length },
  };
}

// The sender digest stays on the server. Nothing is delivered or charged.
function publicRequest(item) {
  return {
    id: item.id,
    recipient: item.recipient,
    competition: item.competition,
    title: item.title,
    message: item.message,
    createdAt: new Date(item.createdAt).toISOString(),
    status: 'recorded',
    delivery: 'not-sent',
    payment: 'none',
  };
}

// Settles with the dependency, or rejects as soon as the signal aborts.
function bounded(start, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const stop = () => reject(signal.reason);
    signal.addEventListener('abort', stop, { once: true });
    Promise.resolve()
      .then(start)
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', stop));
  });
}

// atomic(scope, update, key) must serialize read, store time (Unix ms) and
// write for that scope in one transaction, return the committed value and
// throw when the transaction fails. A missing record reads as null. In the
// same transaction it reads the access snapshot for key (b2b-auth.d.mts)
// from the authoritative membership source, or null when the session is
// unknown, and keeps it consistent until commit, so that a revocation is
// serialized with the write. A throw from update must roll back.
async function transact(store, scope, guard, transition, signal) {
  let expected;
  let checked = false;
  let result;
  try {
    result = await bounded(
      () =>
        store.atomic(
          scope,
          (state, now, access) => {
            // A retried attempt starts over.
            expected = undefined;
            checked = false;
            // A bad store clock stops the request before anything is written.
            if (!Number.isSafeInteger(now) || now < 0)
              throw new Error('Invalid store time');
            guard.check(access, now);
            checked = true;
            const current =
              state === null || state === undefined
                ? emptyState()
                : checkState(state, now);
            const next = transition(current, now);
            expected = next.value;
            return next;
          },
          guard.key,
        ),
      signal,
    );
  } catch (error) {
    // A store may wrap the error; the decision taken inside still counts.
    throw guard.settle(error);
  }
  if (
    !checked ||
    expected === undefined ||
    canonical(result) !== canonical(expected)
  )
    throw new Error('Sponsorship commit not confirmed');
  return result;
}

function outcome(value) {
  switch (value.kind) {
    case 'created':
      return reply(201, { request: publicRequest(value.request) });
    case 'replay':
      return reply(200, {
        request: publicRequest(value.request),
        replayed: true,
      });
    case 'conflict':
      return reply(409, {
        error: 'already_requested',
        request: { id: value.id },
      });
    case 'limited':
      return reply(
        429,
        { error: 'rate_limited' },
        { 'retry-after': String(Math.ceil(value.retryAfterMs / 1000)) },
      );
    case 'list':
      return reply(200, {
        requests: value.requests.map(publicRequest),
        total: value.total,
      });
    default:
      throw new Error('Unknown sponsorship outcome');
  }
}

function enabledOptions(options) {
  const limit = options?.limit;
  const initiators = options?.initiators;
  return (
    options?.enabled === true &&
    typeof options.verify === 'function' &&
    typeof options.directory?.organization === 'function' &&
    typeof options.directory?.competition === 'function' &&
    typeof options.store?.atomic === 'function' &&
    Number.isSafeInteger(limit?.max) &&
    limit.max >= 1 &&
    limit.max <= 10_000 &&
    Number.isSafeInteger(limit?.windowMs) &&
    limit.windowMs >= 1_000 &&
    limit.windowMs <= 366 * 86_400_000 &&
    Array.isArray(initiators) &&
    initiators.length > 0 &&
    new Set(initiators).size === initiators.length &&
    initiators.every((side) => sides.includes(side))
  );
}

async function readRequest(request, readBody, contentType, signal) {
  if (request.method !== 'POST')
    return reply(405, { error: 'POST only' }, { allow: 'POST' });
  if (
    typeof contentType !== 'string' ||
    !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(contentType.trim())
  )
    return reply(415, { error: 'Expected JSON' });
  const readSignal = AbortSignal.any([signal, AbortSignal.timeout(READ_MS)]);
  const hash = createHash('sha256');
  let body;
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let raw = '';
    let size = 0;
    for await (const chunk of readBody(request, readSignal)) {
      size += chunk.byteLength;
      if (size > BODY_MAX) return reply(413, { error: 'body too large' });
      hash.update(chunk);
      raw += decoder.decode(chunk, { stream: true });
    }
    if (!readSignal.aborted) body = JSON.parse(raw + decoder.decode());
  } catch {
    if (!readSignal.aborted) return reply(400, { error: 'invalid JSON' });
  }
  if (readSignal.aborted) return interrupted;
  return { body, bodySha256: hash.digest('hex') };
}

async function respond(request, readBody, contentType, callerSignal, deps) {
  const signal = AbortSignal.any([
    callerSignal,
    AbortSignal.timeout(DEADLINE_MS),
  ]);
  const read = await readRequest(request, readBody, contentType, signal);
  if (read.status) return read;
  const parsed = parseSponsorshipRequest(read.body);
  if (parsed.status) return parsed;
  try {
    // No forwarded header or body field is accepted as identity here.
    const identity = await bounded(
      () =>
        deps.verify(request, signal, read.bodySha256, {
          action: parsed.action,
        }),
      signal,
    );
    const refused = identityStatus(identity);
    if (refused === 401) return reply(401, { error: 'unauthenticated' });
    if (refused === 403) return reply(403, { error: 'forbidden' });
    // Without a session reference the store cannot check access before commit.
    const guard = transactionGuard(identity, 'canManageSponsorship');
    if (guard === null) return unavailable;
    const scope = identity.organization;
    if (parsed.action === 'list')
      return outcome(
        await transact(deps.store, scope, guard, listTransition, signal),
      );

    // Which side may start a request is a product decision that the
    // composition root makes; there is no default.
    if (!deps.initiators.includes(identity.side))
      return reply(403, { error: 'forbidden' });
    // Unknown, unverified, not-opted-in, demo and mismatched targets look the
    // same to the caller.
    if (
      parsed.recipient === identity.organization ||
      !(await eligible(deps.directory, identity, parsed, signal))
    )
      return reply(404, { error: 'target_unavailable' });
    if (identity.expiresAt <= Date.now())
      return reply(401, { error: 'unauthenticated' });
    const create = {
      recipient: parsed.recipient,
      competition: parsed.competition,
      title: parsed.title,
      message: parsed.message,
      id: randomUUID(),
      sender: sha256(identity.subject),
    };
    const value = await transact(
      deps.store,
      scope,
      guard,
      (state, now) => createTransition(state, now, create, deps.limit),
      signal,
    );
    return outcome(value);
  } catch (error) {
    if (callerSignal.aborted) return interrupted;
    if (error instanceof AccessRefused)
      return reply(error.status, {
        error: error.status === 401 ? 'unauthenticated' : 'forbidden',
      });
    return unavailable;
  }
}

// Stop an incomplete Web request without waiting for the sender to finish.
async function* webBody({ body }, signal) {
  if (!body || signal.aborted) return;
  const reader = body.getReader();
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    cancel();
    reader.releaseLock();
  }
}

async function* nodeBody(req, signal) {
  if (signal.aborted) return;
  const stop = () => req.destroy();
  signal.addEventListener('abort', stop, { once: true });
  try {
    yield* req.iterator({ destroyOnReturn: false });
  } finally {
    signal.removeEventListener('abort', stop);
  }
}

// Only the server composition root can install these dependencies. Without
// all of them, every request is answered 503 and nothing is read or stored.
export function createSponsorshipHandlers(options) {
  const deps = enabledOptions(options)
    ? {
        verify: options.verify,
        directory: options.directory,
        store: options.store,
        limit: { max: options.limit.max, windowMs: options.limit.windowMs },
        initiators: [...options.initiators],
      }
    : null;

  async function handleSponsorshipRequest(request) {
    const { status, json, headers } = deps
      ? await respond(
          request,
          webBody,
          request.headers.get('content-type'),
          request.signal,
          deps,
        )
      : closed;
    return Response.json(json, {
      status,
      headers: { 'cache-control': 'no-store', ...headers },
    });
  }

  async function serveSponsorship(req, res) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    req.once('aborted', abort);
    res.once('close', abort);
    try {
      if (req.aborted || res.destroyed || res.writableEnded) return;
      const { status, json, headers } = deps
        ? await respond(
            req,
            nodeBody,
            req.headers['content-type'],
            controller.signal,
            deps,
          )
        : closed;
      if (controller.signal.aborted || res.destroyed || res.writableEnded)
        return;
      req.resume();
      res
        .writeHead(status, {
          'content-type': 'application/json',
          'cache-control': 'no-store',
          ...headers,
        })
        .end(JSON.stringify(json));
    } finally {
      req.off('aborted', abort);
      res.off('close', abort);
    }
  }
  return { handleSponsorshipRequest, serveSponsorship };
}

// No session layer, organization directory or sponsorship store is provisioned
// on this branch, so the default entry points stay closed.
export const { handleSponsorshipRequest, serveSponsorship } =
  createSponsorshipHandlers();
