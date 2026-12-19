// Session and membership access for the Enterprise B2B APIs: talent search
// (checklist E5) and recruitment invitations (E4). It reuses the ports of the
// coordination API (b2b-auth.mjs), so one session source and one membership
// source serve every B2B API. Nothing here issues sessions, reads secrets,
// picks a provider or opens a route: the server composition root supplies
// `auth`, and without it every factory returns null and the routes stay 503.
import { authConfigured, readCredential } from './b2b-auth.mjs';

// Stable internal IDs in the form the Enterprise handlers accept.
const ID = /^[\x21-\x7E]{1,128}$/;
const id = (value) => typeof value === 'string' && ID.test(value);
const live = (expiresAt, now) =>
  Number.isSafeInteger(expiresAt) && expiresAt > now;

// Each capability is a separate yes/no decision of the membership source for
// one member of one organization, and belongs to the Enterprise side only.
// No role, plan or default grants it, and canCoordinate does not imply it.
export const CAPABILITIES = Object.freeze({
  canSearchTalent: 'enterprise',
  canInviteCandidates: 'enterprise',
});

// The decision for one capability on one access snapshot. Returns null when
// the session is not current, otherwise a member that is authorized only for
// an approved organization of the right side, bound to this session, where
// the member is active and holds the capability. `now` is the caller's clock;
// a store passes its transaction clock when it checks again before commit.
export function memberFromAccess(
  binding,
  access,
  capability,
  now = Date.now(),
) {
  if (!Object.hasOwn(CAPABILITIES, capability))
    throw new TypeError('Unknown B2B capability');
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
    authorized: false,
  };
  // Only the server-side session binding selects the organization.
  const organizationId = session.organizationId;
  const { organization, membership } = access;
  if (
    id(organizationId) &&
    organization?.verified === true &&
    organization.id === organizationId &&
    organization.side === CAPABILITIES[capability] &&
    membership?.organizationId === organizationId &&
    membership.subjectId === subjectId &&
    membership.active === true &&
    membership[capability] === true
  ) {
    member.organization = organizationId;
    member.authorized = true;
  }
  return member;
}

// The `verify` dependency of createTalentSearchHandlers (canSearchTalent) or
// createRecruitmentHandlers (canInviteCandidates), for Node and Web requests.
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
        organizationVerified: member.authorized,
        subject: member.subject,
        organization: member.organization,
        expiresAt: member.expiresAt,
        // Internal reference for the store's check before commit, never a credential.
        sessionId: member.sessionId,
      };
    } catch {
      throw new Error('Member access unavailable');
    }
  };
}
