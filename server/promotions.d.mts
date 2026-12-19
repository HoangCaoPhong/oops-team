import type { AccessSnapshot, SessionKey } from './b2b-auth.mjs';

export const CONTEST_MAX: 120;
export const TITLE_MAX: 70;
export const MESSAGE_MAX: 280;
export const LIST_MAX: 100;

export interface PromotionIdentity {
  authenticated: boolean;
  /**
   * The session layer's decision that this member may manage promotions and
   * that the organization's plan includes them.
   */
  authorized: boolean;
  originVerified: boolean;
  /** Organizer verification approved for this organization. */
  organizationVerified: boolean;
  /** Only an organizer may promote a contest to contestants. */
  side: 'organizer' | 'enterprise';
  subject: string;
  organization: string;
  expiresAt: number;
  /**
   * Internal session reference (server/b2b-access.mjs), never a credential.
   * The store reads access for it before commit; without it the API is 503.
   */
  sessionId: string;
}

export interface DraftRecord {
  id: string;
  /** Client-generated UUID that makes a retried create safe. */
  submissionId: string;
  contest: string;
  title: string;
  message: string;
  /** SHA-256 of the session subject, never the subject itself. */
  sender: string;
  createdAt: number;
}

export interface PromotionState {
  version: 1;
  drafts: DraftRecord[];
}

export interface PromotionStore {
  /**
   * Serializes read, store time (Unix ms) and write for one scope in one
   * transaction. Reads a missing record as null and throws on failure. The
   * scope is "contest-promotions:" followed by the organization.
   * In the same transaction, reads the access snapshot for `key` from the
   * authoritative membership source (null for an unknown session) and keeps
   * it consistent until commit, so a revocation cannot slip in between.
   * A throw from `update` must roll back. Without a snapshot the API is 503.
   */
  atomic<T>(
    scope: string,
    update: (
      state: PromotionState | null,
      nowMs: number,
      access: AccessSnapshot | null,
    ) => { state: PromotionState; value: T },
    key: SessionKey,
  ): Promise<T>;
}

export interface PublicDraft {
  id: string;
  submissionId: string;
  contest: string;
  title: string;
  message: string;
  audience: 'contestants';
  createdAt: string;
  status: 'pending-review';
  display: 'not-displayed';
  delivery: 'not-sent';
  billing: 'not-charged';
}

export type PromotionRequest =
  | { action: 'list' }
  | {
      action: 'create';
      submissionId: string;
      contest: string;
      title: string;
      message: string;
    };

export function hasContactDetails(text: string): boolean;
export function hasLink(text: string): boolean;
export function parsePromotionRequest(
  body: unknown,
): PromotionRequest | { status: 400; json: { error: string } };
export function identityStatus(identity: unknown, now?: number): 0 | 401 | 403;

export function handlePromotionRequest(request: Request): Promise<Response>;
export function servePromotions(
  req: import('node:http').IncomingMessage,
  res: import('node:http').ServerResponse,
): Promise<void>;

export function createPromotionHandlers(options?: {
  enabled: boolean;
  verify: (
    request: Request | import('node:http').IncomingMessage,
    signal: AbortSignal,
    bodySha256: string,
    context: { action: PromotionRequest['action'] },
  ) => PromotionIdentity | null | Promise<PromotionIdentity | null>;
  store: PromotionStore;
  /** Per organization. Required: there is no default number. */
  limit: { max: number; windowMs: number };
}): {
  handlePromotionRequest: typeof handlePromotionRequest;
  servePromotions: typeof servePromotions;
};
