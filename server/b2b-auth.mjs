// The expected origin comes from server configuration, never Host or forwarding headers.
function trustedOrigin(origin) {
  if (typeof origin !== 'string' || !URL.canParse(origin)) return false;
  const url = new URL(origin);
  return (
    url.protocol === 'https:' &&
    url.origin === origin &&
    !url.hostname.includes('*')
  );
}

// One header from a Node IncomingMessage or a Web Request (Vercel functions).
function header(req, name) {
  const headers = req?.headers;
  const value =
    typeof headers?.get === 'function' ? headers.get(name) : headers?.[name];
  return typeof value === 'string' ? value : undefined;
}

// The session cookie of a same-origin POST, or null. Shared by every B2B API.
export function readCredential(req, origin, name) {
  const site = header(req, 'sec-fetch-site');
  const cookie = header(req, 'cookie');
  if (
    req?.method !== 'POST' ||
    header(req, 'origin') !== origin ||
    (site !== undefined && site !== 'same-origin') ||
    cookie === undefined
  )
    return null;

  // Reject ambiguous cookies. Never fall back to another credential or user header.
  let value;
  for (const pair of cookie.split(';')) {
    const item = pair.trimStart();
    const separator = item.indexOf('=');
    const key = separator < 0 ? item : item.slice(0, separator);
    if (key.trim() !== name) continue;
    if (value !== undefined || key !== name || separator < 0) return null;
    value = item.slice(separator + 1);
    // Opaque cookie-octets, no decoding or quote removal.
    if (!/^[\x21\x23-\x2B\x2D-\x3A\x3C-\x5B\x5D-\x7E]+$/.test(value))
      return null;
  }
  return value ?? null;
}

function validText(value) {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 128 &&
    value.trim() === value &&
    !/\p{Cc}/u.test(value)
  );
}

function current(expiresAt) {
  return Number.isSafeInteger(expiresAt) && expiresAt > Date.now();
}

function coordinator(organization, membership, subjectId) {
  return (
    organization?.verified === true &&
    validText(organization.id) &&
    ['organizer', 'enterprise'].includes(organization.side) &&
    validText(subjectId) &&
    membership?.subjectId === subjectId &&
    membership.organizationId === organization.id &&
    membership.active === true &&
    membership.canCoordinate === true
  );
}

function assigned(link, from, to, subject) {
  return (
    link?.active === true &&
    link.organizationId === from &&
    link.partnerId === to &&
    link.coordinatorId === subject
  );
}

function allowedPartners(organization, subjectId, partners) {
  const byId = new Map();
  for (const peer of partners) {
    const other = peer?.organization;
    if (!validText(other?.id)) continue;
    const { id, name } = other;
    const coordinatorId = peer?.membership?.subjectId;
    // The expert API cannot disambiguate multiple current assignments.
    // Check before filtering by subject so both sides deny a conflicting pair.
    if (
      byId.has(id) ||
      !coordinator(other, peer?.membership, coordinatorId) ||
      id === organization.id ||
      other.side === organization.side ||
      coordinatorId === subjectId ||
      !validText(name) ||
      !assigned(peer.outgoing, organization.id, id, subjectId) ||
      !assigned(peer.incoming, id, organization.id, coordinatorId)
    ) {
      byId.set(id, null);
    } else {
      byId.set(id, { id, name, coordinatorId });
    }
  }
  return [...byId.values()].filter(Boolean);
}

// Only use a binding from the verified session. Reuse the same checks for a
// fresh snapshot supplied under the write transaction, including on retry.
export function organizationFromAccess(
  { sessionId, subjectId, expiresAt },
  access,
) {
  const session = access?.session;
  if (
    session?.active !== true ||
    session.sessionId !== sessionId ||
    session.subjectId !== subjectId ||
    !current(session.expiresAt) ||
    !current(expiresAt)
  )
    return null;

  const identity = {
    authenticated: true,
    subjectId,
    expiresAt: Math.min(expiresAt, session.expiresAt),
  };
  const { organization, membership, partners } = access;
  if (
    !coordinator(organization, membership, subjectId) ||
    organization.id !== session.organizationId ||
    !Array.isArray(partners)
  )
    return { ...identity, verified: false, canCoordinate: false };

  return {
    ...identity,
    sessionId,
    verified: true,
    canCoordinate: true,
    id: organization.id,
    side: organization.side,
    partners: allowedPartners(organization, subjectId, partners),
  };
}

// True when the server composition root supplied every session dependency.
export function authConfigured(auth) {
  return (
    trustedOrigin(auth?.origin) &&
    typeof auth.cookieName === 'string' &&
    /^[a-zA-Z0-9_.-]+$/.test(auth.cookieName) &&
    typeof auth.verifySession === 'function' &&
    typeof auth.readAccess === 'function'
  );
}

// A missing dependency leaves the route disabled. There is no local session mode.
export function createOrganizationVerifier({
  origin,
  cookieName,
  verifySession,
  readAccess,
} = {}) {
  if (!authConfigured({ origin, cookieName, verifySession, readAccess }))
    return null;

  return async function verifyOrganization(req) {
    const value = readCredential(req, origin, cookieName);
    if (value === null) return null;

    try {
      const proof = await verifySession(value);
      if (proof?.authenticated !== true) return null;
      const { sessionId, subjectId, expiresAt } = proof;
      if (!validText(sessionId) || !validText(subjectId) || !current(expiresAt))
        return null;

      // One fresh, consistent read. Only this binding selects the active tenant.
      const access = await readAccess({ sessionId, subjectId });
      return organizationFromAccess(
        { sessionId, subjectId, expiresAt },
        access,
      );
    } catch {
      throw new Error('Organization access unavailable');
    }
  };
}
