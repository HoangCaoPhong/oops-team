import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck } from 'lucide-react';
import Avatar from '../../components/Avatar';
import ORankChip from '../../components/ORankChip';
import { byId } from '../../data';
import { peopleByHandle } from '../../data/people';
import {
  achievementPoints,
  achievementRank,
  achievementRowKeys,
  creditedResults,
  currentYear,
  levelFor,
  RESULT_VI,
  type Achievement,
} from '../../lib/orank';

type Profile = {
  handle: string;
  name: string;
  school: string;
  headline: string;
  skills: string[];
  achievements: Achievement[];
};

type Entry = Profile & { relation: string; hasResult: boolean };

const TOP = new Set(['Winner', '1st Runner-up', '2nd Runner-up']);

function Metrics({
  credited,
  vi,
}: {
  credited: ReturnType<typeof creditedResults>;
  vi: boolean;
}) {
  const year = currentYear();
  const since = year - 1;
  // Re-matching winners alone would lose old titles that disambiguate IDs.
  const sumPoints = (rows: typeof credited) =>
    rows.reduce((sum, a) => sum + achievementPoints(a), 0);
  const total = sumPoints(credited);
  const recent = credited.filter((a) => a.year >= since);
  const rows = [
    [vi ? 'Thành tích' : 'Results', credited.length, recent.length],
    [
      vi ? 'Giải cao' : 'Top-3 finishes',
      credited.filter((a) => TOP.has(a.result)).length,
      recent.filter((a) => TOP.has(a.result)).length,
    ],
    [vi ? 'Điểm O-Rank' : 'O-Rank score', total, sumPoints(recent)],
  ] as const;
  const years = Array.from({ length: 5 }, (_, i) => year - 4 + i);
  const perYear = years.map((y) =>
    sumPoints(credited.filter((a) => a.year === y)),
  );
  const peak = Math.max(1, ...perYear);
  const level = levelFor(total);
  return (
    <div className="min-w-0">
      <table className="w-full text-sm">
        <caption className="mb-2 text-left text-sm font-semibold">
          {vi ? 'Chỉ số thành tích' : 'Track record'}
        </caption>
        <thead className="text-xs text-white/65">
          <tr className="border-b border-white/10">
            <td />
            <th scope="col" className="py-1.5 text-right font-medium">
              {vi ? 'Tất cả' : 'All'}
            </th>
            <th scope="col" className="py-1.5 text-right font-medium">
              {vi ? `Từ ${since}` : `Since ${since}`}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, all, from]) => (
            <tr key={label} className="border-b border-white/5">
              <th
                scope="row"
                className="py-1.5 text-left font-normal text-white/75"
              >
                {label}
              </th>
              <td className="py-1.5 text-right tabular-nums">{all}</td>
              <td className="py-1.5 text-right tabular-nums">{from}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <figure className="mt-4">
        <div className="flex h-20 items-end gap-2" aria-hidden="true">
          {perYear.map((points, i) => (
            <div
              key={years[i]}
              className="flex flex-1 flex-col items-center gap-1"
            >
              <span
                className="w-full max-w-6 rounded-sm bg-white/45"
                style={{ height: Math.max(2, (points / peak) * 64) }}
              />
              <span className="text-[10px] text-white/60 tabular-nums">
                {years[i]}
              </span>
            </div>
          ))}
        </div>
        <figcaption className="sr-only">
          {vi ? 'Điểm O-Rank theo năm: ' : 'O-Rank points by year: '}
          {years.map((y, i) => `${y}: ${perYear[i]}`).join(', ')}
        </figcaption>
      </figure>
      <p className="mt-3 text-xs text-white/60">
        {vi ? 'Cấp độ' : 'Level'}{' '}
        <span
          className="font-semibold"
          style={{
            color: `color-mix(in srgb, ${level.color} var(--rank-strength, 100%), black)`,
          }}
        >
          {vi ? level.nameVi : level.name}
        </span>
        {vi
          ? '. Điểm tính theo hạng O-Rank của cuộc thi nhân với mức giải.'
          : '. Points weigh the competition O-Rank by the result.'}
      </p>
    </div>
  );
}

export default function People({
  competitionId,
  entrants,
  viewer,
  vi,
}: {
  competitionId: string;
  entrants: { handle: string; note: string }[];
  viewer: Profile;
  vi: boolean;
}) {
  const people = new Map<string, Entry>();
  for (const p of [...peopleByHandle.values(), viewer]) {
    // A higher manual award can win O-Rank without establishing or hiding a contest link.
    const here = creditedResults(
      p.achievements.filter((a) => a.competitionId === competitionId),
    ).sort((a, b) => b.year - a.year);
    if (here.length)
      people.set(p.handle, {
        ...p,
        hasResult: true,
        relation: here
          .map((a) => `${vi ? RESULT_VI[a.result] : a.result} · ${a.year}`)
          .join(' • '),
      });
  }
  for (const e of entrants) {
    const p = peopleByHandle.get(e.handle);
    if (p && !people.has(p.handle))
      people.set(p.handle, { ...p, relation: e.note, hasResult: false });
  }
  const list = [...people.values()];
  const [selected, select] = useState(list[0]?.handle);
  const person = people.get(selected ?? '') ?? list[0];
  const results = creditedResults(person?.achievements ?? []).sort(
    (a, b) => achievementPoints(b) - achievementPoints(a),
  );
  const rowKeys = achievementRowKeys(results);

  return (
    <section id="people" aria-labelledby="people-title" className="cd-section">
      <h2 id="people-title" className="cd-h2">
        {vi ? 'Người tham gia & thành tích' : 'Entrants & track records'}
      </h2>
      <p className="-mt-2 mb-4 max-w-[68ch] text-sm text-white/60">
        {vi
          ? 'Hồ sơ trình bày như trang tác giả học thuật: mọi cuộc thi người đó từng đạt giải, trên Hustly và bên ngoài, xếp theo mức uy tín.'
          : 'Profiles read like an author page: every competition the person placed in, on Hustly or elsewhere, ordered by weight.'}
      </p>
      {!person ? (
        <p className="text-sm text-white/60">
          {vi
            ? 'Chưa có người tham gia công khai thành tích ở cuộc thi này.'
            : 'No entrant has published a result here yet.'}
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
          <ul
            className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible"
            aria-label={vi ? 'Chọn người tham gia' : 'Pick an entrant'}
          >
            {list.map((p) => (
              <li key={p.handle} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={p.handle === person.handle}
                  onClick={() => select(p.handle)}
                  className={`flex min-h-12 w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left ${p.handle === person.handle ? 'bg-white/10' : 'hover:bg-white/5'}`}
                >
                  <Avatar name={p.name} size={32} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {p.name}
                    </span>
                    <span className="block text-xs text-white/65">
                      {p.relation}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <article
            aria-live="polite"
            className="scholar rounded-2xl border border-white/10 bg-[#18191d] p-4 sm:p-6"
          >
            <header className="flex items-start gap-4">
              <Avatar name={person.name} size={72} />
              <div className="min-w-0">
                <h3 className="text-xl font-semibold">
                  <Link
                    to={`/u/${person.handle}?tab=achievements`}
                    className="hover:underline"
                  >
                    {person.name}
                  </Link>
                  <span className="ml-2 align-middle text-xs font-normal text-white/60">
                    {vi ? 'Hồ sơ minh họa' : 'Demo profile'}
                  </span>
                </h3>
                <p className="mt-1 text-sm text-white/75">{person.headline}</p>
                <p className="text-sm text-white/60">{person.school}</p>
                {person.hasResult && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-emerald-300">
                    <BadgeCheck
                      size={13}
                      className="shrink-0"
                      aria-hidden="true"
                    />
                    {vi
                      ? 'Có kết quả đã duyệt ở cuộc thi này (demo)'
                      : 'Has an approved result in this contest (demo)'}
                  </p>
                )}
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-white/60">
                  {person.skills.map((s) => (
                    <span key={s}>{s}</span>
                  ))}
                </p>
              </div>
            </header>

            <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_240px]">
              <table className="w-full text-sm">
                <caption className="sr-only">
                  {vi ? 'Danh sách thành tích' : 'Results'}
                </caption>
                <thead className="text-xs text-white/65">
                  <tr className="border-b border-white/10">
                    <th scope="col" className="py-2 text-left font-medium">
                      {vi ? 'Cuộc thi' : 'Competition'}
                    </th>
                    <th
                      scope="col"
                      className="py-2 pl-3 text-right font-medium whitespace-nowrap"
                    >
                      {vi ? 'Điểm' : 'Points'}
                    </th>
                    <th
                      scope="col"
                      className="py-2 pl-3 text-right font-medium whitespace-nowrap"
                    >
                      {vi ? 'Năm' : 'Year'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((a, index) => {
                    const onHustly = a.competitionId
                      ? byId.get(a.competitionId)
                      : undefined;
                    let source = vi ? 'Nhập tay' : 'Manual entry';
                    if (onHustly) source = vi ? 'Có trên Hustly' : 'On Hustly';
                    else if (a.competitionId?.trim())
                      source = vi
                        ? 'Liên kết không khả dụng'
                        : 'Link unavailable';
                    return (
                      <tr
                        key={rowKeys[index]}
                        className={`border-b border-white/5 align-top ${a.competitionId === competitionId ? 'bg-sky-300/[.06]' : ''}`}
                      >
                        <td className="py-2.5 pr-2">
                          {onHustly ? (
                            <Link
                              to={'/c/' + onHustly.id}
                              className="text-sky-300 hover:underline"
                            >
                              {onHustly.title}
                            </Link>
                          ) : (
                            <span className="text-white/90">{a.title}</span>
                          )}
                          <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/65">
                            <ORankChip rank={achievementRank(a)} vi={vi} />
                            {vi ? RESULT_VI[a.result] : a.result}
                            <span>{source}</span>
                          </span>
                        </td>
                        <td className="py-2.5 pl-3 text-right whitespace-nowrap text-sky-300 tabular-nums">
                          {achievementPoints(a)}
                        </td>
                        <td className="py-2.5 pl-3 text-right whitespace-nowrap text-white/60 tabular-nums">
                          {a.year}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <Metrics credited={results} vi={vi} />
            </div>
          </article>
        </div>
      )}
    </section>
  );
}
