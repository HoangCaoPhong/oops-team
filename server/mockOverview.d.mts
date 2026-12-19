import type { AiOverview, Competition } from '../src/types';
type Lang = 'vi' | 'en';
export const MAX_IDS: number;
export const axes: string[];
export function sourceHost(c: Competition): string;
export function ideaMiss(total: number, lang: Lang): string;
export function canSuggest(
  c: Competition,
  query: string,
  related: boolean,
  day?: string,
  now?: number,
): boolean;
export function describePlan(
  selected: Competition[],
  axis: string,
  lang: Lang,
  query: string,
  asOf?: string,
  now?: number,
): Omit<AiOverview, 'source'> & { asOf: string };
export function mockOverview(
  query: string,
  items: Competition[],
  lang: Lang,
  asOf?: string,
  now?: number,
  total?: number,
  picks?: Competition[],
): Omit<AiOverview, 'source'> & { asOf: string };
export function daysLeft(deadline: string | null | undefined): number | null;
export function statusAt(c: Competition, day?: string): string;
export function registrationOpen(
  c: Competition,
  day?: string,
  now?: number,
): boolean;
export function audienceLabel(name: string, lang: Lang): string;
export function topicLabel(name: string, lang: Lang): string;
export function teamLabel(c: Competition, lang: Lang): string;
export function looksVietnamese(text: string): boolean;
export function today(timestamp?: number): string;
