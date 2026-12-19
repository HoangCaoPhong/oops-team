/** O-Rank: one A/B/C rank per competition, and the points it gives a result. */
import type { Competition } from '../types';
import { byId, competitions } from '../data';
import { today } from '../../server/mockOverview.mjs';
import { insights } from '../features/contest-detail/insights';
import { seasons } from '../features/contest-ranking/seasons';
import { scoreSeason } from '../features/contest-ranking/scoring';

export type Rank = 'A' | 'B' | 'C';

export const ORANK_IS_PROVISIONAL = true;

/** Stand-in for competitions the O-Rank rubric has not assessed yet. */
export function provisionalRank(
  c: Pick<Competition, 'scope' | 'applicants' | 'topPrizeVnd'>,
): Rank {
  if (c.scope === 'international') return 'A';
  if ((c.applicants ?? 0) >= 100 || (c.topPrizeVnd ?? 0) >= 10_000_000)
    return 'B';
  return 'C';
}

/** The reviewed rubric rank wins; otherwise the provisional rule applies. */
export function contestRank(
  c: Pick<Competition, 'id' | 'scope' | 'applicants' | 'topPrizeVnd'>,
): { rank: Rank; provisional: boolean } {
  const rank = scoreSeason(insights[c.id]?.assessment)?.rank;
  return rank
    ? { rank, provisional: false }
    : { rank: provisionalRank(c), provisional: true };
}

export const RANK_POINTS: Record<Rank, number> = { A: 100, B: 60, C: 30 };

export const RESULTS = [
  'Winner',
  '1st Runner-up',
  '2nd Runner-up',
  'Finalist',
  'Honorable Mention',
  'Participant',
] as const;
export type Result = (typeof RESULTS)[number];

export const RESULT_WEIGHT: Record<Result, number> = {
  Winner: 1,
  '1st Runner-up': 0.8,
  '2nd Runner-up': 0.7,
  Finalist: 0.5,
  'Honorable Mention': 0.4,
  Participant: 0.15,
};

export const RESULT_VI: Record<Result, string> = {
  Winner: 'Giải Nhất',
  '1st Runner-up': 'Giải Nhì',
  '2nd Runner-up': 'Giải Ba',
  Finalist: 'Chung kết',
  'Honorable Mention': 'Khuyến khích',
  Participant: 'Tham gia',
};

export interface Achievement {
  /** Saved evidence has a row ID even in the read-only profile preview. */
  id?: string;
  /** id of a competition on hustly, or null for one outside hustly */
  competitionId: string | null;
  title: string;
  tier: Rank;
  result: Result;
  /** Preserve legacy JSON verbatim. Only validated numeric years participate. */
  year?: unknown;
  /** Demo approval only. The app never uploads proof files. */
  verified: boolean;
}

export const currentYear = () => Number(today().slice(0, 4));

export function hasValidResultYear(
  a: Pick<Achievement, 'year'>,
): a is { year: number } {
  return (
    typeof a.year === 'number' &&
    Number.isInteger(a.year) &&
    a.year >= 2015 &&
    a.year <= currentYear()
  );
}

type DatedAchievement = Achievement & { year: number };

function canCredit(a: Achievement): a is DatedAchievement {
  return (
    a.verified &&
    (!!a.title?.trim() || byId.has(a.competitionId?.trim() ?? '')) &&
    hasValidResultYear(a)
  );
}

// Keep the original tier on the row. A year alone cannot identify a multi-year season.
export function achievementRank(a: Achievement): Rank {
  const id = a.competitionId?.trim();
  if (!id || !byId.has(id) || !hasValidResultYear(a)) return a.tier;
  // byId collapses duplicate catalog keys, even when their dates differ.
  if (competitions.filter((c) => c.id.trim() === id).length !== 1)
    return a.tier;
  const year = String(a.year);
  const matches = seasons.filter((s) => {
    if (s.competitionId?.trim() !== id) return false;
    // Unknown bounds cannot rule out a competing season.
    const span = /^(\d{4})(?:[–-](\d{4}))?$/.exec(s.year);
    if (!span) return true;
    const [, start, end = start] = span;
    return start > end || (start <= year && year <= end);
  });
  if (matches.length !== 1 || matches[0].year !== year) return a.tier;
  return scoreSeason(matches[0].assessment)?.rank ?? a.tier;
}

function awardPoints(a: Achievement) {
  return Math.round(RANK_POINTS[achievementRank(a)] * RESULT_WEIGHT[a.result]);
}

export function achievementPoints(a: Achievement): number {
  return canCredit(a) ? awardPoints(a) : 0;
}

// Saved rows have IDs. Public demo data can repeat even the exact same award.
export function achievementRowKeys(list: readonly Achievement[]) {
  const occurrences = new Map<string, number>();
  return list.map((a) => {
    if (a.id) return 'row/' + a.id;
    const key = JSON.stringify([
      a.competitionId,
      a.title,
      a.year,
      a.tier,
      a.result,
      a.verified,
    ]);
    const count = occurrences.get(key) ?? 0;
    occurrences.set(key, count + 1);
    return key + '/' + count;
  });
}

// Search folding would conflate distinct titles such as C, C++ and C#.
function resultTitle(title: string) {
  return title
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\b((?:19|20)\d{2})\s*[\p{Pd}−]\s*((?:19|20)\d{2})\b/gu, '$1-$2')
    .replace(/\s*@\s*/g, '@');
}

// Fold typography for full catalog matches only. Keep original names for other contests.
function catalogTitle(title: string) {
  return title
    .replace(/[“”]/g, '"')
    .replace(/"\s*[\p{Pd}−]\s*/gu, '" - ')
    .replace(/\s*[\p{Pd}−]\s*"/gu, ' - "');
}

export function achievementKey(
  a: Pick<Achievement, 'year' | 'title' | 'competitionId'>,
  profile: readonly Achievement[] = [],
  purpose: 'credit' | 'submission' = 'credit',
) {
  if (!hasValidResultYear(a)) return null;
  const id = a.competitionId?.trim();
  if (id) return `${a.year}/id/${id}`;
  const original = resultTitle(a.title ?? '');
  if (!original) return null;
  const name = catalogTitle(original);
  // Only a full catalog title may repeat the declared year as a suffix.
  const matches: string[] = [];
  let catalogName = name;
  for (const c of byId.values()) {
    const title = catalogTitle(resultTitle(c.title));
    const years = title.match(/\b(?:19|20)\d{2}\b/g);
    if (years && !years.includes(String(a.year))) continue;
    if (!years && name === `${title} ${a.year}`) catalogName = title;
    else if (name !== title) continue;
    matches.push(c.id);
  }
  if (!matches.length) return `${a.year}/name/${original}`;
  // A retired ID in this profile can still contradict a unique live match.
  const ambiguous =
    matches.length > 1 ||
    profile.some((row) => {
      const prior = row.competitionId?.trim();
      if (
        !row.verified ||
        !prior ||
        prior === matches[0] ||
        row.year !== a.year
      )
        return false;
      const saved = catalogTitle(resultTitle(row.title ?? ''));
      return saved === catalogName || saved === `${catalogName} ${a.year}`;
    });
  if (!ambiguous) return `${a.year}/id/${matches[0]}`;
  // Block a new manual alias without assigning any old proof to a guessed ID.
  return purpose === 'submission' ? `${a.year}/manual/${catalogName}` : null;
}

export function submissionKey(a: Achievement, profile: readonly Achievement[]) {
  return achievementKey(a, profile, 'submission');
}

// Preserve old records but credit only the best verified result for a competition in a given year.
export function creditedResults(list: Achievement[]) {
  const best = new Map<string | Achievement, DatedAchievement>();
  for (const a of list) {
    if (!canCredit(a)) continue;
    const points = awardPoints(a);
    // Unresolved collisions stay separate, including two manual rows.
    const key = achievementKey(a, list) ?? a;
    const prev = best.get(key);
    const previousPoints = prev ? awardPoints(prev) : 0;
    if (
      points > previousPoints ||
      (points === previousPoints &&
        a.competitionId?.trim() &&
        !prev?.competitionId?.trim())
    )
      best.set(key, a);
  }
  return [...best.values()];
}

export function personScore(list: Achievement[]): number {
  return creditedResults(list).reduce(
    (sum, a) => sum + achievementPoints(a),
    0,
  );
}

export interface Level {
  name: string;
  nameVi: string;
  min: number;
  color: string;
}
export const LEVELS: Level[] = [
  { name: 'Diamond', nameVi: 'Kim cương', min: 200, color: '#7dd3fc' },
  { name: 'Gold', nameVi: 'Vàng', min: 120, color: '#facc15' },
  { name: 'Silver', nameVi: 'Bạc', min: 60, color: '#cbd5e1' },
  { name: 'Bronze', nameVi: 'Đồng', min: 0, color: '#fba35a' },
];
export function levelFor(score: number): Level {
  return LEVELS.find((l) => score >= l.min) ?? LEVELS[LEVELS.length - 1];
}

export const RANK_COLOR: Record<Rank, string> = {
  A: '#f5c451',
  B: '#a9bdf5',
  C: '#d99a6c',
};
