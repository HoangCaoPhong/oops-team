import { people, type Person } from '../../data/people';
import { creditedResults, personScore } from '../../lib/orank';
import type { MyProfile } from '../../lib/store';

export interface RankRow {
  handle: string; // 'me' for the signed-in demo account
  name: string;
  school: string;
  location: string;
  score: number;
  verifiedCount: number;
  pendingCount: number;
  isMe: boolean;
}

export function rankRows(me: MyProfile): RankRow[] {
  const rows: RankRow[] = people.map((p: Person) => ({
    handle: p.handle,
    name: p.name,
    school: p.school,
    location: p.location,
    score: personScore(p.achievements),
    verifiedCount: creditedResults(p.achievements).length,
    pendingCount: p.achievements.filter((a) => !a.verified).length,
    isMe: false,
  }));
  rows.push({
    handle: 'me',
    name: me.name,
    school: me.school,
    location: me.location,
    score: personScore(me.achievements),
    verifiedCount: creditedResults(me.achievements).length,
    pendingCount: me.achievements.filter((a) => !a.verified).length,
    isMe: true,
  });
  return rows.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export function rankOf(rows: RankRow[], handle: string): number {
  const row = rows.find((r) => r.handle === handle);
  return row ? rows.filter((r) => r.score > row.score).length + 1 : 0;
}
