import type { IncomingMessage, ServerResponse } from 'node:http';

export function serveExpertRequests(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void>;
