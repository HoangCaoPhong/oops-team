import { Link, useLocation } from 'react-router-dom';
import { Calendar, Globe, Info, Users } from 'lucide-react';
import type { Competition } from '../../types';
import {
  daysLeft,
  fmtDate,
  statusAt,
  teamLabel,
  topicLabel,
} from '../../lib/format';
import {
  deadlineRows,
  canCountDown,
  registrationDay,
} from '../../../server/deadlines.mjs';
import { useT } from '../../lib/i18n';
import { filterLabel } from '../../lib/filters';
import StatusBadge from '../../components/StatusBadge';
import ORankChip from '../../components/ORankChip';
import { contestRank } from '../../lib/orank';
import CompImage from '../../components/CompImage';

export function ApplyDeadline({ c }: { c: Competition }) {
  const { lang } = useT();
  if (!canCountDown(c)) return null;
  const days = daysLeft(registrationDay(c));
  if (days === null || days < 0) return null;
  const [kind, date] = deadlineRows(c, lang)[0];
  const label =
    (c.registrationRule === 'team-advisor'
      ? lang === 'vi'
        ? 'Cố vấn đăng ký đội'
        : 'Team advisors register teams'
      : kind) +
    ' · ' +
    (days === 0
      ? date
      : lang === 'vi'
        ? `còn ${days} ngày`
        : `${days} day${days === 1 ? '' : 's'} left`);
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#203932] px-2 py-0.5 font-semibold text-[#35ef82]">
      <span className="size-1.5 shrink-0 rounded-full bg-emerald-500/70" />
      {label}
    </span>
  );
}

export function CompetitionTags({
  c,
  compact = false,
}: {
  c: Competition;
  compact?: boolean;
}) {
  const { lang } = useT();
  const topics = c.categories.map((x) => topicLabel(x, lang));
  const tags = [
    filterLabel('type', c.type, lang),
    ...topics,
    c.teamMax == null
      ? teamLabel(c, lang)
      : lang === 'vi'
        ? `Đội ${c.teamMin}–${c.teamMax} người`
        : `Team of ${c.teamMin}–${c.teamMax}`,
    ...c.openTo.map((x) => filterLabel('openTo', x, lang)),
  ];
  const visible = c.buddy ? 2 : 5;
  const hidden = tags.length - (c.buddy ? 0 : 1);
  const countStyle =
    'shrink-0 rounded-full border border-[#45474c] px-2.5 py-1 text-[11px] text-white/70';
  return (
    <div
      className={`flex items-center gap-2 ${compact ? 'whitespace-nowrap' : 'flex-wrap'}`}
    >
      {c.buddy && (
        <span className="min-w-0 rounded-full bg-linear-to-r from-orange-400 to-violet-500 p-px">
          <span className="flex items-center gap-1.5 rounded-full bg-[#303136] px-3 py-[5px] text-xs leading-[18px] font-semibold">
            <span className="size-1.5 shrink-0 rounded-full bg-purple-400" />
            <span className="truncate">hustly buddy</span>
            <Info size={14} className="shrink-0 text-white/50" />
          </span>
        </span>
      )}
      {tags.slice(0, compact ? visible : tags.length).map((tag, i) => (
        <span
          key={tag}
          title={tag}
          className={`${
            compact && i > topics.length
              ? 'rounded-full border border-[#51525b] bg-[#303136] px-2.5 py-1 text-[11px] text-white/65'
              : 'chip'
          } ${compact ? 'min-w-0 truncate' : ''} ${compact && (c.buddy || i > 0) ? 'hidden @min-[520px]:block' : ''}`}
        >
          {tag}
        </span>
      ))}
      {compact && hidden > 0 && (
        <span className={`${countStyle} @min-[520px]:hidden`}>+{hidden}</span>
      )}
      {compact && tags.length > visible && (
        <span className={`${countStyle} hidden @min-[520px]:block`}>
          +{tags.length - visible}
        </span>
      )}
    </div>
  );
}

export default function CompetitionCard({ c }: { c: Competition }) {
  const { lang } = useT();
  const { search } = useLocation();
  return (
    <Link
      to={{ pathname: `/c/${c.id}`, search }}
      state={{ search }}
      id={`comp-${c.id}`}
      className="card grid grid-cols-[94px_minmax(0,1fr)] items-start gap-[11px] px-[21px] py-[19px] transition hover:brightness-110 max-[365px]:grid-cols-[72px_minmax(0,1fr)] max-[365px]:px-3 sm:grid-cols-[132px_minmax(0,1fr)] sm:gap-[15px]"
    >
      <CompImage item={c} className="aspect-square w-full rounded-xl" />
      <div className="@container flex min-w-0 flex-col gap-3 self-center">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2
              title={c.title}
              className="truncate text-base leading-6 font-bold text-white sm:text-xl"
            >
              {c.title}
            </h2>
            <p className="mt-0.5 truncate text-xs leading-[18px] text-white/60 sm:mt-1 sm:text-sm">
              {c.organizer}
            </p>
          </div>
          <span className="mt-1 flex shrink-0">
            <StatusBadge status={statusAt(c)} lang={lang} />
          </span>
        </div>
        <div className="flex flex-col items-start gap-x-3 gap-y-1 text-xs text-white/60 sm:text-sm @min-[520px]:flex-row @min-[520px]:flex-wrap @min-[520px]:items-center">
          <ApplyDeadline c={c} />
          <ORankChip {...contestRank(c)} vi={lang === 'vi'} />
          <span className="flex max-w-full items-center gap-1 leading-[18px]">
            <Globe size={14} className="shrink-0" />
            {c.location}
          </span>
          <span className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-1 leading-[18px]">
            <span className="flex items-center gap-1">
              <Calendar size={14} className="shrink-0" />
              {fmtDate(c.startDate)} – {fmtDate(c.endDate)}
            </span>
            {c.teamMatching > 0 && (
              <span className="flex items-center gap-1 text-white">
                <Users size={14} className="text-white/60" />
                {c.teamMatching}
                <span className="sr-only">
                  {lang === 'vi' ? ' đang ghép đội' : ' in team matching'}
                </span>
              </span>
            )}
          </span>
        </div>
        <CompetitionTags c={c} compact />
      </div>
    </Link>
  );
}
