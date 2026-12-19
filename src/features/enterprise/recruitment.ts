import { people, type Person } from '../../data/people';
import { creditedResults } from '../../lib/orank';
import { fold } from '../../lib/format';

export const company = 'Orbit Labs';

// Demo role requirements. A matching skill suggests a role, never an O-Rank bonus.
export const roles = [
  {
    id: 'data',
    vi: 'Phân tích dữ liệu',
    en: 'Data analyst',
    skills: ['SQL', 'Power BI'],
  },
  {
    id: 'developer',
    vi: 'Lập trình web',
    en: 'Web developer',
    skills: ['React', 'Node.js'],
  },
  {
    id: 'backend',
    vi: 'Lập trình backend',
    en: 'Backend developer',
    skills: ['Node.js', 'Postgres'],
  },
  {
    id: 'design',
    vi: 'Thiết kế UI/UX',
    en: 'UI/UX designer',
    skills: ['Figma', 'Illustration'],
  },
  {
    id: 'research',
    vi: 'Nghiên cứu',
    en: 'Research analyst',
    skills: ['Policy analysis', 'Academic writing'],
  },
  {
    id: 'business',
    vi: 'Phát triển kinh doanh',
    en: 'Business development',
    skills: ['Sales', 'Financial model'],
  },
];

export function availableCandidates(profiles: Person[]) {
  return profiles
    .filter((p) => p.demo && p.contact.openToRecruiters)
    .map(({ handle, name, skills, location, achievements }) => ({
      handle,
      name,
      skills,
      location,
      results: creditedResults(achievements),
      roles: roles.filter((role) =>
        role.skills.some((skill) => skills.includes(skill)),
      ),
    }));
}

export const candidates = availableCandidates(people);
export type Candidate = (typeof candidates)[number];

// Normalize both profiles and queries. A single + separates terms, unlike the ++ in C++.
function words(value: string): string[] {
  const normalized = fold(value)
    .replace(/\bnodejs\b/g, 'node js')
    .replace(/\bback[\s\p{Pd}]+end\b/gu, 'backend')
    .replace(/\++/g, (run) => (run === '+' ? ' ' : run));
  return normalized.match(/[\p{L}\p{N}+#]+/gu) ?? [];
}

function matchesTerm(tokens: string[], term: string) {
  return tokens.some((word) =>
    term.length < 3 ? word === term : word.startsWith(term),
  );
}

export function findCandidates(
  pool: Candidate[],
  role: string,
  city: string,
  query: string,
) {
  const terms = words(query);
  if (query.trim() && !terms.length) return [];
  return pool.flatMap((c) => {
    if (city && c.location !== city) return [];
    const eligible = c.roles.filter((r) => !role || r.id === role);
    if (role && !eligible.length) return [];

    // Profile keywords may narrow the candidates without identifying a role.
    const profile = words(
      [c.name, c.location, ...c.skills, ...c.results.map((a) => a.title)].join(
        ' ',
      ),
    );
    const roleTerms = terms.filter((term) => !matchesTerm(profile, term));
    const byTerm = roleTerms.map((term) =>
      eligible.filter((r) => matchesTerm(words(r.vi + ' ' + r.en), term)),
    );
    if (byTerm.some((options) => options.length === 0)) return [];

    // If different keywords name different roles, keep the alternatives for the recruiter.
    const exact = eligible.filter((r) =>
      byTerm.every((options) => options.includes(r)),
    );
    const matching = exact.length
      ? exact
      : eligible.filter((r) => byTerm.some((options) => options.includes(r)));
    return [{ ...c, roles: matching }];
  });
}
