// Contest promotions from a Professional Organizer to contestants, recorded
// on the server as drafts that wait for review. Closed unless the server
// composition root supplies a verified session, a durable store and a rate
// limit. Nothing here displays, sends or charges anything: every draft stays
// "pending-review", "not-displayed", "not-sent" and "not-charged" until the
// review, ad label, contestant consent and display slices exist.
import { createHash, randomUUID } from 'node:crypto';
import { AccessRefused, transactionGuard } from './b2b-access.mjs';

// Temporary bounds taken from the sponsorship and ads prototype (19/12):
// headline 70 and body 280 characters. The contest name fits on one line.
export const CONTEST_MAX = 120;
export const TITLE_MAX = 70;
export const MESSAGE_MAX = 280;
export const LIST_MAX = 100;
const BODY_MAX = 8192;
const DEADLINE_MS = 10_000;
const READ_MS = 5_000;
// Keeps these records apart from other per-organization records (such as
// recruitment invitations) if a store adapter shares one key space.
const SCOPE_PREFIX = 'contest-promotions:';

const printable = /^[\x21-\x7E]{1,256}$/;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const email = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/;
// Vietnamese numbers (0xx…, 84xx…) and international ones (+…, 00…), with
// at most two separators between digits, so "30.000.000 đồng" passes.
const phone =
  /(?<!\d)(?:(?:\+|00)\d(?:[ .()-]{0,2}\d){7,13}|0(?:[ .()-]{0,2}\d){9,10}|84(?:[ .()-]{0,2}\d){9})(?!\d)/;
// Explicit links only. A bare domain such as "example.vn" is not detected,
// so names like "Node.js" or "Socket.io" in a hackathon promotion pass.
const link = /\b(?:https?|ftp):\/\/|\bwww\./i;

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

// Contact details stay out of promotions, as in the ads prototype and the
// recruitment invitations. NFKC folds full-width digits and "＠" first.
export function hasContactDetails(text) {
  const folded = text.normalize('NFKC');
  return email.test(folded) || phone.test(folded);
}

// Temporary strict rule until a link policy exists (which pages a promotion
// may point to, and who checks them). NFKC folds full-width "ｈｔｔｐ：／／".
export function hasLink(text) {
  return link.test(text.normalize('NFKC'));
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
// Only these fields exist: no audience segment, location, age, school or
// user list, so a promotion cannot target a person or a sensitive group.
export function parsePromotionRequest(body) {
  if (exactKeys(body, ['action']) && body.action === 'list')
    return { action: 'list' };
  if (
    !exactKeys(body, [
      'action',
      'submissionId',
      'contest',
      'title',
      'message',
    ]) ||
    body.action !== 'create'
  )
    return reply(400, { error: 'invalid_request' });
  if (
    typeof body.submissionId !== 'string' ||
    !uuidPattern.test(body.submissionId)
  )
    return reply(400, { error: 'invalid_submission' });
  const contest = cleanText(body.contest, CONTEST_MAX, false);
  if (contest === null) return reply(400, { error: 'invalid_contest' });
  const title = cleanText(body.title, TITLE_MAX, false);
  if (title === null) return reply(400, { error: 'invalid_title' });
  const message = cleanText(body.message, MESSAGE_MAX, true);
  if (message === null) return reply(400, { error: 'invalid_message' });
  const texts = [contest, title, message];
  if (texts.some(hasContactDetails))
    return reply(400, { error: 'contact_details_not_allowed' });
  if (texts.some(hasLink)) return reply(400, { error: 'links_not_allowed' });
  return {
    action: 'create',
    submissionId: body.submissionId,
    contest,
    title,
    message,
  };
}

// 0 when the session may act for its organization, otherwise 401 or 403.
// The session layer decides "authorized" (member role, plan); this module
// only refuses anything short of a complete, current, verified organizer.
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
    identity.side !== 'organizer' ||
    typeof identity.organization !== 'string' ||
    !printable.test(identity.organization)
  )
    return 403;
  return 0;
}

const emptyState = () => ({ version: 1, drafts: [] });

// One durable record per organization. A record that does not match this
// shape, or a store clock that runs backwards, stops the request (503).
function checkState(state, now) {
  if (
    !exactKeys(state, ['version', 'drafts']) ||
    state.version !== 1 ||
    !Array.isArray(state.drafts) ||
    !Number.isSafeInteger(now) ||
    now < 0
  )
    throw new Error('Invalid promotion state');
  const ids = new Set();
  const submissions = new Set();
  let previous = 0;
  for (const item of state.drafts) {
    if (
      !exactKeys(item, [
        'id',
        'submissionId',
        'contest',
        'title',
        'message',
        'sender',
        'createdAt',
      ]) ||
      typeof item.id !== 'string' ||
      !uuidPattern.test(item.id) ||
      ids.has(item.id) ||
      typeof item.submissionId !== 'string' ||
      !uuidPattern.test(item.submissionId) ||
      submissions.has(item.submissionId) ||
      cleanText(item.contest, CONTEST_MAX, false) !== item.contest ||
      cleanText(item.title, TITLE_MAX, false) !== item.title ||
      cleanText(item.message, MESSAGE_MAX, true) !== item.message ||
      typeof item.sender !== 'string' ||
      !/^[a-f0-9]{64}$/.test(item.sender) ||
      !Number.isSafeInteger(item.createdAt) ||
      item.createdAt < previous ||
      item.createdAt > now
    )
      throw new Error('Invalid promotion record');
    ids.add(item.id);
    submissions.add(item.submissionId);
    previous = item.createdAt;
  }
  return state;
}

// A repeated submission with the same content replays the stored draft, so
// a double click or a retried request never records two drafts.
function createTransition(state, now, request, limit) {
  const existing = state.drafts.find(
    (item) => item.submissionId === request.submissionId,
  );
  if (existing) {
    const same =
      existing.contest === request.contest &&
      existing.title === request.title &&
      existing.message === request.message;
    return {
      state,
      value: same
        ? { kind: 'replay', draft: existing }
        : { kind: 'conflict', id: existing.id },
    };
  }
  const recent = state.drafts.filter(
    (item) => item.createdAt > now - limit.windowMs,
  );
  if (recent.length >= limit.max) {
    const opens = recent[recent.length - limit.max].createdAt + limit.windowMs;
    return {
      state,
      value: { kind: 'limited', retryAfterMs: Math.max(1, opens - now) },
    };
  }
  const draft = {
    id: request.id,
    submissionId: request.submissionId,
    contest: request.contest,
    title: request.title,
    message: request.message,
    sender: request.sender,
    createdAt: now,
  };
  return {
    state: { ...state, drafts: [...state.drafts, draft] },
    value: { kind: 'created', draft },
  };
}

function listTransition(state) {
  const newest = state.drafts.slice(-LIST_MAX).reverse();
  return {
    state,
    value: { kind: 'list', drafts: newest, total: state.drafts.length },
  };
}

// The sender digest and the stored clock stay on the server. The fixed
// fields say what this slice never does: show, send or charge.
function publicDraft(item) {
  return {
    id: item.id,
    submissionId: item.submissionId,
    contest: item.contest,
    title: item.title,
    message: item.message,
    audience: 'contestants',
    createdAt: new Date(item.createdAt).toISOString(),
    status: 'pending-review',
    display: 'not-displayed',
    delivery: 'not-sent',
    billing: 'not-charged',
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
    throw new Error('Promotion commit not confirmed');
  return result;
}

function outcome(value) {
  switch (value.kind) {
    case 'created':
      return reply(201, { draft: publicDraft(value.draft) });
    case 'replay':
      return reply(200, { draft: publicDraft(value.draft), replayed: true });
    case 'conflict':
      return reply(409, {
        error: 'submission_conflict',
        draft: { id: value.id },
      });
    case 'limited':
      return reply(
        429,
        { error: 'rate_limited' },
        { 'retry-after': String(Math.ceil(value.retryAfterMs / 1000)) },
      );
    case 'list':
      return reply(200, {
        drafts: value.drafts.map(publicDraft),
        total: value.total,
      });
    default:
      throw new Error('Unknown promotion outcome');
  }
}

function enabledOptions(options) {
  const limit = options?.limit;
  return (
    options?.enabled === true &&
    typeof options.verify === 'function' &&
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
  const parsed = parsePromotionRequest(read.body);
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
    const guard = transactionGuard(identity, 'canPromoteContests');
    if (guard === null) return unavailable;
    const scope = SCOPE_PREFIX + identity.organization;
    if (parsed.action === 'list')
      return outcome(
        await transact(deps.store, scope, guard, listTransition, signal),
      );

    const create = {
      ...parsed,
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
export function createPromotionHandlers(options) {
  const deps = enabledOptions(options)
    ? {
        verify: options.verify,
        store: options.store,
        limit: { max: options.limit.max, windowMs: options.limit.windowMs },
      }
    : null;

  async function handlePromotionRequest(request) {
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

  async function servePromotions(req, res) {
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
  return { handlePromotionRequest, servePromotions };
}

// No session layer, review flow or promotion store is provisioned on this
// branch, so the default entry points stay closed.
export const { handlePromotionRequest, servePromotions } =
  createPromotionHandlers();
