import type { AiOverview, Competition } from '../src/types';
type Lang = 'vi' | 'en';
export const MAX_IDS: number;
export function mockOverview(
  query: string,
  items: Competition[],
  lang: Lang,
  total?: number,
): Omit<AiOverview, 'source'>;
export function daysLeft(deadline: string | null | undefined): number | null;
export function statusAt(c: Competition, day?: string): string;
export function registrationOpen(c: Competition): boolean;
export function audienceLabel(name: string, lang: Lang): string;
export function topicLabel(name: string, lang: Lang): string;
export function teamLabel(c: Competition, lang: Lang): string;
export function looksVietnamese(text: string): boolean;
export function today(): string;
