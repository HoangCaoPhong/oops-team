import { daysLeft } from '../../server/mockOverview.mjs';
export { daysLeft };
export { teamLabel, topicLabel, statusAt } from '../../server/mockOverview.mjs';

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
  return lang === 'vi' ? `còn ${d} ngày` : `${d}d left`;
}

export function compactNumber(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

export function timeAgo(iso: string, lang: 'en' | 'vi'): string {
  const s = Math.max(
    1,
    Math.round((Date.now() - new Date(iso).getTime()) / 1000),
  );
  const units: [number, string, string][] = [
    [86400, 'ngày', 'd'],
    [3600, 'giờ', 'h'],
    [60, 'phút', 'm'],
  ];
  for (const [sec, vi, en] of units)
    if (s >= sec)
      return lang === 'vi'
        ? `${Math.floor(s / sec)} ${vi} trước`
        : `${Math.floor(s / sec)}${en} ago`;
  return lang === 'vi' ? 'vừa xong' : 'just now';
}

export function fold(value: string) {
  return value
    .normalize('NFD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd');
}
