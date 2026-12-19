// Vercel serverless function: POST /api/contest-promotions
// Answers 503 until sessions, a durable store and a rate limit are
// provisioned. It records drafts for review and never displays, sends or
// charges anything.
import { handlePromotionRequest } from '../server/promotions.mjs';

export async function POST(request) {
  return handlePromotionRequest(request);
}
