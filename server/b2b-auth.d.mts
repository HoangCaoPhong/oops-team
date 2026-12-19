import type { IncomingMessage } from 'node:http';

type Side = 'organizer' | 'enterprise';
type Lookup<T> = T | null | Promise<T | null>;
export type SessionKey = { sessionId: string; subjectId: string };
type Organization = { id: string; side: Side; verified: boolean };
type Membership = {
  organizationId: string;
  subjectId: string;
  active: boolean;
  canCoordinate: boolean;
};

type Assignment = {
  organizationId: string;
  partnerId: string;
  /** The coordinator of organizationId. */
  coordinatorId: string;
  active: boolean;
};

export interface AccessSnapshot {
  session: SessionKey & {
    organizationId: string;
    active: boolean;
    expiresAt: number;
  };
  organization: Organization | null;
  membership: Membership | null;
  partners: {
    organization: Organization & { name: string };
    membership: Membership;
    outgoing: Assignment;
    incoming: Assignment;
  }[];
}

export interface OrganizationAuth {
  origin: string;
  cookieName: string;
  verifySession: (
    cookieValue: string,
  ) => Lookup<SessionKey & { authenticated: true; expiresAt: number }>;
  readAccess: (key: SessionKey) => Lookup<AccessSnapshot>;
}

type Identity = { authenticated: true; subjectId: string; expiresAt: number };
export type OrganizationActor = Identity & {
  /** Internal reference for transactional access checks, never a credential. */
  sessionId: string;
  verified: true;
  canCoordinate: true;
  id: string;
  side: Side;
  partners: { id: string; name: string; coordinatorId: string }[];
};

type Denied = Identity & { verified: false; canCoordinate: false };
export type VerifyOrganization = (
  req: IncomingMessage,
) => Promise<OrganizationActor | Denied | null>;

export function organizationFromAccess(
  binding: SessionKey & { expiresAt: number },
  access: AccessSnapshot | null,
): OrganizationActor | Denied | null;

export function createOrganizationVerifier(
  options?: OrganizationAuth,
): VerifyOrganization | null;
