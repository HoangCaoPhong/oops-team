export const MESSAGE_MAX: 500;
export const POSITION_MAX: 80;
export const LIST_MAX: 100;

export interface RecruitmentIdentity {
  authenticated: boolean;
  /** The session layer's decision that this member may act on invitations. */
  authorized: boolean;
  originVerified: boolean;
  /** Business verification approved for this organization (checklist E1). */
  organizationVerified: boolean;
  subject: string;
  organization: string;
  expiresAt: number;
}

export interface RecruitmentCandidate {
  handle: string;
  /** The candidate's own opt-in to recruiter contact. */
  openToRecruiters: boolean;
  demo?: boolean;
}

export interface InvitationRecord {
  id: string;
  candidate: string;
  position: string;
  message: string;
  sender: string;
  createdAt: number;
}

export interface InvitationState {
  version: 1;
  invitations: InvitationRecord[];
}

export interface InvitationStore {
  /**
   * Serializes read, store time (Unix ms) and write for one organization in
   * one transaction. Reads a missing record as null and throws on failure.
   */
  atomic<T>(
    scope: string,
    update: (
      state: InvitationState | null,
      nowMs: number,
    ) => { state: InvitationState; value: T },
  ): Promise<T>;
}

export interface PublicInvitation {
  id: string;
  candidate: string;
  position: string;
  message: string;
  createdAt: string;
  status: 'recorded';
  delivery: 'not-sent';
}

export type InvitationRequest =
  | { action: 'list' }
  | { action: 'create'; candidate: string; position: string; message: string };

export function hasContactDetails(text: string): boolean;
export function parseInvitationRequest(
  body: unknown,
): InvitationRequest | { status: 400; json: { error: string } };
export function identityStatus(identity: unknown, now?: number): 0 | 401 | 403;

export function handleRecruitmentRequest(request: Request): Promise<Response>;
export function serveRecruitment(
  req: import('node:http').IncomingMessage,
  res: import('node:http').ServerResponse,
): Promise<void>;

export function createRecruitmentHandlers(options?: {
  enabled: boolean;
  verify: (
    request: Request | import('node:http').IncomingMessage,
    signal: AbortSignal,
    bodySha256: string,
    context: { action: InvitationRequest['action'] },
  ) => RecruitmentIdentity | null | Promise<RecruitmentIdentity | null>;
  candidates: {
    get(
      handle: string,
      signal: AbortSignal,
    ): RecruitmentCandidate | null | Promise<RecruitmentCandidate | null>;
  };
  store: InvitationStore;
  /** Per organization. Required: there is no default number. */
  limit: { max: number; windowMs: number };
}): {
  handleRecruitmentRequest: typeof handleRecruitmentRequest;
  serveRecruitment: typeof serveRecruitment;
};
