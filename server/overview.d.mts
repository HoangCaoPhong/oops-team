export function generateOverview(
  body: unknown,
  ip?: string,
): Promise<{ status: number; json: unknown }>;
export function handleOverviewRequest(request: Request): Promise<Response>;
export function serveOverview(
  req: import('node:http').IncomingMessage,
  res: import('node:http').ServerResponse,
): Promise<void>;
