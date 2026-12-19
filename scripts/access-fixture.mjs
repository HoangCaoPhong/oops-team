// What the membership source holds for the session of a test identity, as a
// store reads it inside its transaction (server/b2b-auth.d.mts). `changes`
// overrides single fields to model a revocation. Fictional IDs only.
export function accessSnapshot(identity, key, now, capability, changes = {}) {
  const organizationId = identity.organization;
  return {
    session: {
      sessionId: key.sessionId,
      subjectId: key.subjectId,
      organizationId,
      active: true,
      expiresAt: now + 3_600_000,
      ...changes.session,
    },
    organization: {
      id: organizationId,
      side: identity.side,
      verified: identity.organizationVerified !== false,
      ...changes.organization,
    },
    membership: {
      organizationId,
      subjectId: key.subjectId,
      active: true,
      canCoordinate: false,
      [capability]: true,
      ...changes.membership,
    },
    partners: [],
  };
}
