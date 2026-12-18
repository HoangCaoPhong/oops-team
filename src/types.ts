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
  status: Status;
  location: string;
  startDate: string;
  endDate: string;
  deadline: string | null;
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
  sourceUrl: string;
  description: string;
  rounds: Round[];
  prizes: string[];
}
