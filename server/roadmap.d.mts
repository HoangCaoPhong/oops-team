import type { IncomingMessage, ServerResponse } from 'node:http';

export function serveRoadmap(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void>;
