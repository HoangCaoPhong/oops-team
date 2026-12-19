import type { IncomingMessage, ServerResponse } from 'node:http';
import type {
  AccessSnapshot,
  OrganizationActor,
  OrganizationAuth,
  SessionKey,
} from './b2b-auth.mjs';

type Viewer = Omit<OrganizationActor, 'sessionId'>;
type Result<T> = T | Promise<T>;
type Guard = (access: AccessSnapshot | null) => void;

// Existing domain object. Session references stay separate from request data.
interface ExpertRequest {
  id: string;
  organizer: string;
  enterprise: string;
  assignees: { organizer: string; enterprise: string };
  event: string;
  skills: string;
  role: 'mentor' | 'judge' | 'expert';
  deadline: string;
  version: number;
  status: 'open' | 'proposed' | 'confirmed' | 'declined';
  organizerConfirmed: boolean;
  enterpriseConfirmed: boolean;
  expert?: string;
  slot?: string;
  proposedBy?: Viewer['side'];
}

export interface ExpertStore {
  list(actor: Viewer): Result<ExpertRequest[]>;
  read(actor: Viewer, id: string): Result<ExpertRequest | null | undefined>;
  // Guards run synchronously on the latest transaction-bound access snapshot.
  // Throw => roll back. Serialize with revocations through commit, including retries.
  createInTransaction(
    key: SessionKey,
    draft: ExpertRequest,
    submissionId: string,
    authorize: Guard,
    beforeCommit: Guard,
  ): Result<ExpertRequest>;
  updateInTransaction(
    key: SessionKey,
    actor: Viewer,
    id: string,
    transition: (
      record: ExpertRequest,
      access: AccessSnapshot | null,
    ) => ExpertRequest,
    beforeCommit: Guard,
  ): Result<ExpertRequest | null | undefined>;
}

export interface ExpertOptions {
  auth: OrganizationAuth;
  store: ExpertStore;
}

export function serveExpertRequests(
  req: IncomingMessage,
  res: ServerResponse,
  options?: ExpertOptions,
): Promise<void>;
