// Test-only session provider and access snapshots for the API and browser tests.
import { sqliteExpertStore } from '../server/expert-sqlite.mjs';

export const origin = 'https://app.example.test';

function member(id, side, subjectId) {
  return {
    organization: { id, side, name: 'Test ' + id, verified: true },
    membership: {
      organizationId: id,
      subjectId,
      active: true,
      canCoordinate: true,
    },
  };
}

function link(from, to) {
  return {
    organizationId: from.organization.id,
    partnerId: to.organization.id,
    coordinatorId: from.membership.subjectId,
    active: true,
  };
}

export function expertFixture(path) {
  const sessions = new Map();
  const proofs = new Map();
  const expiresAt = Date.now() + 3600000;
  function add(name, actor, ...peers) {
    const key = {
      sessionId: 'sid-' + name,
      subjectId: actor.membership.subjectId,
    };
    proofs.set(name, { ...key, authenticated: true, expiresAt });
    sessions.set(
      name,
      structuredClone({
        ...actor,
        session: {
          ...key,
          organizationId: actor.organization.id,
          active: true,
          expiresAt,
        },
        partners: peers.map((peer) => ({
          ...peer,
          outgoing: link(actor, peer),
          incoming: link(peer, actor),
        })),
      }),
    );
  }
  const org = member('org-1', 'organizer', 'user-a');
  const org2 = member('org-2', 'organizer', 'user-e');
  const biz = member('biz-1', 'enterprise', 'user-b');
  add('org', org, biz);
  add('org2', org2, biz);
  add('biz', biz, org, org2);
  add('org-peer', member('org-1', 'organizer', 'user-c'), biz);
  add('biz-peer', member('biz-1', 'enterprise', 'user-d'), org);
  add('other', member('biz-2', 'enterprise', 'user-b'), org);
  add('revoked', biz);
  for (const name of ['invalid', 'expired', 'guest', 'pending', 'restricted'])
    add(name, org, biz);
  proofs.get('invalid').subjectId = '';
  proofs.delete('guest');
  sessions.get('expired').session.expiresAt = 1;
  sessions.get('pending').organization.verified = false;
  sessions.get('restricted').membership.canCoordinate = false;

  const auth = {
    origin,
    cookieName: 'session',
    verifySession: (value) => structuredClone(proofs.get(value) ?? null),
    readAccess({ sessionId, subjectId }) {
      for (const snapshot of sessions.values()) {
        const session = snapshot.session;
        if (session.sessionId === sessionId && session.subjectId === subjectId)
          return structuredClone(snapshot);
      }
      return null;
    },
  };

  // SQLite locks the requests only. In-memory grants are not atomic with commit.
  const sqlite = sqliteExpertStore(path);
  const store = {
    list: sqlite.list,
    read: sqlite.read,
    createInTransaction(key, draft, submission, authorize, beforeCommit) {
      return sqlite.create(
        draft,
        submission,
        () => authorize(auth.readAccess(key)),
        () => beforeCommit(auth.readAccess(key)),
      );
    },
    updateInTransaction(key, actor, id, transition, beforeCommit) {
      return sqlite.update(
        actor,
        id,
        (record) => transition(record, auth.readAccess(key)),
        () => beforeCommit(auth.readAccess(key)),
      );
    },
  };
  return { auth, store, sessions };
}
