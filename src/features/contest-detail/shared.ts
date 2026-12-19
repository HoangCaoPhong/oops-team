import type { Rating } from '../contest-ranking/scoring';
import type { ReviewNote } from './insights';
import type { Check, ProofKind, Verdict } from './verifyProof';

export { RANK_COLOR } from '../../lib/orank';

export function formatRankPoints(score: number, vi: boolean) {
  return score.toLocaleString(vi ? 'vi-VN' : 'en-US', {
    maximumFractionDigits: 2,
  });
}

export type MyReview = {
  stars: Rating;
  title: string;
  body: string;
  kind: ProofKind;
  file: string;
  date: string;
  verdict: Verdict;
  checks: Check[];
};

export const KEY = 'hustly-contest-review:';
export function readMine(id: string): MyReview | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY + id) ?? 'null');
    return value && Number.isInteger(value.stars) && Array.isArray(value.checks)
      ? value
      : null;
  } catch {
    return null;
  }
}

export function withMine(
  base: readonly ReviewNote[],
  mine: MyReview | null,
  name: string,
): ReviewNote[] {
  if (!mine) return [...base];
  return [
    {
      participantId: 'me',
      name,
      stars: mine.stars,
      verification: mine.verdict === 'approved' ? 'approved' : 'pending',
      evidence: mine.kind,
      date: mine.date,
      title: mine.title,
      body: mine.body,
    },
    ...base,
  ];
}
