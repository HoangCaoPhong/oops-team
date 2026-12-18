// The O-Rank proposal uses 10 criteria, each with four evidence indicators.
export const rubric = [
  {
    id: 'OC',
    vi: 'Uy tín BTC',
    en: 'Organizer credibility',
    criteria: [10, 10],
  },
  { id: 'AQ', vi: 'Học thuật', en: 'Academic quality', criteria: [15, 10] },
  { id: 'JQ', vi: 'Hội đồng', en: 'Judging quality', criteria: [10, 10] },
  {
    id: 'SC',
    vi: 'Quy mô và chọn lọc',
    en: 'Scale and selectivity',
    criteria: [5, 10],
  },
  {
    id: 'EI',
    vi: 'Tổ chức và giá trị',
    en: 'Delivery and impact',
    criteria: [10, 10],
  },
] as const;

type Indicator = 0 | 1 | null;
type Criterion = readonly [Indicator, Indicator, Indicator, Indicator];
export type Assessment = {
  eligibility: readonly [
    Indicator,
    Indicator,
    Indicator,
    Indicator,
    Indicator,
    Indicator,
  ];
  groups: Record<
    (typeof rubric)[number]['id'],
    readonly [Criterion, Criterion]
  >;
  reviewed: boolean;
};
import type { Rank } from '../../lib/orank';
export type { Rank };
export type Rating = 1 | 2 | 3 | 4 | 5;

function validIndicators(values: unknown, length: number) {
  // Array.every alone skips holes and accepts an empty array.
  if (!Array.isArray(values) || values.length !== length) return false;
  for (let i = 0; i < length; i++) {
    const value = values[i];
    if (
      !Object.hasOwn(values, i) ||
      (value !== 0 && value !== 1 && value !== null)
    )
      return false;
  }
  return true;
}

function validAssessment({ eligibility, groups, reviewed }: Assessment) {
  return (
    typeof reviewed === 'boolean' &&
    validIndicators(eligibility, 6) &&
    groups !== null &&
    typeof groups === 'object' &&
    !Array.isArray(groups) &&
    Object.keys(groups).length === rubric.length &&
    rubric.every(({ id, criteria }) => {
      const pair = groups[id];
      return (
        Object.hasOwn(groups, id) &&
        Array.isArray(pair) &&
        pair.length === criteria.length &&
        criteria.every((_, i) => validIndicators(pair[i], 4))
      );
    })
  );
}

export function scoreSeason(assessment?: Assessment) {
  if (!assessment || !validAssessment(assessment)) return null;
  const groups = rubric.map(({ id, criteria }) => {
    const evidence = assessment.groups[id];
    const maximum = criteria[0] + criteria[1];
    const score = evidence.some((criterion) => criterion.includes(null))
      ? null
      : criteria.reduce(
          (sum, weight, index) =>
            sum +
            (weight *
              evidence[index].filter((indicator) => indicator === 1).length) /
              4,
          0,
        );
    return { id, score, maximum };
  });
  const score = groups.some((group) => group.score === null)
    ? null
    : groups.reduce((sum, group) => sum + (group.score ?? 0), 0);
  const gates = assessment.eligibility;
  const eligible = gates.every((gate) => gate === 1);
  const half = (group: (typeof groups)[number]) =>
    (group.score ?? 0) * 2 >= group.maximum;
  let rank: Rank | null = null;
  if (score !== null && eligible && half(groups[1]) && half(groups[2])) {
    const allHalf = groups.every(half);
    if (score >= 85 && allHalf) rank = 'A';
    else if (score >= 70 && allHalf) rank = 'B';
    else if (score >= 55) rank = 'C';
  }
  return {
    groups,
    score,
    stars: score === null ? null : score / 20,
    rank: assessment.reviewed ? rank : null,
    awaitingReview:
      gates.includes(null) || score === null || !assessment.reviewed,
  };
}

export type ParticipantReview = {
  participantId: string;
  stars: Rating;
  verification: 'approved' | 'pending' | 'rejected';
  evidence?: 'certificate' | 'organizer-email';
};

export function participantScore(reviews: readonly ParticipantReview[]) {
  const approved = new Map<string, Rating>();
  for (const { participantId, stars, verification, evidence } of reviews) {
    if (
      verification === 'approved' &&
      evidence &&
      participantId &&
      Number.isInteger(stars) &&
      stars >= 1 &&
      stars <= 5
    )
      approved.set(participantId, stars);
  }
  return {
    average: approved.size
      ? [...approved.values()].reduce<number>((sum, value) => sum + value, 0) /
        approved.size
      : null,
    count: approved.size,
  };
}

export const rankRules = [
  {
    rank: 'A',
    vi: 'Từ 85 điểm và mọi nhóm đạt tối thiểu một nửa số điểm',
    en: '85 or more, with every group at least half marks',
  },
  {
    rank: 'B',
    vi: 'Từ 70 điểm và mọi nhóm đạt tối thiểu một nửa số điểm',
    en: '70 or more, with every group at least half marks',
  },
  {
    rank: 'C',
    vi: 'Từ 55 điểm, nhóm Học thuật và Hội đồng đạt tối thiểu một nửa',
    en: '55 or more, with Academic and Judging at least half marks',
  },
] as const;
