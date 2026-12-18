// Vercel serverless function: POST /api/ai-overview
// Rules by default. Optional external inference requires explicit server-side settings.
import { handleOverviewRequest } from '../server/overview.mjs';

export async function POST(request) {
  return handleOverviewRequest(request);
}
