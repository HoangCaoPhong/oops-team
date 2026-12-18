import type { Competition } from '../src/types';

export function today(): string;
export function cutoff(c: Competition): number;
export function registrationDay(c: Competition): string | null;
export function registrationState(
  c: Competition,
  day?: string,
): 'open' | 'closed' | 'unknown' | 'check';
export function statusAt(c: Competition, day?: string): string;
export function registrationOpen(c: Competition): boolean;
export function canCountDown(c: Competition): boolean;
export function hasActiveDeadline(c: Competition): boolean;
export function isActiveCandidate(c: Competition): boolean;
export function nextCutoff(items: Competition[]): number;
export function deadlineRows(
  c: Competition,
  lang: 'vi' | 'en',
): [string, string][];
