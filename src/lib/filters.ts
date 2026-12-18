import { HOST_TYPES, OPEN_TO, STATUSES, TYPES, competitions } from '../data';
import type { Competition } from '../types';
import type { Lang } from './store';
import {
  audienceLabel,
  statusAt,
  topicLabel,
} from '../../server/mockOverview.mjs';

export const filterOptions = {
  status: STATUSES,
  type: TYPES,
  openTo: OPEN_TO,
  hostType: HOST_TYPES,
  categories: Array.from(
    new Set(competitions.flatMap((c) => c.categories)),
  ).sort(),
};
export type Field = keyof typeof filterOptions;
export const fields = Object.keys(filterOptions) as Field[];
export type Filters = Record<Field, string[]>;
export const emptyFilters: Filters = {
  status: [],
  type: [],
  openTo: [],
  hostType: [],
  categories: [],
};

const viLabels: Record<string, string> = {
  'High School Student': 'Học sinh THPT',
  Open: 'Đang mở',
  Ongoing: 'Đang diễn ra',
  Upcoming: 'Sắp mở',
  Completed: 'Đã kết thúc',
  'Student Organization': 'Tổ chức sinh viên',
  'Company / Corporate / NGO': 'Doanh nghiệp, tổ chức',
  'Pitch / Startup': 'Khởi nghiệp',
  'Research / Paper': 'Nghiên cứu',
  'Case Competition': 'Giải quyết tình huống',
  'Debate / MUN': 'Tranh biện / MUN',
};

export function filterLabel(field: Field, value: string, lang: Lang) {
  if (lang === 'en') return value;
  if (field === 'categories') return topicLabel(value, lang);
  const label =
    viLabels[value] ??
    (field === 'openTo' ? audienceLabel(value, lang) : value);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function readFilters(params: URLSearchParams): Filters {
  const filters = { ...emptyFilters };
  for (const field of fields) {
    const values = new Set(params.getAll(field));
    filters[field] = filterOptions[field].filter((option) =>
      values.has(option),
    );
  }
  return filters;
}

export function searchParams(q: string, filters: Filters, page = 1) {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim().slice(0, 200));
  for (const field of fields)
    for (const choice of filterOptions[field])
      if (filters[field].includes(choice)) params.append(field, choice);
  if (page > 1) params.set('page', String(page));
  return params;
}

export function hasOption(c: Competition, field: Field, option: string) {
  const value = field === 'status' ? statusAt(c) : c[field];
  return Array.isArray(value) ? value.includes(option) : value === option;
}

export function applyFilters(
  list: Competition[],
  filters: Filters,
  skip?: Field,
) {
  return list.filter((c) =>
    fields.every(
      (field) =>
        field === skip ||
        !filters[field].length ||
        filters[field].some((option) => hasOption(c, field, option)),
    ),
  );
}
