// Vercel serverless function: POST /api/talent-search
// Closed until the server installs a verified session check and a trusted candidate source.
import { handleTalentSearchRequest } from '../server/talent.mjs';

export async function POST(request) {
  return handleTalentSearchRequest(request);
}
