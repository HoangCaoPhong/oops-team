// Candidate search for verified businesses (Enterprise), filtered on the server.
// Closed by default: it answers 503 until the server composition root installs a
// verified session check and a trusted candidate source. Sample profiles from
// src/data are never read here, and nothing is ranked or scored.
import { createHash } from 'node:crypto';

const PAGE_SIZE = 20;
// Every field at its documented limit still fits, even fully \u-escaped.
const MAX_BODY = 8000;
const unavailable = {
  status: 503,
  json: { error: 'Talent search unavailable' },
};
const sourceDown = {
  status: 503,
  json: { error: 'Candidate source unavailable' },
};
const signIn = { status: 401, json: { error: 'Sign-in required' } };
const forbidden = { status: 403, json: { error: 'Not allowed' } };
const cancelled = { status: 499, json: { error: 'Request cancelled' } };
const interrupted = { status: 408, json: { error: 'Request interrupted' } };
const tooLarge = { status: 413, json: { error: 'Body too large' } };
const invalidJson = { status: 400, json: { error: 'Invalid JSON' } };
const fields = ['query', 'location', 'skills', 'anySkills', 'page'];
const printable = /^[\x21-\x7E]{1,256}$/;

export function fold(value) {
  return value
    .normalize('NFD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd');
}

const spelling = (value) =>
  fold(value)
    .replace(/\bnodejs\b/g, 'node js')
    .replace(/\bback[\s\p{Pd}]+end\b/gu, 'backend');

// Same tokens as the Enterprise demo: "Node.js", "nodejs" and "node js" agree,
// "back-end" is "backend", and a single + separates terms while C++ stays whole.
export function searchTerms(value) {
  const normalized = spelling(value).replace(/\++/g, (run) =>
    run === '+' ? ' ' : run,
  );
  return normalized.match(/[\p{L}\p{N}+#]+/gu) ?? [];
}

// Short terms must equal a whole word, so "c" never matches "c++" or "c#".
// Longer terms match the start of a word: "java" also finds "JavaScript".
export function matchesTerm(tokens, term) {
  return tokens.some((word) =>
    term.length < 3 ? word === term : word.startsWith(term),
  );
}

// A skill is compared whole: C, C+, C++ and C# are four different skills.
const skillKey = (skill) =>
  spelling(skill)
    .match(/[\p{L}\p{N}+#]+/gu)
    ?.join(' ') ?? '';
const text = (value, max) => typeof value === 'string' && value.length <= max;

function skillList(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 10) return null;
  const keys = [];
  for (const skill of value) {
    if (!text(skill, 40)) return null;
    const key = skillKey(skill);
    if (!key) return null;
    keys.push(key);
  }
  return keys;
}

// Every filter is chosen by the recruiter. There is no sort or score option.
function readSearchFilters(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (Object.keys(body).some((key) => !fields.includes(key))) return null;
  const { query = '', location = '', page = 1 } = body;
  if (!text(query, 100) || !text(location, 80)) return null;
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000) return null;
  const skills = skillList(body.skills);
  const anySkills = skillList(body.anySkills);
  if (!skills || !anySkills) return null;
  return { query, location: fold(location.trim()), skills, anySkills, page };
}

// A profile appears only with an explicit opt-in and no sample marker. Only
// public profile fields are copied, so contact details and any extra source
// fields never leave here.
function visibleProfile(record) {
  if (
    !record ||
    typeof record !== 'object' ||
    (record.demo !== undefined && record.demo !== false) ||
    record.openToRecruiters !== true
  )
    return null;
  const { handle, name, location, skills, results = [] } = record;
  if (
    typeof handle !== 'string' ||
    !/^[\x21-\x7E]{1,64}$/.test(handle) ||
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 120 ||
    !text(location, 80) ||
    !Array.isArray(skills) ||
    skills.length > 30 ||
    !Array.isArray(results)
  )
    return null;
  return {
    handle,
    name,
    location,
    skills: skills.filter((skill) => text(skill, 40) && skillKey(skill)),
    // The source vouches that these results were approved.
    results: results
      .slice(0, 50)
      .flatMap((r) =>
        r &&
        text(r.title, 200) &&
        r.title.trim() &&
        text(r.result, 40) &&
        r.result.trim() &&
        Number.isSafeInteger(r.year)
          ? [{ title: r.title, result: r.result, year: r.year }]
          : [],
      ),
  };
}

function matches(profile, filters, terms) {
  if (filters.location && fold(profile.location.trim()) !== filters.location)
    return false;
  const owned = new Set(profile.skills.map(skillKey));
  if (!filters.skills.every((skill) => owned.has(skill))) return false;
  if (
    filters.anySkills.length &&
    !filters.anySkills.some((skill) => owned.has(skill))
  )
    return false;
  if (!terms.length) return true;
  const tokens = searchTerms(
    [
      profile.name,
      profile.location,
      ...profile.skills,
      ...profile.results.map((r) => r.title),
    ].join(' '),
  );
  return terms.every((term) => matchesTerm(tokens, term));
}

// Results are ordered by handle, never by O-Rank, results or activity.
function searchCandidates(records, filters) {
  const terms = searchTerms(filters.query);
  if (filters.query.trim() && !terms.length) return [];
  // Records that share a handle, in any letter case and whatever their consent,
  // cannot be told apart, so none of them is shown.
  const counts = new Map();
  for (const record of records) {
    const handle = record?.handle;
    if (typeof handle !== 'string') continue;
    const key = handle.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return records
    .filter((record) => counts.get(record?.handle?.toLowerCase?.()) === 1)
    .map(visibleProfile)
    .filter((profile) => profile && matches(profile, filters, terms))
    .sort((a, b) => (a.handle < b.handle ? -1 : a.handle > b.handle ? 1 : 0));
}

function refusal(identity, now) {
  if (
    identity?.authenticated !== true ||
    typeof identity.subject !== 'string' ||
    !printable.test(identity.subject) ||
    !Number.isSafeInteger(identity.expiresAt) ||
    identity.expiresAt <= now
  )
    return signIn;
  if (
    identity.authorized !== true ||
    identity.originVerified !== true ||
    typeof identity.organization !== 'string' ||
    !printable.test(identity.organization)
  )
    return forbidden;
  return null;
}

// Reject when the signal aborts, even if the work never settles. The work's own
// outcome is always handled, so a late rejection cannot go unhandled.
function within(work, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    Promise.resolve(work)
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', stop));
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
  });
}

// Stop an unfinished Web body as soon as the signal aborts.
async function* webChunks({ body }, signal) {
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

// A Node body that is still arriving at the deadline closes the connection.
async function* nodeChunks(req, signal) {
  if (signal.aborted) return;
  const stop = () => req.destroy();
  signal.addEventListener('abort', stop, { once: true });
  try {
    yield* req.iterator({ destroyOnReturn: false });
  } finally {
    signal.removeEventListener('abort', stop);
  }
}

async function readJson(chunks, signal) {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const hash = createHash('sha256');
  let raw = '';
  let bytes = 0;
  try {
    for await (const chunk of chunks) {
      bytes += chunk.byteLength;
      if (bytes > MAX_BODY) return { refused: tooLarge };
      hash.update(chunk);
      raw += decoder.decode(chunk, { stream: true });
    }
    if (signal.aborted) return { refused: interrupted };
    return {
      body: JSON.parse(raw + decoder.decode()),
      bodySha256: hash.digest('hex'),
    };
  } catch {
    return { refused: signal.aborted ? interrupted : invalidJson };
  }
}

// Only the server composition root can install these dependencies. No header
// or body field is accepted as identity, organization or consent.
export function createTalentSearchHandlers({
  enabled,
  verify,
  source,
  timeoutMs = 5_000,
} = {}) {
  const ready =
    enabled === true &&
    typeof verify === 'function' &&
    typeof source?.list === 'function';

  async function search(request, contentType, openBody, callerSignal) {
    if (request.method !== 'POST')
      return {
        status: 405,
        json: { error: 'POST only' },
        headers: { allow: 'POST' },
      };
    if (!ready) return unavailable;
    if (callerSignal?.aborted) return cancelled;
    if (
      typeof contentType !== 'string' ||
      !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(contentType.trim())
    )
      return { status: 415, json: { error: 'Expected JSON' } };

    // One referenced timer bounds the body, the session check and the source,
    // so a dependency that never settles still gets an answer.
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), timeoutMs);
    const signal = callerSignal
      ? AbortSignal.any([callerSignal, deadline.signal])
      : deadline.signal;
    try {
      const { refused, body, bodySha256 } = await readJson(
        openBody(signal),
        signal,
      );
      if (refused) return refused;
      const filters = readSearchFilters(body);
      if (!filters)
        return { status: 400, json: { error: 'Invalid search payload' } };
      return await authorizedSearch(request, filters, bodySha256, signal);
    } finally {
      clearTimeout(timer);
    }
  }

  async function authorizedSearch(request, filters, bodySha256, signal) {
    let identity;
    try {
      // Same arguments as the AI Summary session check.
      identity = await within(verify(request, signal, bodySha256), signal);
    } catch {
      return unavailable;
    }
    const denied = refusal(identity, Date.now());
    if (denied) return denied;

    let records;
    try {
      records = await within(
        source.list({ organization: identity.organization, signal }),
        signal,
      );
    } catch {
      return sourceDown;
    }
    if (!Array.isArray(records)) return sourceDown;
    // The session can expire while the source answers.
    if (identity.expiresAt <= Date.now()) return signIn;

    const found = searchCandidates(records, filters);
    const start = (filters.page - 1) * PAGE_SIZE;
    return {
      status: 200,
      json: {
        candidates: found.slice(start, start + PAGE_SIZE),
        total: found.length,
        page: filters.page,
        pageSize: PAGE_SIZE,
      },
    };
  }

  async function handleTalentSearchRequest(request) {
    const { status, json, headers } = await search(
      request,
      request.headers.get('content-type'),
      (signal) => webChunks(request, signal),
      request.signal,
    );
    return Response.json(json, {
      status,
      headers: { 'cache-control': 'no-store', ...headers },
    });
  }

  async function serveTalentSearch(req, res) {
    const client = new AbortController();
    const abort = () => client.abort();
    req.once('aborted', abort);
    res.once('close', abort);
    try {
      if (req.aborted || res.destroyed || res.writableEnded) return;
      const { status, json, headers } = await search(
        req,
        req.headers['content-type'],
        (signal) => nodeChunks(req, signal),
        client.signal,
      );
      if (
        client.signal.aborted ||
        res.destroyed ||
        res.writableEnded ||
        res.socket?.destroyed
      )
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

  return { handleTalentSearchRequest, serveTalentSearch };
}

// No production session check or candidate store is provisioned on this branch.
export const { handleTalentSearchRequest, serveTalentSearch } =
  createTalentSearchHandlers();
