// Vercel serverless function: POST /api/organization-verification
// Answers 503 until a session check, a durable store and a source of human
// review decisions are provisioned. It records requests and never decides.
import { handleOrgVerificationRequest } from '../server/org-verification.mjs';

export async function POST(request) {
  return handleOrgVerificationRequest(request);
}
