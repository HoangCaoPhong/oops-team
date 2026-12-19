export function generateOverview(
  body: unknown,
): Promise<{ status: number; json: unknown }>;
export function handleOverviewRequest(request: Request): Promise<Response>;
export function serveOverview(
  req: import('node:http').IncomingMessage,
  res: import('node:http').ServerResponse,
): Promise<void>;

interface OverviewIdentity {
  subject: string;
  expiresAt: number;
  authenticated: boolean;
  authorized: boolean;
  originVerified: boolean;
}

export interface OverviewQuotaStore {
  atomic<T extends number | boolean | null>(
    update: (state: unknown, nowMs: number) => { state: unknown; value: T },
  ): Promise<T>;
}

export function createOverviewHandlers(options?: {
  enabled: boolean;
  openai?: {
    model: string;
    send: (url: string, options: RequestInit) => Promise<Response>;
  };
  verify: (
    request: Request | import('node:http').IncomingMessage,
    signal: AbortSignal,
    bodySha256: string,
  ) => OverviewIdentity | null | Promise<OverviewIdentity | null>;
  store: OverviewQuotaStore;
}): {
  handleOverviewRequest: typeof handleOverviewRequest;
  serveOverview: typeof serveOverview;
};
