import raw from './competitions.json';
import type { Competition } from '../types';

export const SNAPSHOT_DATE = raw.snapshotDate;
export const competitions = raw.competitions as Competition[];
export const byId = new Map(competitions.map((c) => [c.id, c]));

export const STATUSES = ['Upcoming', 'Open', 'Ongoing', 'Completed'] as const;
export const TYPES = [
  'Hackathon',
  'Case Competition',
  'Pitch / Startup',
  'Debate / MUN',
  'Research / Paper',
] as const;
export const HOST_TYPES = [
  'Student Organization',
  'Company / Corporate / NGO',
] as const;
export const OPEN_TO = [
  'High School Student',
  'University Student',
  'Professional',
  'Graduate / Postgraduate',
] as const;
