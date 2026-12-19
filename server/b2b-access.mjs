// Session and membership access for the B2B APIs other than expert
// coordination: talent search (E5), recruitment invitations (E4), contest
// promotions, sponsorship requests and organization verification. It reuses
// the ports of the coordination API (b2b-auth.mjs), so one session source and
// one membership source serve every B2B API. Nothing here issues sessions,
// reads secrets, picks a provider or opens a route: the server composition
// root supplies `auth`, and without it every factory returns null and the
// routes stay 503.
import { authConfigured, readCredential } from './b2b-auth.mjs';

// Stable internal IDs in the form the B2B handlers accept.
const ID = /^[\x21-\x7E]{1,128}$/;
const id = (value) => typeof value === 'string' && ID.test(value);
const live = (expiresAt, now) =>
  Number.isSafeInteger(expiresAt) && expiresAt > now;
const BOTH = Object.freeze(['organizer', 'enterprise']);

// Each capability is a separate yes/no decision of the membership source for
// one member of one organization (docs/b2b-access.md derives them from the
// member's role). No role, plan or default grants one here, and canCoordinate
// implies none of them. Only asking for verification works before approval.
export const CAPABILITIES = Object.freeze({
  canSearchTalent: Object.freeze({
    sides: Object.freeze(['enterprise']),
    verified: true,
  }),
  canInviteCandidates: Object.freeze({
    sides: Object.freeze(['enterprise']),
    verified: true,
  }),
  canPromoteContests: Object.freeze({
    sides: Object.freeze(['organizer']),
    verified: true,
  }),
  canManageSponsorship: Object.freeze({ sides: BOTH, verified: true }),
  canRequestVerification: Object.freeze({ sides: BOTH, verified: false }),
});

function rule(capability) {
  if (!Object.hasOwn(CAPABILITIES, capability))
    throw new TypeError('Unknown B2B capability');
  return CAPABILITIES[capability];
}

// The decision for one capability on one access snapshot. Returns null when
// the session is not current, otherwise a member that is authorized only for
// an organization of an allowed side, approved unless the capability says
// otherwise, bound to this session, where the member is active and holds the
// capability. `now` is the caller's clock; a store passes its transaction
// clock when it checks again before commit.
export function memberFromAccess(
  binding,
  access,
  capability,
  now = Date.now(),
) {
  const { sides, verified } = rule(capability);
  const { sessionId, subjectId, expiresAt } = binding ?? {};
  const session = access?.session;
  if (
    !id(sessionId) ||
    !id(subjectId) ||
    session?.active !== true ||
    session.sessionId !== sessionId ||
    session.subjectId !== subjectId ||
    !live(session.expiresAt, now) ||
    !live(expiresAt, now)
  )
    return null;

  const member = {
    sessionId,
    subject: subjectId,
    expiresAt: Math.min(expiresAt, session.expiresAt),
    organization: '',
    side: '',
    verified: false,
    authorized: false,
  };
  // Only the server-side session binding selects the organization.
  const organizationId = session.organizationId;
  const { organization, membership } = access;
  if (
    id(organizationId) &&
    organization?.id === organizationId &&
    sides.includes(organization.side) &&
    (organization.verified === true || !verified) &&
    membership?.organizationId === organizationId &&
    membership.subjectId === subjectId &&
    membership.active === true &&
    membership[capability] === true
  ) {
    member.organization = organizationId;
    member.side = organization.side;
    member.verified = organization.verified === true;
    member.authorized = true;
  }
  return member;
}

// The `verify` dependency of the B2B handlers, for Node and Web requests:
// canSearchTalent for talent search, canInviteCandidates for invitations,
// canPromoteContests for contest promotions, canManageSponsorship for
// sponsorship requests and canRequestVerification for verification.
// Returns null when the configuration is incomplete. The returned function
// resolves null for a missing or invalid session, an identity with
// authorized: false when the member lacks the capability, and throws when a
// dependency fails, which the handlers answer with 503. Nothing is cached:
// each call asks both sources again, so a revocation applies on the next call.
export function createMemberVerify({ auth, capability } = {}) {
  if (!Object.hasOwn(CAPABILITIES, capability) || !authConfigured(auth))
    return null;
  const { origin, cookieName, verifySession, readAccess } = auth;

  return async function verifyMember(request) {
    // Exact configured origin, same-origin fetch metadata, one valid cookie.
    const value = readCredential(request, origin, cookieName);
    if (value === null) return null;
    try {
      const proof = await verifySession(value);
      if (proof?.authenticated !== true) return null;
      const { sessionId, subjectId, expiresAt } = proof;
      if (!id(sessionId) || !id(subjectId) || !live(expiresAt, Date.now()))
        return null;
      // The cookie never reaches the membership source, only the session key.
      const access = await readAccess({ sessionId, subjectId });
      const member = memberFromAccess(
        { sessionId, subjectId, expiresAt },
        access,
        capability,
      );
      if (member === null) return null;
      return {
        authenticated: true,
        authorized: member.authorized,
        originVerified: true,
        organizationVerified: member.verified,
        subject: member.subject,
        organization: member.organization,
        side: member.side,
        expiresAt: member.expiresAt,
        // Internal reference for the store's check before commit, never a credential.
        sessionId: member.sessionId,
      };
    } catch {
      throw new Error('Member access unavailable');
    }
  };
}

// The store rolled back because access was revoked or ran out between the
// session check and the commit. Handlers answer 401 or 403.
export class AccessRefused extends Error {
  constructor(status) {
    super('Access refused in the store transaction');
    this.name = 'AccessRefused';
    this.status = status;
  }
}

// Binds one request's identity to a store transaction. Pass `key` to
// store.atomic as the session reference; call check(access, now) first in the
// update callback, with the snapshot and clock of that transaction; after a
// failed store call, throw settle(error), which keeps a refusal decided
// inside even when the store wraps the error. Returns null when the identity
// carries no session reference: the handler then answers 503.
export function transactionGuard(identity, capability) {
  const { sides } = rule(capability);
  if (!id(identity?.sessionId) || !id(identity.subject)) return null;
  const key = { sessionId: identity.sessionId, subjectId: identity.subject };
  let refusal = 0;
  return {
    key,
    check(access, now) {
      // A retried attempt starts over.
      refusal = 0;
      if (access === undefined)
        throw new Error('No transaction-bound access snapshot');
      const member = memberFromAccess(
        { ...key, expiresAt: identity.expiresAt },
        access,
        capability,
        now,
      );
      // A single-side capability needs no side in the identity.
      const sameSide =
        identity.side === undefined
          ? sides.length === 1
          : member?.side === identity.side;
      const status =
        member === null
          ? 401
          : member.authorized === true &&
              member.organization === identity.organization &&
              sameSide
            ? 0
            : 403;
      if (status !== 0) {
        refusal = status;
        throw new AccessRefused(status);
      }
    },
    settle(error) {
      return refusal !== 0 ? new AccessRefused(refusal) : error;
    },
  };
}
