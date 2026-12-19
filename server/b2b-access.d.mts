import type { IncomingMessage } from 'node:http';
import type {
  AccessSnapshot,
  OrganizationAuth,
  SessionKey,
} from './b2b-auth.mjs';

type Side = 'organizer' | 'enterprise';

/** Membership flags that open a B2B API, one per API. */
export type Capability =
  | 'canSearchTalent'
  | 'canInviteCandidates'
  | 'canPromoteContests'
  | 'canManageSponsorship'
  | 'canRequestVerification';

/** Which sides may hold a flag, and whether the organization must be approved. */
export const CAPABILITIES: Readonly<
  Record<Capability, Readonly<{ sides: readonly Side[]; verified: boolean }>>
>;

export interface Member {
  sessionId: string;
  subject: string;
  /** Empty unless authorized. */
  organization: string;
  /** Empty unless authorized. */
  side: Side | '';
  /** The organization is approved. False unless authorized. */
  verified: boolean;
  expiresAt: number;
  authorized: boolean;
}

/** The identity shape the B2B handlers accept. */
export interface MemberIdentity {
  authenticated: true;
  authorized: boolean;
  originVerified: true;
  /** The organization is approved. */
  organizationVerified: boolean;
  subject: string;
  organization: string;
  side: Side | '';
  expiresAt: number;
  /** Internal reference for the store's check before commit, never a credential. */
  sessionId: string;
}

export function memberFromAccess(
  binding: SessionKey & { expiresAt: number },
  access: AccessSnapshot | null | undefined,
  capability: Capability,
  now?: number,
): Member | null;

export function createMemberVerify(options?: {
  auth?: OrganizationAuth;
  capability?: Capability;
}):
  | ((request: IncomingMessage | Request) => Promise<MemberIdentity | null>)
  | null;

/** The store rolled back because access was revoked or ran out before commit. */
export class AccessRefused extends Error {
  constructor(status: 401 | 403);
  readonly status: 401 | 403;
}

export interface TransactionGuard {
  /** Pass to store.atomic as the session reference. */
  key: SessionKey;
  /** Call first in the update callback; throws to roll back. */
  check(access: AccessSnapshot | null | undefined, now: number): void;
  /** The error to throw after a failed store call. */
  settle(error: unknown): unknown;
}

export function transactionGuard(
  identity: {
    sessionId?: unknown;
    subject?: unknown;
    organization?: unknown;
    side?: unknown;
    expiresAt?: unknown;
  } | null,
  capability: Capability,
): TransactionGuard | null;
