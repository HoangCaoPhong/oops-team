import { statusAt, today } from '../../../server/mockOverview.mjs';
import { normalize } from '../../lib/search';
import type { Competition } from '../../types';

type City = {
  id: string;
  vi: string;
  en: string;
  center: [number, number];
  aliases: readonly string[];
};

// Approximate city centres. The catalogue does not provide venue coordinates.
const cities: City[] = [
  {
    id: 'hanoi',
    vi: 'Hà Nội',
    en: 'Hanoi',
    center: [21.0283, 105.854],
    aliases: ['ha noi', 'hanoi', 'hn'],
  },
  {
    id: 'hcmc',
    vi: 'TP. Hồ Chí Minh',
    en: 'Ho Chi Minh City',
    center: [10.7769, 106.7009],
    aliases: [
      'ho chi minh',
      'ho chi minh city',
      'tp ho chi minh',
      'tp hcm',
      'tphcm',
      'hcm',
      'hcmc',
      'sai gon',
      'saigon',
    ],
  },
  {
    id: 'danang',
    vi: 'Đà Nẵng',
    en: 'Da Nang',
    center: [16.0678, 108.2208],
    aliases: ['da nang', 'danang', 'dn'],
  },
  {
    id: 'hue',
    vi: 'Huế',
    en: 'Hue',
    center: [16.4637, 107.5909],
    aliases: ['hue', 'thua thien hue'],
  },
  {
    id: 'haiphong',
    vi: 'Hải Phòng',
    en: 'Hai Phong',
    center: [20.8449, 106.6881],
    aliases: ['hai phong', 'haiphong'],
  },
  {
    id: 'cantho',
    vi: 'Cần Thơ',
    en: 'Can Tho',
    center: [10.0452, 105.7469],
    aliases: ['can tho', 'cantho'],
  },
];

export type ContestLocation = City & { contests: Competition[] };

export function locateContests(
  contests: Competition[],
  day = today(),
): ContestLocation[] {
  return cities.map((city) => ({
    ...city,
    contests: contests.filter((contest) => {
      const status = statusAt(contest, day);
      return (
        city.aliases.includes(normalize(contest.location)) &&
        !!contest.startDate &&
        !!contest.endDate &&
        contest.startDate <= day &&
        day <= contest.endDate &&
        (status === 'Open' || status === 'Ongoing')
      );
    }),
  }));
}

export function searchLocations(locations: ContestLocation[], query: string) {
  const phrase = normalize(query);
  if (!phrase) return [];
  const cityPhrase = phrase.replace(
    /^(?:tim )?(?:cuoc thi (?:o|tai)|o|tai|near|in) +/,
    '',
  );
  const words = phrase.split(' ');
  return locations
    .map((location) => {
      const exact = location.aliases.includes(cityPhrase);
      const partial = location.aliases.some(
        (alias) => cityPhrase && alias.startsWith(cityPhrase),
      );
      const matchesContest = location.contests.some((contest) => {
        const title = normalize(contest.title);
        return words.every((word) => title.includes(word));
      });
      return {
        location,
        score: exact ? 3 : partial ? 2 : matchesContest ? 1 : 0,
      };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ location }) => location);
}
