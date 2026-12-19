// Recruitment invitations (B2B checklist E4), recorded on the server only.
// Closed unless the server composition root supplies a verified session, a
// trusted profile source carrying each candidate's own opt-in, a durable store
// and a rate limit. Nothing here sends a message, e-mail or notification:
// every invitation stays "recorded, not sent" until a delivery slice exists.
import { createHash, randomUUID } from 'node:crypto';
import { memberFromAccess } from './b2b-access.mjs';

// Same bound as the invitation form in the Enterprise talent search (PR #32).
export const MESSAGE_MAX = 500;
export const POSITION_MAX = 80;
export const LIST_MAX = 100;
const BODY_MAX = 8192;
const DEADLINE_MS = 10_000;
const READ_MS = 5_000;

const printable = /^[\x21-\x7E]{1,256}$/;
const handlePattern = /^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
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
const unauthenticated = reply(401, { error: 'unauthenticated' });
const forbidden = reply(403, { error: 'forbidden' });
const closed = reply(503, { error: 'not_enabled' });
const unavailable = reply(503, { error: 'unavailable' });
const interrupted = reply(408, { error: 'interrupted' });

// Contact details stay on the platform: the Enterprise form asks recruiters
// to keep personal details out, and the B2B handoff checks content on the
// server. NFKC folds full-width digits and "＠" before matching.
export function hasContactDetails(text) {
  const folded = text.normalize('NFKC');
  return email.test(folded) || phone.test(folded);
}

// C0/C1 controls (tab and newline are allowed in the message only) and
// bidirectional overrides, which can make a stored text read differently.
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

// Returns the stored form of a text field, or null when it is not allowed.
function cleanText(value, max, multiline) {
  if (typeof value !== 'string' || !value.isWellFormed()) return null;
  const text = value.replace(/\r\n?/g, '\n').normalize('NFC').trim();
  const length = [...text].length;
  if (length < 1 || length > max || hasControl(text, multiline)) return null;
  return text;
}

// Reads one create or list request. Returns the request, or an error reply.
export function parseInvitationRequest(body) {
  if (exactKeys(body, ['action']) && body.action === 'list')
    return { action: 'list' };
  if (
    !exactKeys(body, ['action', 'candidate', 'position', 'message']) ||
    body.action !== 'create'
  )
    return reply(400, { error: 'invalid_request' });
  if (typeof body.candidate !== 'string' || !handlePattern.test(body.candidate))
    return reply(400, { error: 'invalid_candidate' });
  const position = cleanText(body.position, POSITION_MAX, false);
  if (position === null) return reply(400, { error: 'invalid_position' });
  const message = cleanText(body.message, MESSAGE_MAX, true);
  if (message === null) return reply(400, { error: 'invalid_message' });
  if (hasContactDetails(position) || hasContactDetails(message))
    return reply(400, { error: 'contact_details_not_allowed' });
  return { action: 'create', candidate: body.candidate, position, message };
}

// 0 when the session may act for its organization, otherwise 401 or 403.
// The session layer decides "authorized" (member role, plan); this module
// only refuses anything short of a complete, current, verified identity.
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
    !printable.test(identity.organization)
  )
    return 403;
  return 0;
}

// Only a real profile whose owner opted in to recruiter contact qualifies.
// Demo profiles never do, so sample data cannot pass for production data.
function invitable(profile, handle) {
  return (
    profile !== null &&
    typeof profile === 'object' &&
    profile.handle === handle &&
    profile.openToRecruiters === true &&
    profile.demo !== true
  );
}

const emptyState = () => ({ version: 1, invitations: [] });

// One durable record per organization. A record that does not match this
// shape, or a store clock that runs backwards, stops the request (503).
function checkState(state, now) {
  if (
    !exactKeys(state, ['version', 'invitations']) ||
    state.version !== 1 ||
    !Array.isArray(state.invitations) ||
    !Number.isSafeInteger(now) ||
    now < 0
  )
    throw new Error('Invalid invitation state');
  const candidates = new Set();
  const ids = new Set();
  let previous = 0;
  for (const item of state.invitations) {
    if (
      !exactKeys(item, [
        'id',
        'candidate',
        'position',
        'message',
        'sender',
        'createdAt',
      ]) ||
      typeof item.id !== 'string' ||
      !uuidPattern.test(item.id) ||
      ids.has(item.id) ||
      typeof item.candidate !== 'string' ||
      !handlePattern.test(item.candidate) ||
      candidates.has(item.candidate) ||
      cleanText(item.position, POSITION_MAX, false) !== item.position ||
      cleanText(item.message, MESSAGE_MAX, true) !== item.message ||
      typeof item.sender !== 'string' ||
      !/^[a-f0-9]{64}$/.test(item.sender) ||
      !Number.isSafeInteger(item.createdAt) ||
      item.createdAt < previous ||
      item.createdAt > now
    )
      throw new Error('Invalid invitation record');
    ids.add(item.id);
    candidates.add(item.candidate);
    previous = item.createdAt;
  }
  return state;
}

// At most one invitation per organization and candidate, as in the
// Enterprise form: a repeated identical request replays the stored one.
function createTransition(state, now, request, limit) {
  const existing = state.invitations.find(
    (item) => item.candidate === request.candidate,
  );
  if (existing) {
    const same =
      existing.position === request.position &&
      existing.message === request.message;
    return {
      state,
      value: same
        ? { kind: 'replay', invitation: existing }
        : { kind: 'conflict', id: existing.id },
    };
  }
  const recent = state.invitations.filter(
    (item) => item.createdAt > now - limit.windowMs,
  );
  if (recent.length >= limit.max) {
    const opens = recent[recent.length - limit.max].createdAt + limit.windowMs;
    return {
      state,
      value: { kind: 'limited', retryAfterMs: Math.max(1, opens - now) },
    };
  }
  const invitation = {
    id: request.id,
    candidate: request.candidate,
    position: request.position,
    message: request.message,
    sender: request.sender,
    createdAt: now,
  };
  return {
    state: { ...state, invitations: [...state.invitations, invitation] },
    value: { kind: 'created', invitation },
  };
}

function listTransition(state) {
  const newest = state.invitations.slice(-LIST_MAX).reverse();
  return {
    state,
    value: {
      kind: 'list',
      invitations: newest,
      total: state.invitations.length,
    },
  };
}

// The sender digest and the stored clock stay on the server.
function publicInvitation(item) {
  return {
    id: item.id,
    candidate: item.candidate,
    position: item.position,
    message: item.message,
    createdAt: new Date(item.createdAt).toISOString(),
    status: 'recorded',
    delivery: 'not-sent',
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

// The session layer's decision, taken again inside the store transaction on
// the snapshot the store read there, against the store clock. Returns 0, 401
// or 403; throws when the store did not supply a snapshot at all.
function recheck(identity, access, now) {
  if (access === undefined)
    throw new Error('No transaction-bound access snapshot');
  const member = memberFromAccess(
    {
      sessionId: identity.sessionId,
      subjectId: identity.subject,
      expiresAt: identity.expiresAt,
    },
    access,
    'canInviteCandidates',
    now,
  );
  if (member === null) return 401;
  return member.authorized === true &&
    member.organization === identity.organization
    ? 0
    : 403;
}

// The store rolled back because access was revoked or ran out in between.
class Refused extends Error {
  constructor(status) {
    super('Access refused in the store transaction');
    this.status = status;
  }
}

// atomic(scope, update, key) must serialize read, store time (Unix ms) and
// write for that scope in one transaction, return the committed value and
// throw when the transaction fails. A missing record reads as null. In the
// same transaction it reads the access snapshot for key (b2b-auth.d.mts) from
// the authoritative membership source, or null when the session is unknown,
// and keeps it consistent until commit, so that a revocation is serialized
// with the write. A throw from update must roll back.
async function transact(store, scope, identity, transition, signal) {
  let expected;
  let checked = false;
  let refusal = 0;
  const key = { sessionId: identity.sessionId, subjectId: identity.subject };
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
            refusal = 0;
            const status = recheck(identity, access, now);
            if (status !== 0) {
              refusal = status;
              throw new Refused(status);
            }
            checked = true;
            const current =
              state === null || state === undefined
                ? emptyState()
                : checkState(state, now);
            const next = transition(current, now);
            expected = next.value;
            return next;
          },
          key,
        ),
      signal,
    );
  } catch (error) {
    // A store may wrap the error; the decision taken inside still counts.
    if (refusal !== 0) throw new Refused(refusal);
    throw error;
  }
  if (
    !checked ||
    expected === undefined ||
    canonical(result) !== canonical(expected)
  )
    throw new Error('Invitation commit not confirmed');
  return result;
}

function outcome(value) {
  switch (value.kind) {
    case 'created':
      return reply(201, { invitation: publicInvitation(value.invitation) });
    case 'replay':
      return reply(200, {
        invitation: publicInvitation(value.invitation),
        replayed: true,
      });
    case 'conflict':
      return reply(409, {
        error: 'already_invited',
        invitation: { id: value.id },
      });
    case 'limited':
      return reply(
        429,
        { error: 'rate_limited' },
        { 'retry-after': String(Math.ceil(value.retryAfterMs / 1000)) },
      );
    case 'list':
      return reply(200, {
        invitations: value.invitations.map(publicInvitation),
        total: value.total,
      });
    default:
      throw new Error('Unknown invitation outcome');
  }
}

function enabledOptions(options) {
  const limit = options?.limit;
  return (
    options?.enabled === true &&
    typeof options.verify === 'function' &&
    typeof options.candidates?.get === 'function' &&
    typeof options.store?.atomic === 'function' &&
    Number.isSafeInteger(limit?.max) &&
    limit.max >= 1 &&
    limit.max <= 10_000 &&
    Number.isSafeInteger(limit?.windowMs) &&
    limit.windowMs >= 1_000 &&
    limit.windowMs <= 366 * 86_400_000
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
  const parsed = parseInvitationRequest(read.body);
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
    if (refused === 401) return unauthenticated;
    if (refused === 403) return forbidden;
    // Without a session reference the store cannot check access before commit.
    if (typeof identity.sessionId !== 'string') return unavailable;
    const scope = identity.organization;
    if (parsed.action === 'list')
      return outcome(
        await transact(deps.store, scope, identity, listTransition, signal),
      );

    const profile = await bounded(
      () => deps.candidates.get(parsed.candidate, signal),
      signal,
    );
    // Unknown, demo and not-opted-in profiles look the same to the caller.
    if (!invitable(profile, parsed.candidate))
      return reply(404, { error: 'candidate_unavailable' });
    if (identity.expiresAt <= Date.now()) return unauthenticated;
    const create = {
      ...parsed,
      id: randomUUID(),
      sender: sha256(identity.subject),
    };
    const value = await transact(
      deps.store,
      scope,
      identity,
      (state, now) => createTransition(state, now, create, deps.limit),
      signal,
    );
    return outcome(value);
  } catch (error) {
    if (callerSignal.aborted) return interrupted;
    if (error instanceof Refused)
      return error.status === 401 ? unauthenticated : forbidden;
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
export function createRecruitmentHandlers(options) {
  const deps = enabledOptions(options)
    ? {
        verify: options.verify,
        candidates: options.candidates,
        store: options.store,
        limit: { max: options.limit.max, windowMs: options.limit.windowMs },
      }
    : null;

  async function handleRecruitmentRequest(request) {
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

  async function serveRecruitment(req, res) {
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
  return { handleRecruitmentRequest, serveRecruitment };
}

// No session layer, profile store or invitation store is provisioned on this
// branch, so the default entry points stay closed. See server/b2b-access.mjs
// for the verify dependency built from the shared session and membership ports.
export const { handleRecruitmentRequest, serveRecruitment } =
  createRecruitmentHandlers();
