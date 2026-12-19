import type { AccessSnapshot, SessionKey } from './b2b-auth.mjs';

export const NAME_MAX: 120;
export const WEBSITE_MAX: 200;
export const ORGANIZATION_KINDS: readonly [
  'company',
  'club',
  'school',
  'association',
  'other',
];
export const SIDES: readonly ['organizer', 'enterprise'];

export type OrganizationKind = (typeof ORGANIZATION_KINDS)[number];
export type OrganizationSide = (typeof SIDES)[number];

/**
 * What the session layer vouches for. The organization does not have to be
 * verified yet; `side` says which B2B side it signed up as.
 */
export interface VerificationIdentity {
  authenticated: true;
  /** This member may ask for verification on the organization's behalf. */
  authorized: true;
  originVerified: true;
  /** Stable session subject; stored only as a SHA-256 digest. */
  subject: string;
  organization: string;
  side: OrganizationSide;
  /** Unix ms. */
  expiresAt: number;
  /**
   * Internal session reference (server/b2b-access.mjs), never a credential.
   * The store reads access for it before commit; without it the API is 503.
   */
  sessionId: string;
}

/** What the store keeps: one request per organization. */
export interface VerificationRecord {
  id: string;
  kind: OrganizationKind;
  name: string;
  /** https origin only, never fetched. */
  website: string | null;
  side: OrganizationSide;
  /** SHA-256 hex of the requesting member's subject. */
  requester: string;
  /** Unix ms, from the store's clock. */
  submittedAt: number;
}

export interface VerificationState {
  version: 1;
  request: VerificationRecord | null;
}

export interface VerificationStore {
  /**
   * Serializes read, store time and write for one organization in one
   * transaction and returns the committed value. A missing record is null.
   * In the same transaction, reads the access snapshot for `key` from the
   * authoritative membership source (null for an unknown session) and keeps
   * it consistent until commit, so a revocation cannot slip in between.
   * A throw from `update` must roll back. Without a snapshot the API is 503.
   */
  atomic<T>(
    scope: string,
    update: (
      state: VerificationState | null,
      nowMs: number,
      access: AccessSnapshot | null,
    ) => { state: VerificationState; value: T },
    key: SessionKey,
  ): Promise<T>;
}

/** A decision recorded by an authorized human reviewer, elsewhere. */
export interface VerificationDecision {
  outcome: 'verified' | 'rejected';
  /** Unix ms. */
  decidedAt: number;
  /** The request this decision is about. */
  requestId: string;
}

export interface VerificationDecisions {
  get(
    organization: string,
    signal: AbortSignal,
  ): VerificationDecision | null | Promise<VerificationDecision | null>;
}

export interface PublicVerificationRequest {
  id: string;
  kind: OrganizationKind;
  name: string;
  website: string | null;
  side: OrganizationSide;
  submittedAt: string;
  review: 'human-required';
  evidence: 'not-collected';
  notifications: 'not-sent';
}

export type VerificationRequest =
  | { action: 'status' }
  | {
      action: 'submit';
      request: {
        kind: OrganizationKind;
        name: string;
        website: string | null;
      };
    };

export function hasPersonalData(text: string): boolean;
export function parseVerificationRequest(
  body: unknown,
):
  | VerificationRequest
  | { status: 400; json: { error: string }; headers: undefined };
export function identityStatus(identity: unknown, now?: number): 0 | 401 | 403;
export function handleOrgVerificationRequest(
  request: Request,
): Promise<Response>;
export function serveOrgVerification(
  req: import('node:http').IncomingMessage,
  res: import('node:http').ServerResponse,
): Promise<void>;
export function createOrgVerificationHandlers(options?: {
  enabled: boolean;
  verify: (
    request: Request | import('node:http').IncomingMessage,
    signal: AbortSignal,
    bodySha256: string,
    context: { action: 'submit' | 'status' },
  ) => VerificationIdentity | null | Promise<VerificationIdentity | null>;
  store: VerificationStore;
  decisions: VerificationDecisions;
}): {
  handleOrgVerificationRequest: typeof handleOrgVerificationRequest;
  serveOrgVerification: typeof serveOrgVerification;
};
