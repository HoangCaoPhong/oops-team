import { useCallback, useState, type FormEvent } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { competitions } from '../../data';
import { useT } from '../../lib/i18n';
import {
  locateContests,
  searchLocations,
  type ContestLocation,
} from './locations';
import ContestMapViewport from './ContestMapViewport';

export default function ContestMap() {
  const { lang } = useT();
  const { search } = useLocation();
  const vi = lang === 'vi';
  const [places] = useState(() => locateContests(competitions));
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState<{ location: ContestLocation | null }>({
    location: null,
  });
  const selected = focus.location;
  const active = places.filter((place) => place.contests.length);
  const matches = searchLocations(places, query);
  const searching = !!query.trim();

  const select = useCallback((location: ContestLocation) => {
    setFocus({ location });
    setQuery('');
  }, []);
  const reset = useCallback(() => {
    setFocus({ location: null });
    setQuery('');
  }, []);

  function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (matches[0]) select(matches[0]);
  }

  return (
    <section
      id="contest-map"
      aria-labelledby="contest-map-title"
      className="card scroll-mt-24 space-y-3 p-3 sm:p-4"
    >
      <h2
        id="contest-map-title"
        className="flex items-center gap-2 text-sm font-bold"
      >
        <MapPin className="size-4 shrink-0 text-sky-300" aria-hidden="true" />
        {vi ? 'Bản đồ cuộc thi' : 'Competition map'}
      </h2>

      <form
        role="search"
        aria-label={vi ? 'Tìm trên bản đồ' : 'Search the map'}
        className="flex gap-1.5"
        onSubmit={find}
      >
        <div className="relative min-w-0 flex-1">
          <input
            className="input w-full pr-8!"
            aria-label={
              vi
                ? 'Tỉnh, thành phố hoặc tên cuộc thi'
                : 'City, province or competition'
            }
            placeholder={
              vi ? 'Hà Nội hoặc tên cuộc thi' : 'Hanoi or competition name'
            }
            type="text"
            value={query}
            maxLength={100}
            onChange={(event) => setQuery(event.target.value)}
          />
          {searching && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute inset-y-0 right-0 grid w-8 place-items-center text-white/75"
              aria-label={vi ? 'Xóa tìm kiếm bản đồ' : 'Clear map search'}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="btn-white grid min-w-10 place-items-center disabled:opacity-50"
          disabled={!matches.length}
          aria-label={vi ? 'Tìm địa điểm' : 'Find location'}
        >
          <Search size={16} aria-hidden="true" />
        </button>
      </form>
      {searching &&
        (matches.length ? (
          <ul
            aria-label={vi ? 'Địa điểm phù hợp' : 'Matching locations'}
            className="space-y-1"
          >
            {matches.map((place) => (
              <li key={place.id}>
                <button
                  type="button"
                  className="flex min-h-10 w-full items-center justify-between gap-1 rounded-lg bg-white/5 px-2 text-left text-sm hover:bg-white/10"
                  onClick={() => select(place)}
                >
                  <span>{place[lang]}</span>
                  <span className="text-xs text-white/70">
                    {place.contests.length} {vi ? 'cuộc thi' : 'contests'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status" className="text-xs text-white/70">
            {vi ? 'Không tìm thấy địa điểm phù hợp.' : 'No matching locations.'}
          </p>
        ))}

      <ContestMapViewport
        key={lang}
        places={places}
        focus={focus}
        lang={lang}
        onSelect={select}
        onReset={reset}
      />

      <p className="text-xs text-white/70">
        {vi
          ? 'Ghim hiển thị trung tâm thành phố. Danh sách lấy từ dữ liệu mẫu của Hustly.'
          : 'Pins mark city centres. The list uses Hustly sample data.'}
      </p>
      {selected ? (
        <div className="space-y-2 rounded-lg bg-white/5 p-2.5">
          <h3 className="font-semibold" aria-live="polite">
            {selected[lang]}
          </h3>
          {selected.contests.length ? (
            <ul className="space-y-2">
              {selected.contests.map((contest) => (
                <li key={contest.id}>
                  <Link
                    to={{ pathname: '/c/' + contest.id, search }}
                    state={{ search }}
                    className="text-sm text-sky-300 hover:underline"
                  >
                    {contest.title}
                  </Link>
                  {!contest.sourceUrl && (
                    <span className="ml-1.5 text-xs text-white/70">
                      {vi ? 'Minh họa' : 'Demo'}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-white/70">
              {vi
                ? 'Chưa có cuộc thi đang diễn ra trong dữ liệu mẫu tại đây.'
                : 'No active contests in the sample data here.'}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {active.map((place) => (
            <button
              type="button"
              key={place.id}
              onClick={() => select(place)}
              className="chip min-h-9 hover:bg-white/10"
            >
              {place[lang]} · {place.contests.length}
            </button>
          ))}
          {!active.length && (
            <p className="text-xs text-white/70">
              {vi
                ? 'Chưa có cuộc thi đang diễn ra với địa điểm xác định.'
                : 'No active contests with a known location.'}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
