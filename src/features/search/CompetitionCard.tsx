import { Link, useLocation } from 'react-router-dom';
import { CalendarDays, MapPin, Users } from 'lucide-react';
import type { Competition } from '../../types';
import { fmtDate, leftLabel, statusAt } from '../../lib/format';
import { TIER_RULE } from '../../lib/hcore';
import { useT } from '../../lib/i18n';
import { filterLabel } from '../../lib/filters';
import { teamLabel, topicLabel } from '../../../server/mockOverview.mjs';
import StatusBadge from '../../components/StatusBadge';
import TierBadge from '../../components/TierBadge';
import CompImage from '../../components/CompImage';

export default function CompetitionCard({ c }: { c: Competition }) {
  const { lang } = useT();
  const { search } = useLocation();
  const vi = lang === 'vi';
  const status = statusAt(c);
  const left = status === 'Open' ? leftLabel(c.deadline, lang) : null;
  return (
    <Link
      to={`/c/${c.id}`}
      state={{ search }}
      id={`comp-${c.id}`}
      className="card group grid grid-cols-[68px_minmax(0,1fr)] items-start gap-3 p-4 transition hover:border-white/25 hover:bg-panel-2 sm:grid-cols-[112px_minmax(0,1fr)] sm:gap-x-5 sm:p-5"
    >
      <CompImage
        item={c}
        className="size-[68px] rounded-xl sm:row-span-2 sm:size-28"
      />
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={status} lang={lang} />
          <TierBadge tier={TIER_RULE(c)} />
        </div>
        <h2 className="text-base leading-snug font-bold text-white group-hover:text-blue-200 sm:text-xl">
          {c.title}
        </h2>
        <p className="text-sm text-white/65">{c.organizer}</p>
      </div>
      <div className="col-span-2 min-w-0 space-y-3 sm:col-span-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/75">
          <span
            className={`flex items-center gap-1.5 ${left ? 'text-emerald-300' : ''}`}
          >
            <CalendarDays size={15} />
            {left
              ? (vi ? 'Hạn ' : 'Apply by ') + fmtDate(c.deadline) + ' · ' + left
              : fmtDate(c.startDate) + ' – ' + fmtDate(c.endDate)}
          </span>
          {c.location !== 'Others' && (
            <span className="flex items-center gap-1.5">
              <MapPin size={15} />
              {c.location}
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <Users size={15} />
            {teamLabel(c, lang)}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            filterLabel('type', c.type, lang),
            ...c.categories.slice(0, 2).map((x) => topicLabel(x, lang)),
          ].map((x) => (
            <span key={x} className="chip">
              {x}
            </span>
          ))}
          {c.categories.length > 2 && (
            <span className="chip">+{c.categories.length - 2}</span>
          )}
        </div>
        <p className="text-sm text-white/65">
          {c.openTo.map((x) => filterLabel('openTo', x, lang)).join(' · ')}
        </p>
      </div>
    </Link>
  );
}
