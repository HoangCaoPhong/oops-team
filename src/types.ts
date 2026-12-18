export type Status = 'Upcoming' | 'Open' | 'Ongoing' | 'Completed';

export interface Round {
  date: string;
  name: string;
  text: string;
}

export interface Competition {
  id: string;
  title: string;
  organizer: string;
  hostType: string;
  status: Status | string;
  location: string;
  startDate: string;
  endDate: string;
  deadline: string | null;
  deadlineKind: 'registration' | 'entry' | 'submission' | 'unverified';
  deadlineTime?: string;
  deadlineSource?: string;
  submission?: string;
  submissionBefore?: boolean;
  registrationRule?: 'closed' | 'before-submission' | 'team-advisor';
  registrationSource?: string;
  type: string;
  categories: string[];
  teamMin: number;
  teamMax: number | null;
  buddy?: boolean;
  openTo: string[];
  image: string;
  views: number;
  teamMatching: number;
  applicants: number | null;
  scope: 'international' | 'national' | 'local' | string;
  sourceUrl: string;
  description: string;
  rounds: Round[];
  prizes: string[];
  topPrizeVnd: number | null;
}

export interface AiOverview {
  axis?: string;
  asOf?: string;
  serverStartedAt?: number;
  summary: string;
  picks: { id: string; reason: string }[];
  tips: string[];
  source: 'ai' | 'mock';
  provider?: 'ollama' | 'anthropic' | 'openai';
  note?: string;
}
