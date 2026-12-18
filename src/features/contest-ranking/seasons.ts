import { competitions } from '../../data';
import type { Assessment, ParticipantReview } from './scoring';
import { insights } from '../contest-detail/insights';

export type Season = {
  id: string;
  title: string;
  organizer: string;
  year: string;
  competitionId?: string;
  sample?: boolean;
  upcoming?: boolean;
  assessment?: Assessment;
  reviews?: readonly ParticipantReview[];
};

const pass = [1, 1, 1, 1] as const;
const three = [1, 1, 1, 0] as const;
const two = [1, 1, 0, 0] as const;
const eligibility = [1, 1, 1, 1, 1, 1] as const;

// Fictional seasons and evidence decisions for exercising the prototype.
const samples: Season[] = [
  {
    id: 'sample-circuit-build-2026',
    title: 'Circuit Build Challenge',
    organizer: 'OOPS! Demo',
    year: '2026',
    sample: true,
    assessment: {
      eligibility,
      reviewed: true,
      groups: {
        OC: [pass, three],
        AQ: [pass, pass],
        JQ: [pass, three],
        SC: [three, pass],
        EI: [three, pass],
      },
    },
    reviews: [
      {
        participantId: 'sample-01',
        stars: 5,
        verification: 'approved',
        evidence: 'certificate',
      },
      {
        participantId: 'sample-02',
        stars: 4,
        verification: 'approved',
        evidence: 'organizer-email',
      },
      {
        participantId: 'sample-03',
        stars: 5,
        verification: 'approved',
        evidence: 'certificate',
      },
      { participantId: 'sample-04', stars: 1, verification: 'pending' },
    ],
  },
  {
    id: 'sample-design-sprint-2026',
    title: 'Open Design Sprint',
    organizer: 'OOPS! Demo',
    year: '2026',
    sample: true,
    assessment: {
      eligibility,
      reviewed: true,
      groups: {
        OC: [three, three],
        AQ: [pass, three],
        JQ: [three, three],
        SC: [two, three],
        EI: [three, three],
      },
    },
    reviews: [
      {
        participantId: 'sample-05',
        stars: 5,
        verification: 'approved',
        evidence: 'certificate',
      },
      {
        participantId: 'sample-06',
        stars: 5,
        verification: 'approved',
        evidence: 'organizer-email',
      },
    ],
  },
  {
    id: 'sample-climate-lab-2026',
    title: 'Climate Lab Cup',
    organizer: 'OOPS! Demo',
    year: '2026',
    sample: true,
    assessment: {
      eligibility,
      reviewed: true,
      groups: {
        OC: [two, three],
        AQ: [three, two],
        JQ: [three, two],
        SC: [two, two],
        EI: [three, two],
      },
    },
    reviews: [
      {
        participantId: 'sample-07',
        stars: 3,
        verification: 'approved',
        evidence: 'organizer-email',
      },
    ],
  },
];

export const seasons: Season[] = [
  ...samples,
  ...competitions.map((competition) => {
    const startYear = competition.startDate.slice(0, 4);
    const endYear = competition.endDate.slice(0, 4);
    return {
      id: competition.id + '-' + startYear,
      title: competition.title,
      organizer: competition.organizer,
      year: startYear === endYear ? startYear : startYear + '–' + endYear,
      competitionId: competition.id,
      upcoming: competition.status === 'Upcoming',
      sample: competition.id === 'ht-test-1' || !!insights[competition.id],
      assessment: insights[competition.id]?.assessment,
      reviews: insights[competition.id]?.reviews,
    };
  }),
];
