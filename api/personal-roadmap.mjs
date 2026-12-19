import { handleRoadmapRequest } from '../server/roadmap.mjs';

export async function POST(request) {
  return handleRoadmapRequest(request);
}
