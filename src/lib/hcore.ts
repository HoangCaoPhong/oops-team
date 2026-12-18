/** Provisional HCORE tiers and scoring for this demo. */
import type { Competition } from '../types';
import { byId } from '../data';
import { today } from '../../server/mockOverview.mjs';

export type Tier = 'A' | 'B' | 'C';

export const HCORE_IS_PLACEHOLDER = true;

/** Placeholder tier rule: scope + size + prize. Replace once the criteria are agreed. */
export function TIER_RULE(
  c: Pick<Competition, 'scope' | 'applicants' | 'topPrizeVnd'>,
): Tier {
  if (c.scope === 'international') return 'A';
  if ((c.applicants ?? 0) >= 100 || (c.topPrizeVnd ?? 0) >= 10_000_000)
    return 'B';
  return 'C';
}

export const TIER_POINTS: Record<Tier, number> = { A: 100, B: 60, C: 30 };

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
  /** id of a competition on hustly, or null for one outside hustly */
  competitionId: string | null;
  title: string;
  tier: Tier;
  result: Result;
  /** Older profiles may have evidence without a declared year. */
  year?: number | null;
  /** Demo approval only. The app never uploads proof files. */
  verified: boolean;
}

export function achievementPoints(a: Achievement): number {
  if (
    !a.verified ||
    (!a.title?.trim() && !byId.has(a.competitionId?.trim() ?? '')) ||
    a.year == null ||
    !Number.isInteger(a.year) ||
    a.year > currentYear() ||
    a.year < 2015
  )
    return 0;
  return Math.round(TIER_POINTS[a.tier] * RESULT_WEIGHT[a.result]);
}

export const currentYear = () => Number(today().slice(0, 4));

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

// Only relax separators beside a quoted catalog title. Keep A-B and A - B distinct.
function catalogSeparators(title: string) {
  return title
    .replace(/([”"])\s*[\p{Pd}−]\s*/gu, '$1 - ')
    .replace(/\s*[\p{Pd}−]\s*([“"])/gu, ' - $1');
}

export function achievementKey(
  a: Pick<Achievement, 'year' | 'title' | 'competitionId'>,
  profile: readonly Achievement[] = [],
  purpose: 'credit' | 'submission' = 'credit',
) {
  if (a.year == null) return null;
  const id = a.competitionId?.trim();
  if (id) return `${a.year}/id/${id}`;
  const original = resultTitle(a.title ?? '');
  if (!original) return null;
  const name = catalogSeparators(original);
  // Only a full catalog title may repeat the declared year as a suffix.
  const matches: string[] = [];
  let catalogName = name;
  for (const c of byId.values()) {
    const title = catalogSeparators(resultTitle(c.title));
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
      const saved = catalogSeparators(resultTitle(row.title ?? ''));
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
  const best = new Map<string | Achievement, Achievement>();
  for (const a of list) {
    const points = achievementPoints(a);
    if (!points) continue;
    // Unresolved collisions stay separate, including two manual rows.
    const key = achievementKey(a, list) ?? a;
    const prev = best.get(key);
    const previousPoints = prev ? achievementPoints(prev) : 0;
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

export const TIER_COLOR: Record<Tier, string> = {
  A: '#f472b6',
  B: '#a78bfa',
  C: '#60a5fa',
};
