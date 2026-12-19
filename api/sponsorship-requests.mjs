// Vercel serverless function: POST /api/sponsorship-requests
// Answers 503 until sessions, a trusted organization and competition directory,
// a durable store, a rate limit and the allowed initiating side are provisioned.
// It records sponsorship requests; it never sends them and never takes money.
import { handleSponsorshipRequest } from '../server/sponsorship.mjs';

export async function POST(request) {
  return handleSponsorshipRequest(request);
}
