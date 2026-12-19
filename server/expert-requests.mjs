import { randomUUID } from 'node:crypto';
import {
  createOrganizationVerifier,
  organizationFromAccess,
} from './b2b-auth.mjs';
import { today } from './deadlines.mjs';

class RequestError extends Error {
  constructor(status) {
    super();
    this.status = status;
  }
}

function requireValue(condition, status = 400) {
  if (!condition) throw new RequestError(status);
}

function fields(body, ...keys) {
  requireValue(
    Object.keys(body).every((k) => k === 'action' || keys.includes(k)),
  );
}

function validText(value, max = 128) {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= max &&
    !/\p{Cc}/u.test(value)
  );
}

function day(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value)
  );
}

function future(slot, deadline, now) {
  return (
    typeof slot === 'string' &&
    /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(slot) &&
    day(slot.slice(0, 10)) &&
    slot.slice(0, 10) <= deadline &&
    Date.parse(slot + ':00+07:00') > now
  );
}

function statusOf(record, now) {
  if (record.status === 'declined' || record.status === 'confirmed')
    return record.status;
  return record.deadline < today(now) ? 'expired' : record.status;
}

function checkSession(actor) {
  requireValue(
    actor?.authenticated === true &&
      validText(actor.subjectId) &&
      Number.isSafeInteger(actor.expiresAt) &&
      actor.expiresAt > Date.now(),
    401,
  );
}

function permitted(record, actor) {
  const other = actor.side === 'organizer' ? 'enterprise' : 'organizer';
  return (
    record &&
    record[actor.side] === actor.id &&
    record.assignees?.[actor.side] === actor.subjectId &&
    actor.partners.some(
      (p) =>
        p.id === record[other] && p.coordinatorId === record.assignees[other],
    )
  );
}

function present(record, actor) {
  requireValue(permitted(record, actor), 404);
  const { organizer, enterprise, assignees } = record;
  requireValue(assignees.organizer !== assignees.enterprise, 403);
  return {
    id: record.id,
    event: record.event,
    skills: record.skills,
    role: record.role,
    deadline: record.deadline,
    version: record.version,
    organizerConfirmed: record.organizerConfirmed,
    enterpriseConfirmed: record.enterpriseConfirmed,
    expert: record.expert,
    slot: record.slot,
    proposedBy: record.proposedBy,
    side: actor.side,
    partner: actor.side === 'organizer' ? enterprise : organizer,
    status: statusOf(record, Date.now()),
  };
}

// Called synchronously inside the datastore's transaction on the latest version.
function change(record, actor, body) {
  checkSession(actor);
  const now = Date.now();
  requireValue(permitted(record, actor), 404);
  requireValue(
    body.version === record.version &&
      ['open', 'proposed'].includes(statusOf(record, now)),
    409,
  );
  const next = { ...record, version: record.version + 1 };
  if (body.action === 'propose') {
    const business = actor.side === 'enterprise';
    requireValue(business || record.expert, 403);
    fields(body, 'id', 'version', 'slot', ...(business ? ['expert'] : []));
    requireValue(future(body.slot, record.deadline, now));
    if (business) {
      requireValue(validText(body.expert, 80));
      next.expert = body.expert.trim();
    }
    requireValue(
      next.expert !== record.expert || body.slot !== record.slot,
      409,
    );
    next.slot = body.slot;
    next.proposedBy = actor.side;
    next.organizerConfirmed = next.enterpriseConfirmed = false;
    next.status = 'proposed';
  } else {
    fields(body, 'id', 'version');
    if (body.action === 'decline') next.status = 'declined';
    else {
      const key = actor.side + 'Confirmed';
      requireValue(
        !record[key] && future(record.slot, record.deadline, now),
        409,
      );
      next[key] = true;
      if (next.organizerConfirmed && next.enterpriseConfirmed)
        next.status = 'confirmed';
    }
  }
  return next;
}

async function run(store, identity, body) {
  const { sessionId, ...actor } = identity;
  const { subjectId, expiresAt, partners } = actor;
  if (body.action === 'list') {
    fields(body);
    const rows = await store.list(actor);
    return {
      side: actor.side,
      organizationId: actor.id,
      subjectId,
      validForMs: expiresAt - Date.now(),
      partners: partners.map(({ id, name }) => ({ id, name })),
      requests: rows
        .filter((row) => permitted(row, actor))
        .map((row) => present(row, actor)),
    };
  }
  // Only a session reference crosses this boundary. The store must obtain and
  // protect the snapshot in the same transaction as the record until commit.
  const key = { sessionId, subjectId };
  let authorizedRecord;
  let commitChecked = false;
  function recheck(access) {
    requireValue(access !== undefined, 503);
    const current = organizationFromAccess(identity, access);
    checkSession(current);
    requireValue(
      current.verified &&
        current.canCoordinate &&
        current.id === actor.id &&
        current.side === actor.side,
      403,
    );
    // A shorter lifetime also limits the response after commit.
    identity.expiresAt = current.expiresAt;
    return current;
  }
  function beforeCommit(access) {
    requireValue(authorizedRecord, 503);
    requireValue(permitted(authorizedRecord, recheck(access)), 403);
    commitChecked = true;
  }
  let result;
  if (body.action === 'create') {
    fields(
      body,
      'event',
      'skills',
      'role',
      'deadline',
      'enterpriseId',
      'submissionId',
      'expectedOrganizer',
      'expectedSubject',
    );
    const partner = partners.find((p) => p.id === body.enterpriseId);
    requireValue(actor.side === 'organizer' && partner, 403);
    // A stale browser form must not create a request for a different signed-in organization.
    requireValue(
      actor.id === body.expectedOrganizer && subjectId === body.expectedSubject,
      409,
    );
    requireValue(
      typeof body.submissionId === 'string' &&
        /^[a-f0-9-]{36}$/.test(body.submissionId),
    );
    requireValue(
      validText(body.event, 120) &&
        validText(body.skills, 240) &&
        ['mentor', 'judge', 'expert'].includes(body.role) &&
        day(body.deadline) &&
        body.deadline >= today(),
    );
    const draft = {
      id: randomUUID(),
      organizer: actor.id,
      enterprise: body.enterpriseId,
      assignees: { organizer: subjectId, enterprise: partner.coordinatorId },
      event: body.event.trim(),
      skills: body.skills.trim(),
      role: body.role,
      deadline: body.deadline,
      version: 1,
      status: 'open',
      organizerConfirmed: false,
      enterpriseConfirmed: false,
    };
    result = await store.createInTransaction(
      key,
      draft,
      body.submissionId,
      (access) => {
        requireValue(permitted(draft, recheck(access)), 403);
        authorizedRecord = draft;
      },
      beforeCommit,
    );
    requireValue(commitChecked, 503);
    // An exact retry can recover the committed result. A key cannot be reused for a different request.
    requireValue(
      permitted(result, actor) &&
        ['enterprise', 'event', 'skills', 'role', 'deadline'].every(
          (k) => draft[k] === result[k],
        ),
      409,
    );
    return { request: present(result, actor), created: result.id === draft.id };
  } else {
    requireValue(validText(body.id));
    if (body.action === 'view') {
      fields(body, 'id');
      result = await store.read(actor, body.id);
    } else {
      requireValue(
        ['confirm', 'decline', 'propose'].includes(body.action) &&
          Number.isSafeInteger(body.version),
      );
      const { expectedOrganization, expectedSubject, ...mutation } = body;
      requireValue(
        actor.id === expectedOrganization && subjectId === expectedSubject,
        409,
      );
      result = await store.updateInTransaction(
        key,
        actor,
        body.id,
        (record, access) => {
          const current = recheck(access);
          requireValue(permitted(record, actor), 404);
          authorizedRecord = change(record, current, mutation);
          return authorizedRecord;
        },
        beforeCommit,
      );
      requireValue(!result || commitChecked, 503);
    }
  }
  return { request: present(result, actor) };
}

async function readBody(req) {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let raw = '',
    bytes = 0;
  try {
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      bytes += chunk.length;
      requireValue(bytes <= 8192, 413);
      raw += decoder.decode(chunk, { stream: true });
    }
    const body = JSON.parse(raw + decoder.decode());
    requireValue(body && typeof body === 'object' && !Array.isArray(body));
    return body;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(400);
  }
}

// No implicit identity, file path, environment switch or in-memory fallback.
// Only the server composition root may supply the session verifier and store.
export async function serveExpertRequests(req, res, options) {
  const headers = {
    'content-type': 'application/json',
    'cache-control': 'no-store',
  };
  try {
    if (req.method !== 'POST') {
      headers.Allow = 'POST';
      throw new RequestError(405);
    }
    const { auth, store } = options ?? {};
    const verifyOrganization = createOrganizationVerifier(auth ?? undefined);
    requireValue(
      typeof verifyOrganization === 'function' &&
        ['list', 'read', 'createInTransaction', 'updateInTransaction'].every(
          (k) => typeof store?.[k] === 'function',
        ),
      503,
    );
    requireValue(
      !req.headers['sec-fetch-site'] ||
        req.headers['sec-fetch-site'] === 'same-origin',
      403,
    );
    requireValue(
      req.headers['content-type']?.split(';')[0].trim().toLowerCase() ===
        'application/json',
      415,
    );
    const body = await readBody(req);
    const actor = await verifyOrganization(req);
    checkSession(actor);
    requireValue(
      actor.verified === true &&
        actor.canCoordinate === true &&
        validText(actor.id) &&
        ['organizer', 'enterprise'].includes(actor.side),
      403,
    );
    const answer = await run(store, actor, body);
    checkSession(actor);
    res
      .writeHead(answer.created ? 201 : 200, headers)
      .end(JSON.stringify(answer));
  } catch (error) {
    const status = error instanceof RequestError ? error.status : 503;
    res
      .writeHead(status, headers)
      .end(
        JSON.stringify({ error: status === 503 ? 'unavailable' : 'rejected' }),
      );
  } finally {
    req.resume();
  }
}
