import { HOST_TYPES, OPEN_TO, STATUSES, TYPES, competitions } from '../data';
import type { Competition } from '../types';
import type { Lang } from './i18n';
import { statusAt, topicLabel } from './format';

export const filterOptions = {
  status: STATUSES,
  type: TYPES,
  categories: Array.from(
    new Set(competitions.flatMap((c) => c.categories)),
  ).sort(),
  hostType: HOST_TYPES,
  openTo: OPEN_TO,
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
  'University Student': 'Sinh viên đại học',
  Professional: 'Người đi làm',
  'Graduate / Postgraduate': 'Sau đại học',
  Open: 'Đang mở',
  Ongoing: 'Đang diễn ra',
  Upcoming: 'Sắp diễn ra',
  Completed: 'Đã kết thúc',
  'Student Organization': 'Tổ chức sinh viên',
  'Company / Corporate / NGO': 'Doanh nghiệp / Tổ chức / NGO',
  'Pitch / Startup': 'Pitch / Khởi nghiệp',
  'Research / Paper': 'Nghiên cứu / Bài viết',
  'Case Competition': 'Thi giải tình huống',
  'Debate / MUN': 'Tranh biện / MUN',
};

export function filterLabel(field: Field, value: string, lang: Lang) {
  if (lang === 'en') return value;
  if (field === 'categories') return topicLabel(value, lang);
  return viLabels[value] ?? value;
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
    for (const choice of filters[field]) params.append(field, choice);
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
