// Vercel serverless function: POST /api/recruitment-invitations
// Answers 503 until sessions, an opted-in profile source, a durable store and
// a rate limit are provisioned. It records invitations and never sends them.
import { handleRecruitmentRequest } from '../server/recruitment.mjs';

export async function POST(request) {
  return handleRecruitmentRequest(request);
}
