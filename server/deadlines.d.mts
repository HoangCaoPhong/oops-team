import type { Competition } from '../src/types';

export function today(now?: number): string;
export function cutoff(c: Competition): number;
export function registrationDay(c: Competition): string | null;
export function registrationState(
  c: Competition,
  day?: string,
  now?: number,
): 'open' | 'closed' | 'unknown' | 'check';
export function statusAt(c: Competition, day?: string): string;
export function registrationOpen(
  c: Competition,
  day?: string,
  now?: number,
): boolean;
export function canCountDown(c: Competition): boolean;
export function hasActiveDeadline(
  c: Competition,
  day?: string,
  now?: number,
): boolean;
export function isActiveCandidate(
  c: Competition,
  day?: string,
  now?: number,
): boolean;
export function nextCutoff(items: Competition[], now?: number): number;
export function deadlineRows(
  c: Competition,
  lang: 'vi' | 'en',
  day?: string,
  now?: number,
): [string, string][];
