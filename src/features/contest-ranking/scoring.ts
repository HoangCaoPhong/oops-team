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
export type Rank = 'A' | 'B' | 'C';
export type Rating = 1 | 2 | 3 | 4 | 5;

export function scoreSeason(assessment?: Assessment) {
  if (!assessment) return null;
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

// Names for the ten weighted criteria, in rubric order (two per group).
export const criterionNames: Record<
  (typeof rubric)[number]['id'],
  readonly [{ vi: string; en: string }, { vi: string; en: string }]
> = {
  OC: [
    {
      vi: 'BTC định danh rõ, có lịch sử tổ chức các mùa trước',
      en: 'Identified organizer with a track record of past seasons',
    },
    {
      vi: 'Đối tác, nhà tài trợ, đơn vị bảo trợ được công bố',
      en: 'Published partners, sponsors and endorsing bodies',
    },
  ],
  AQ: [
    {
      vi: 'Đề bài có chiều sâu chuyên môn và độ khó thực tế',
      en: 'Problem statements with real depth and difficulty',
    },
    {
      vi: 'Thể lệ và tiêu chí chấm công khai trước khi thi',
      en: 'Rules and judging criteria published in advance',
    },
  ],
  JQ: [
    {
      vi: 'Giám khảo có hồ sơ chuyên môn công khai',
      en: 'Judges with public professional profiles',
    },
    {
      vi: 'Chấm độc lập, có phản hồi cho thí sinh',
      en: 'Independent judging with feedback to entrants',
    },
  ],
  SC: [
    {
      vi: 'Phạm vi: quốc tế, quốc gia hay địa phương',
      en: 'Reach: international, national or local',
    },
    {
      vi: 'Tỷ lệ chọn lọc qua các vòng',
      en: 'Selectivity across rounds',
    },
  ],
  EI: [
    {
      vi: 'Đúng lịch, công bố kết quả và trao giải minh bạch',
      en: 'On schedule, with published results and paid prizes',
    },
    {
      vi: 'Giá trị sau cuộc thi: ươm tạo, tuyển dụng, học bổng',
      en: 'Value afterwards: incubation, hiring, scholarships',
    },
  ],
};

// The six eligibility checks a season must pass before it can be ranked.
export const gateNames = [
  {
    vi: 'BTC là tổ chức hoặc cá nhân có thể xác minh',
    en: 'Verifiable organizer',
  },
  {
    vi: 'Thể lệ công khai trước khi mở đăng ký',
    en: 'Rules public before registration',
  },
  {
    vi: 'Không thu phí bất thường từ thí sinh',
    en: 'No unusual fees for entrants',
  },
  {
    vi: 'Kết quả được công bố sau cuộc thi',
    en: 'Results published afterwards',
  },
  { vi: 'Không có tranh chấp chưa giải quyết', en: 'No unresolved disputes' },
  { vi: 'Tuân thủ bảo vệ dữ liệu thí sinh', en: 'Entrant data protected' },
] as const;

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
