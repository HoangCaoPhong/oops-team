import type { AccessSnapshot, SessionKey } from './b2b-auth.mjs';

export const TITLE_MAX: 80;
export const MESSAGE_MAX: 500;
export const LIST_MAX: 100;

export type OrganizationSide = 'organizer' | 'enterprise';

export interface SponsorshipIdentity {
  authenticated: boolean;
  /** The session layer's decision that this member may act on sponsorship requests. */
  authorized: boolean;
  originVerified: boolean;
  /** Business verification approved for this organization (checklist E1). */
  organizationVerified: boolean;
  subject: string;
  organization: string;
  /** Which side the organization is on, from the trusted membership record. */
  side: OrganizationSide;
  expiresAt: number;
  /**
   * Internal session reference (server/b2b-access.mjs), never a credential.
   * The store reads access for it before commit; without it the API is 503.
   */
  sessionId: string;
}

export interface SponsorshipOrganization {
  id: string;
  side: OrganizationSide;
  verified: boolean;
  /** The organization's own opt-in to receive sponsorship requests. */
  acceptsSponsorshipRequests: boolean;
  demo?: boolean;
}

export interface SponsorshipCompetition {
  id: string;
  /** Organizer organization id, not the display name. */
  organizer: string;
  demo?: boolean;
}

export interface SponsorshipRecord {
  id: string;
  recipient: string;
  competition: string;
  title: string;
  message: string;
  /** SHA-256 of the sending member's subject; never returned. */
  sender: string;
  createdAt: number;
}

export interface SponsorshipState {
  version: 1;
  requests: SponsorshipRecord[];
}

export interface SponsorshipStore {
  /**
   * Serializes read, store time (Unix ms) and write for one organization in
   * one transaction. Reads a missing record as null and throws on failure.
   * In the same transaction, reads the access snapshot for `key` from the
   * authoritative membership source (null for an unknown session) and keeps
   * it consistent until commit, so a revocation cannot slip in between.
   * A throw from `update` must roll back. Without a snapshot the API is 503.
   */
  atomic<T>(
    scope: string,
    update: (
      state: SponsorshipState | null,
      nowMs: number,
      access: AccessSnapshot | null,
    ) => { state: SponsorshipState; value: T },
    key: SessionKey,
  ): Promise<T>;
}

export interface PublicSponsorshipRequest {
  id: string;
  recipient: string;
  competition: string;
  title: string;
  message: string;
  createdAt: string;
  status: 'recorded';
  delivery: 'not-sent';
  payment: 'none';
}

export type SponsorshipRequest =
  | { action: 'list' }
  | {
      action: 'create';
      recipient: string;
      competition: string;
      title: string;
      message: string;
    };

export function hasContactDetails(text: string): boolean;
export function parseSponsorshipRequest(
  body: unknown,
): SponsorshipRequest | { status: 400; json: { error: string } };
export function identityStatus(identity: unknown, now?: number): 0 | 401 | 403;

export function handleSponsorshipRequest(request: Request): Promise<Response>;
export function serveSponsorship(
  req: import('node:http').IncomingMessage,
  res: import('node:http').ServerResponse,
): Promise<void>;

export function createSponsorshipHandlers(options?: {
  enabled: boolean;
  verify: (
    request: Request | import('node:http').IncomingMessage,
    signal: AbortSignal,
    bodySha256: string,
    context: { action: SponsorshipRequest['action'] },
  ) => SponsorshipIdentity | null | Promise<SponsorshipIdentity | null>;
  /** Trusted directory. Unknown ids resolve to null. */
  directory: {
    organization(
      id: string,
      signal: AbortSignal,
    ): SponsorshipOrganization | null | Promise<SponsorshipOrganization | null>;
    competition(
      id: string,
      signal: AbortSignal,
    ): SponsorshipCompetition | null | Promise<SponsorshipCompetition | null>;
  };
  store: SponsorshipStore;
  /** Per sending organization. Required: there is no default number. */
  limit: { max: number; windowMs: number };
  /** Which side may start a request. Required: no side is allowed by default. */
  initiators: OrganizationSide[];
}): {
  handleSponsorshipRequest: typeof handleSponsorshipRequest;
  serveSponsorship: typeof serveSponsorship;
};
