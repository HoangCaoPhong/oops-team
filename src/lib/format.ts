import type { Competition } from '../types';
import type { Lang } from './i18n';
export function fold(value: string) {
  return value
    .normalize('NFD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd');
}

const hanoi = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh',
});
export const today = () => hanoi.format(Date.now());
export function daysLeft(deadline: string | null | undefined) {
  if (!deadline) return null;
  const days = (Date.parse(deadline) - Date.parse(today())) / 86_400_000;
  return Number.isFinite(days) ? days : null;
}
// Dates are ISO calendar dates in Hanoi. Never infer an opening that the source did not confirm.
export function statusAt(c: Competition, day = today()) {
  if (c.endDate && c.endDate < day) return 'Completed';
  if (c.status === 'Open' && c.deadline && c.deadline < day)
    return c.startDate > day ? 'Upcoming' : 'Ongoing';
  return c.status;
}
const topics: Record<string, string> = {
  'Neuroscience & Cognition': 'Khoa học thần kinh & Nhận thức',
  'AI & Machine Learning': 'AI và học máy',
  'Software Development': 'Phát triển phần mềm',
  Product: 'Sản phẩm',
  'Business Development': 'Phát triển kinh doanh',
  'Graphic & UI Design': 'Thiết kế đồ họa & UI',
  'ESG & Green Business': 'ESG và kinh doanh xanh',
  'Renewable Energy': 'Năng lượng tái tạo',
  'Climate Tech': 'Công nghệ khí hậu',
  'Circular Economy': 'Kinh tế tuần hoàn',
  'International Relations': 'Quan hệ quốc tế',
  'Public Policy': 'Chính sách công',
  'Sociology & Social Studies': 'Xã hội học và nghiên cứu xã hội',
  'Law & Legal': 'Luật và pháp lý',
  Consulting: 'Tư vấn',
  'Management Trainee': 'Quản trị viên tập sự',
  Marketing: 'Tiếp thị',
};
export const topicLabel = (name: string, lang: Lang) =>
  lang === 'vi' ? (topics[name] ?? name) : name;
export function teamLabel(
  { teamMin: min, teamMax: max }: Competition,
  lang: Lang,
) {
  const vi = lang === 'vi';
  if (max == null) return vi ? 'Cá nhân hoặc đội' : 'Solo or team';
  if (max === 1) return vi ? 'Cá nhân' : 'Solo';
  const n = min === max ? min : min + '–' + max;
  if (min === 1)
    return vi
      ? 'Cá nhân hoặc đội tối đa ' + max + ' người'
      : 'Solo or up to ' + max + ' people';
  return vi ? 'Đội ' + n + ' người' : 'Teams of ' + n;
}

/** 2026-12-31 -> 31/12/2026 */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function leftLabel(
  deadline: string | null | undefined,
  lang: 'en' | 'vi',
): string | null {
  const d = daysLeft(deadline);
  if (d === null || d < 0) return null;
  if (d === 0) return lang === 'vi' ? 'Hạn hôm nay' : 'Due today';
  return lang === 'vi' ? `Còn ${d} ngày` : `${d}d left`;
}

export function compactNumber(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}
