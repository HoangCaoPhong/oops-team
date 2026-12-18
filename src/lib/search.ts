import type { Competition } from '../types';
import { isActiveCandidate } from '../../server/deadlines.mjs';
import {
  MAX_IDS,
  registrationOpen,
  topicLabel,
} from '../../server/mockOverview.mjs';

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Collapse multi-word concepts before ranking. A short term like "AI" must not match "trái".
const concepts: [RegExp, string][] = [
  [
    /\b(?:sau dai hoc|graduate postgraduate|(?:post)?graduate(?: students?)?)\b/g,
    'graduate',
  ],
  [/\b(?:hoc sinh(?: thpt)?|high school(?: students?)?|thpt)\b/g, 'highschool'],
  [
    /\b(?:sinh vien(?: dai hoc)?|(?:university|college)(?: students?)?|dai hoc)\b/g,
    'universitystudent',
  ],
  [/\b(?:nguoi di lam|professionals?)\b/g, 'professional'],
  [
    /\b(?:khoi nghiep|start ups?|startups?|entrepreneurs?|entrepreneurship|pitching|pitch)\b/g,
    'startup',
  ],
  [/\b(?:thiet ke|designs?|graphic|do hoa)\b/g, 'design'],
  [
    /\b(?:lap trinh|coding|code|phan mem|programming|computer science|software(?: development)?)\b/g,
    'programming',
  ],
  [/\b(?:tri tue nhan tao|artificial intelligence)\b/g, 'ai'],
  [/\b(?:may hoc|hoc may|machine learning)\b/g, 'ml'],
  [/\b(?:kinh doanh|kinh te)\b/g, 'business'],
  [/\b(?:tiep thi|truyen thong)\b/g, 'marketing'],
  [/\b(?:nghien cuu|research)\b/g, 'research'],
  [/\b(?:viet luan|academic writing|writing)\b/g, 'writing'],
  [
    /\b(?:moi truong|khi hau|climate|environment(?:al)?|bao ton|sustainability)\b/g,
    'environment',
  ],
  [/\b(?:quoc te|international|toan cau)\b/g, 'international'],
  [/\b(?:ha noi|hanoi)\b/g, 'hanoi'],
  [
    /\b(?:tp ho chi minh|ho chi minh(?: city)?|tp hcm|tphcm|sai gon|hcmc)\b/g,
    'hcmc',
  ],
  [/\b(?:hackathons?)\b/g, 'hackathon'],
  [
    /\b(?:dang mo(?: don)?|con (?:mo|han)(?: dang ky)?|open(?: for registration)?)\b/g,
    'open',
  ],
  [/\b(?:ca nhan|mot minh|1 minh|solo|individually|individual)\b/g, 'solo'],
];

function tokens(text: string) {
  return concepts.reduce(
    (s, [pattern, term]) => s.replace(pattern, term),
    normalize(text),
  );
}

const fillers =
  /\b(?:cuoc thi|ky thi|san choi|tim kiem|goi y|co the|tham gia|danh cho|phu hop|toi|em|minh|can|la|muon|tim|cho|voi|ve|o|tai|nao|gi|thi|dang ky|competitions?|contests?|for|the|to|in|a|an|find|me|as|i|am|want|students?)\b/g;

/** Match all requested concepts. Known eligibility and place constraints are exact. */
export function searchCompetitions(
  list: Competition[],
  query: string,
  mode: 'exact' | 'related' = 'exact',
): Competition[] {
  if (!query.trim()) return list;
  const exact = normalize(query);
  if (!exact) return [];
  let text = tokens(query);
  const team = text.match(
    /\b(?:doi|nhom|team(?: of)?) (\d{1,2})(?: nguoi| people| members)?\b|\b(\d{1,2}) (?:nguoi|people|members)\b/,
  );
  const teamSize = team ? Number(team[1] ?? team[2]) : undefined;
  if (team) text = text.replace(team[0], '');
  const terms = [
    ...new Set(text.replace(fillers, ' ').split(/ +/).filter(Boolean)),
  ];
  if (!terms.length && !team)
    return /^(cuoc thi|competitions?|contests?)$/.test(exact) ? list : [];

  const scored = list
    .map((c) => {
      // Keep literal prefixes such as "Comp" when "Computer Science" becomes "programming".
      const literal = normalize(c.title);
      const title = [...literal.split(' '), ...tokens(c.title).split(' ')];
      const fields = tokens(
        [
          c.organizer,
          c.type,
          ...c.categories,
          ...c.categories.map((x) => topicLabel(x, 'vi')),
          c.location,
          ...c.openTo,
          c.description,
          c.scope,
        ].join(' '),
      ).split(' ');
      const audience = c.openTo.map(tokens);
      let score = literal.includes(exact) ? 10 : 0;
      if (
        teamSize !== undefined &&
        (c.teamMax == null || teamSize < c.teamMin || teamSize > c.teamMax)
      )
        return null;
      for (const t of terms) {
        if (t === 'solo') {
          if (c.teamMax == null || c.teamMin !== 1) return null;
        } else if (t === 'open') {
          if (!registrationOpen(c)) return null;
        } else if (
          [
            'highschool',
            'universitystudent',
            'graduate',
            'professional',
          ].includes(t)
        ) {
          if (!audience.includes(t)) return null;
        } else if (t === 'hanoi' || t === 'hcmc') {
          if (tokens(c.location) !== t) return null;
        } else if (t === 'international') {
          if (c.scope !== 'international') return null;
        } else if (title.includes(t)) score += 3;
        else if (fields.includes(t)) score += 1;
        else if (t.length >= 4 && title.some((word) => word.startsWith(t)))
          score += 0.5;
        else if (mode === 'exact' || concepts.some(([, key]) => key === t))
          return null;
      }
      // Activity breaks ties without outweighing even a partial title match (0.5).
      return { c, score: score + (isActiveCandidate(c) ? 0.25 : 0) };
    })
    .filter((row) => row !== null);
  return scored.sort((a, b) => b.score - a.score).map((row) => row.c);
}

export function overviewSelection(results: Competition[]) {
  const sourced = results.filter((c) => c.deadlineSource);
  // Reserve slots for the candidates the server prefers, preserving search order
  // within each group. Keep the full sourced count for request validation.
  if (sourced.length > MAX_IDS) {
    const active = new Set(sourced.filter((c) => isActiveCandidate(c)));
    sourced.sort((a, b) => Number(active.has(b)) - Number(active.has(a)));
  }
  return {
    ids: sourced.slice(0, MAX_IDS).map((c) => c.id),
    total: sourced.length,
  };
}
