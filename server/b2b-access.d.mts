import type { IncomingMessage } from 'node:http';
import type {
  AccessSnapshot,
  OrganizationAuth,
  SessionKey,
} from './b2b-auth.mjs';

/** Membership flags that open an Enterprise API, one per API. */
export type Capability = 'canSearchTalent' | 'canInviteCandidates';

export const CAPABILITIES: Readonly<Record<Capability, 'enterprise'>>;

export interface Member {
  sessionId: string;
  subject: string;
  /** Empty unless authorized. */
  organization: string;
  expiresAt: number;
  authorized: boolean;
}

/** The identity shape the talent search and recruitment handlers accept. */
export interface MemberIdentity {
  authenticated: true;
  authorized: boolean;
  originVerified: true;
  /** Mirrors authorized: only approved organizations are authorized. */
  organizationVerified: boolean;
  subject: string;
  organization: string;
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
