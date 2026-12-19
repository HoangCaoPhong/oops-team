// Organization verification requests (B2B checklist E1): intake and a
// read-only status, recorded on the server only. Closed unless the server
// composition root supplies a verified session, a durable store and a source
// of decisions made by an authorized human reviewer. This module never
// decides a request, never grants access or a badge, and never fetches the
// website or collects evidence files: it records what was asked and reports
// what a person decided elsewhere.
import { createHash, randomUUID } from 'node:crypto';
import { AccessRefused, transactionGuard } from './b2b-access.mjs';

export const NAME_MAX = 120;
export const WEBSITE_MAX = 200;
// Household businesses are left out on purpose: their tax code can be the
// owner's personal ID number, which this intake must not collect.
export const ORGANIZATION_KINDS = Object.freeze([
  'company',
  'club',
  'school',
  'association',
  'other',
]);
export const SIDES = Object.freeze(['organizer', 'enterprise']);
const OUTCOMES = Object.freeze(['verified', 'rejected']);
const SUBMIT_KEYS = Object.freeze(['action', 'kind', 'name', 'website']);
const RECORD_KEYS = Object.freeze([
  'id',
  'kind',
  'name',
  'website',
  'side',
  'requester',
  'submittedAt',
]);
const BODY_MAX = 8192;
const DEADLINE_MS = 10_000;
const READ_MS = 5_000;

const printable = /^[\x21-\x7E]{1,256}$/;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const digestPattern = /^[0-9a-f]{64}$/;
// Same rules as the invitation slice, kept local so this slice does not
// depend on another one.
const email = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/;
const phone =
  /(?<!\d)(?:(?:\+|00)\d(?:[ .()-]{0,2}\d){7,13}|0(?:[ .()-]{0,2}\d){9,10}|84(?:[ .()-]{0,2}\d){9})(?!\d)/;
// Nine or more digits: ID numbers, tax codes, bank accounts. Deliberately
// strict, so a full date range such as 01/01/2026-31/12/2026 is refused too.
const longDigits = /\d(?:[\s./_()+-]{0,2}\d){8,}/;
// Controls, bidi and zero-width marks, private use, line separators.
const forbidden = /[\p{Cc}\p{Cf}\p{Co}\p{Zl}\p{Zp}]/u;
const meaningful = /[\p{L}\p{N}]/u;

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
const invalid = (error) => reply(400, { error });
const closed = reply(503, { error: 'not_enabled' });
const unavailable = reply(503, { error: 'unavailable' });
const interrupted = reply(408, { error: 'interrupted' });

// NFKC folds full-width digits and "＠" before matching.
export function hasPersonalData(text) {
  const folded = text.normalize('NFKC');
  return email.test(folded) || phone.test(folded) || longDigits.test(folded);
}

// Returns the stored form of a one-line text field, or null.
function cleanText(value, max) {
  if (typeof value !== 'string' || !value.isWellFormed()) return null;
  const text = value.normalize('NFC').trim();
  const length = [...text].length;
  if (length < 1 || length > max || forbidden.test(text)) return null;
  return text;
}

function cleanName(value) {
  const name = cleanText(value, NAME_MAX);
  return name !== null && meaningful.test(name) ? name : null;
}

// Only the https home page of a public host name is kept. A path could point
// at a person's own profile, so none is accepted. The address is stored for
// the reviewer and never fetched here.
function cleanWebsite(value) {
  const text = cleanText(value, WEBSITE_MAX);
  if (text === null || text.includes('?') || text.includes('#')) return null;
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const host = url.hostname;
  if (
    url.protocol !== 'https:' ||
    url.username !== '' ||
    url.password !== '' ||
    url.port !== '' ||
    url.pathname !== '/' ||
    url.search !== '' ||
    url.hash !== '' ||
    !host.includes('.') ||
    host.endsWith('.') ||
    host.startsWith('[') ||
    /^[\d.]+$/.test(host) ||
    url.origin.length > WEBSITE_MAX
  )
    return null;
  return url.origin;
}

// Reads one submit or status request. Returns the request, or an error reply.
export function parseVerificationRequest(body) {
  if (!plain(body)) return invalid('invalid_request');
  if (body.action === 'status')
    return exactKeys(body, ['action'])
      ? { action: 'status' }
      : invalid('invalid_request');
  if (
    body.action !== 'submit' ||
    !Object.keys(body).every((key) => SUBMIT_KEYS.includes(key))
  )
    return invalid('invalid_request');
  if (!ORGANIZATION_KINDS.includes(body.kind)) return invalid('invalid_kind');
  const name = cleanName(body.name);
  if (name === null) return invalid('invalid_name');
  let website = null;
  if (Object.hasOwn(body, 'website')) {
    website = cleanWebsite(body.website);
    if (website === null) return invalid('invalid_website');
  }
  if (hasPersonalData(name) || (website !== null && hasPersonalData(website)))
    return invalid('personal_data_not_allowed');
  return { action: 'submit', request: { kind: body.kind, name, website } };
}

// The session layer decides "authorized" (which member may ask). The
// organization does not have to be verified yet: asking is how it starts.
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
    typeof identity.organization !== 'string' ||
    !printable.test(identity.organization) ||
    !SIDES.includes(identity.side)
  )
    return 403;
  return 0;
}

const emptyState = () => ({ version: 1, request: null });

function checkRecord(record, now) {
  if (
    !exactKeys(record, RECORD_KEYS) ||
    typeof record.id !== 'string' ||
    !uuidPattern.test(record.id) ||
    !ORGANIZATION_KINDS.includes(record.kind) ||
    cleanName(record.name) !== record.name ||
    !(
      record.website === null || cleanWebsite(record.website) === record.website
    ) ||
    !SIDES.includes(record.side) ||
    typeof record.requester !== 'string' ||
    !digestPattern.test(record.requester) ||
    !Number.isSafeInteger(record.submittedAt) ||
    record.submittedAt < 0 ||
    record.submittedAt > now
  )
    throw new Error('Corrupt verification record');
}

function checkState(state, now) {
  if (!exactKeys(state, ['version', 'request']) || state.version !== 1)
    throw new Error('Corrupt verification state');
  if (state.request !== null) checkRecord(state.request, now);
  return state;
}

// One request per organization. An identical repeat replays it; anything
// else conflicts until a resubmission policy exists.
function submitTransition(state, now, submit) {
  const existing = state.request;
  if (existing !== null) {
    const same =
      existing.kind === submit.kind &&
      existing.name === submit.name &&
      existing.website === submit.website &&
      existing.side === submit.side;
    return {
      state,
      value: same
        ? { kind: 'replay', request: existing }
        : { kind: 'conflict', id: existing.id },
    };
  }
  const request = {
    id: submit.id,
    kind: submit.kind,
    name: submit.name,
    website: submit.website,
    side: submit.side,
    requester: submit.requester,
    submittedAt: now,
  };
  return {
    state: { version: 1, request },
    value: { kind: 'created', request },
  };
}

const statusTransition = (state) => ({
  state,
  value: { kind: 'status', request: state.request },
});

function publicRequest(record) {
  return {
    id: record.id,
    kind: record.kind,
    name: record.name,
    website: record.website,
    side: record.side,
    submittedAt: new Date(record.submittedAt).toISOString(),
    review: 'human-required',
    evidence: 'not-collected',
    notifications: 'not-sent',
  };
}

// A decision is read only from the reviewers' source. A decision about a
// different request leaves this one pending; anything malformed fails.
function checkDecision(value, record) {
  if (value === null || value === undefined) return null;
  if (
    !exactKeys(value, ['outcome', 'decidedAt', 'requestId']) ||
    !OUTCOMES.includes(value.outcome) ||
    !Number.isSafeInteger(value.decidedAt) ||
    value.decidedAt <= 0 ||
    typeof value.requestId !== 'string' ||
    !uuidPattern.test(value.requestId)
  )
    throw new Error('Malformed review decision');
  if (value.requestId !== record.id) return null;
  if (value.decidedAt < record.submittedAt)
    throw new Error('Decision predates the request');
  return value;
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
    throw new Error('Verification commit not confirmed');
  return result;
}

function submitOutcome(value) {
  switch (value.kind) {
    case 'created':
      return reply(201, { request: publicRequest(value.request) });
    case 'replay':
      return reply(200, {
        request: publicRequest(value.request),
        replayed: true,
      });
    case 'conflict':
      return reply(409, { error: 'request_exists', request: { id: value.id } });
    default:
      throw new Error('Unknown verification outcome');
  }
}

async function statusOutcome(deps, scope, guard, signal) {
  const { request: record } = await transact(
    deps.store,
    scope,
    guard,
    statusTransition,
    signal,
  );
  if (record === null)
    return reply(200, {
      status: 'not-submitted',
      request: null,
      decision: null,
    });
  const decision = checkDecision(
    await bounded(() => deps.decisions.get(scope, signal), signal),
    record,
  );
  if (decision === null)
    return reply(200, {
      status: 'pending-review',
      request: publicRequest(record),
      decision: null,
    });
  return reply(200, {
    status: decision.outcome,
    request: publicRequest(record),
    decision: {
      outcome: decision.outcome,
      decidedAt: new Date(decision.decidedAt).toISOString(),
    },
  });
}

function enabledOptions(options) {
  return (
    options?.enabled === true &&
    typeof options.verify === 'function' &&
    typeof options.store?.atomic === 'function' &&
    typeof options.decisions?.get === 'function'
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
  const parsed = parseVerificationRequest(read.body);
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
    const guard = transactionGuard(identity, 'canRequestVerification');
    if (guard === null) return unavailable;
    const scope = identity.organization;
    if (parsed.action === 'status')
      return await statusOutcome(deps, scope, guard, signal);
    const submit = {
      ...parsed.request,
      side: identity.side,
      id: randomUUID(),
      requester: sha256(identity.subject),
    };
    const value = await transact(
      deps.store,
      scope,
      guard,
      (state, now) => submitTransition(state, now, submit),
      signal,
    );
    return submitOutcome(value);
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
export function createOrgVerificationHandlers(options) {
  const deps = enabledOptions(options)
    ? {
        verify: options.verify,
        store: options.store,
        decisions: options.decisions,
      }
    : null;

  async function handleOrgVerificationRequest(request) {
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

  async function serveOrgVerification(req, res) {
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
  return { handleOrgVerificationRequest, serveOrgVerification };
}

// No session layer for unverified organizations, verification store or
// reviewer tool is provisioned on this branch, so the default entry points
// stay closed.
export const { handleOrgVerificationRequest, serveOrgVerification } =
  createOrgVerificationHandlers();
