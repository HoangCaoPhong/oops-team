import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import {
  generateOverview,
  handleOverviewRequest,
} from '../server/overview.mjs';
import { daysLeft, today, mockOverview } from '../server/mockOverview.mjs';

process.env.AI_PROVIDER = 'rules';
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
  logLevel: 'error',
});
after(() => vite.close());
const { competitions, byId } = await vite.ssrLoadModule('/src/data/index.ts');
const { searchCompetitions } = await vite.ssrLoadModule('/src/lib/search.ts');
const { applyFilters, readFilters, searchParams } = await vite.ssrLoadModule(
  '/src/lib/filters.ts',
);
const { personScore, achievementPoints } =
  await vite.ssrLoadModule('/src/lib/orank.ts');
const { rankRows, rankOf } = await vite.ssrLoadModule(
  '/src/features/profile/ranking.ts',
);
const { actions, getState } = await vite.ssrLoadModule('/src/lib/store.ts');
const { profileUrl, emailLink } = await vite.ssrLoadModule(
  '/src/features/profile/contact.ts',
);
const { fmtDate, statusAt } = await vite.ssrLoadModule('/src/lib/format.ts');

// Keep fixture tests reproducible after registration ends.
beforeEach((t) => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-17T09:00:00Z'));
});

const ids = (q) => searchCompetitions(competitions, q).map((c) => c.id);
const result = {
  title: 'Demo Challenge',
  competitionId: null,
  year: 2025,
  tier: 'A',
  result: 'Winner',
  verified: true,
};

test('search matches complete bilingual concepts, audience and team size together', () => {
  assert.deepEqual(ids('Hà Nội'), ['hack-at-hustly']);
  assert.deepEqual(ids('cuộc thi lập trình cho sinh viên'), ['hack-at-hustly']);
  assert.deepEqual(ids('thiet ke cho hoc sinh'), [
    'dao-canh-trai-dat-2026',
    'animayo-2027-poster',
  ]);
  assert.deepEqual(ids('design for high school'), ids('thiết kế cho học sinh'));
  assert.deepEqual(ids('startup cho sinh viên đội 3 người'), []);
  assert.deepEqual(ids('startup cho sau đại học đội 3 người'), []);
  assert.deepEqual(ids('startup cho sau đại học'), ['mit-50k-vietnam']);
  assert.deepEqual(ids('khởi nghiệp cá nhân cho sinh viên'), []);
  assert.deepEqual(ids('!!!'), []);
  assert.deepEqual(ids('American Computer'), ['acsl-2026-2027']);
  assert.deepEqual(ids('AI'), ['hack-at-hustly']);
  assert.deepEqual(ids('trí tuệ nhân tạo tại Hà Nội'), ids('AI'));
  assert.deepEqual(ids('machine learning'), ids('AI'));
  assert.deepEqual(ids('tìm cuộc thi về phần mềm đang mở đơn'), [
    'acsl-2026-2027',
  ]);
  assert.deepEqual(ids('software'), ['acsl-2026-2027', 'hack-at-hustly']);
  assert.deepEqual(ids('cuộc thi khởi nghiệp dành cho sinh viên ở Hà Nội'), []);
  assert.ok(ids('kinh doanh').includes('mit-50k-vietnam'));
});
test('cards, filters, search and summaries agree on registration after the snapshot', () => {
  const ended = {
    ...byId.get('acsl-2026-2027'),
    deadline: '2026-12-16',
    deadlineTime: '08:00+07:00',
  };
  assert.equal(statusAt(ended), 'Ongoing');
  assert.equal(statusAt({ ...ended, deadline: '2026-12-17' }), 'Ongoing');
  assert.equal(statusAt({ ...ended, deadline: '2026-12-18' }), 'Open');
  assert.equal(statusAt({ ...ended, endDate: '2026-12-16' }), 'Completed');
  assert.deepEqual(searchCompetitions([ended], 'phần mềm còn mở'), []);
  assert.deepEqual(
    applyFilters([ended], readFilters(new URLSearchParams('status=Open'))),
    [],
  );
  assert.match(
    mockOverview('phần mềm', [ended], 'vi').summary,
    /Đã đóng đăng ký/i,
  );
});
test('each real title finds its own competition first', () => {
  for (const c of competitions) assert.equal(ids(c.title)[0], c.id, c.title);
});
test('the same filter selection has one URL regardless of click order', () => {
  const filters = readFilters(
    new URLSearchParams('openTo=High+School+Student'),
  );
  const type = ['Research / Paper', 'Hackathon'];
  const link = searchParams('', { ...filters, type });
  assert.deepEqual(link.getAll('type'), ['Hackathon', 'Research / Paper']);
  assert.deepEqual(type, ['Research / Paper', 'Hackathon']);
  assert.equal(link.toString(), searchParams('', readFilters(link)).toString());
  assert.equal(link.has('q'), false);
  assert.deepEqual(link.getAll('openTo'), ['High School Student']);
});
test('filter links round trip, remove unknown and duplicate values, keep all constraints', () => {
  const f = readFilters(
    new URLSearchParams(
      'type=Hackathon&type=Hackathon&status=Open&openTo=High+School+Student&hostType=Bad',
    ),
  );
  const url = searchParams('thiết kế', f, 2);
  assert.equal(url.get('page'), '2');
  assert.deepEqual(url.getAll('type'), ['Hackathon']);
  assert.equal(url.has('hostType'), false);
  assert.deepEqual(readFilters(url), f);
  assert.deepEqual(
    applyFilters(searchCompetitions(competitions, url.get('q')), f).map(
      (c) => c.id,
    ),
    ['animayo-2027-poster'],
  );
});
test('sample listings have distinct source URLs and maintain registration dates', () => {
  const listings = competitions.filter((c) => c.id !== 'ht-test-1');
  assert.equal(new Set(listings.map((c) => c.sourceUrl)).size, listings.length);
  for (const c of listings)
    assert.equal(new URL(c.sourceUrl).protocol, 'https:');
  assert.equal(byId.get('mit-50k-vietnam').deadline, '2026-11-22');
  assert.equal(byId.get('hir-writing-2026').deadline, null);
  assert.equal(byId.get('if-design-student-award-2027').deadline, '2027-02-03');
  assert.equal(byId.get('blue-ocean-2027').deadline, null);
});
test('HACK@HUSTLY separates registration and submission deadlines', () => {
  const hack = byId.get('hack-at-hustly');
  assert.equal(hack.deadline, '2026-12-13');
  assert.equal(fmtDate(hack.deadline), '13/12/2026');
  const build = hack.rounds.find((round) => round.name === 'Build Phase');
  assert.match(build.text, /trước 21:00 ngày 19\/12\/2026 \(giờ Việt Nam\)/);
  assert.doesNotMatch(build.text, /23:59/);
});
test('Hanoi calendar dates avoid timezone and remaining-day drift', () => {
  Date.now.mock.mockImplementation(() => Date.parse('2026-12-17T18:00:00Z'));
  assert.equal(today(), '2026-12-18');
  assert.equal(daysLeft('2026-12-19'), 1);
  assert.equal(daysLeft('2026-12-17'), -1);
  assert.equal(daysLeft(null), null);
  assert.match(
    mockOverview('HUSTLY', [byId.get('hack-at-hustly')], 'vi').picks[0].reason,
    /Đã đóng đăng ký/,
  );
});
test('overview rejects malformed queries, unknown IDs, duplicates and impossible counts', async () => {
  const id = 'hack-at-hustly';
  for (const body of [
    { query: {}, ids: [] },
    { query: 'x'.repeat(201), ids: [] },
    { query: 'a', ids: ['missing'] },
    { query: 'a', ids: [id, id] },
    { query: 'a', ids: [id], total: 144 },
    { query: 'a', ids: [id], lang: 'zz' },
  ]) {
    assert.equal((await generateOverview(body)).status, 400);
  }
  const { json } = await generateOverview({
    query: 'HUSTLY',
    ids: [id],
    lang: 'vi',
  });
  assert.equal(json.source, 'mock');
  assert.equal(json.picks[0].id, id);
});
test('web endpoint enforces POST and UTF-8 byte limits', async () => {
  const url = 'http://localhost/api/ai-overview';
  assert.equal((await handleOverviewRequest(new Request(url))).status, 405);
  const response = (body) =>
    handleOverviewRequest(new Request(url, { method: 'POST', body }));
  assert.equal((await response('{')).status, 400);
  assert.equal(
    (await response(JSON.stringify({ query: 'á'.repeat(2000) }))).status,
    413,
  );
  assert.equal(
    (await response(JSON.stringify({ query: 'thiết kế', ids: [] }))).status,
    200,
  );
});
test('O-Rank pending and future results never score', () => {
  assert.equal(achievementPoints({ ...result, verified: false }), 0);
  assert.equal(
    achievementPoints({ ...result, year: Number(today().slice(0, 4)) + 1 }),
    0,
  );
  assert.equal(
    achievementPoints({ ...result, tier: 'B', result: 'Finalist' }),
    30,
  );
});
test('O-Rank counts only the highest verified award in each competition year', () => {
  const lower = { ...result, result: 'Participant' };
  assert.equal(
    personScore([lower, result, { ...result, title: 'DEMO   Challenge ' }]),
    100,
  );
  assert.equal(personScore([lower, { ...result, verified: false }]), 15);
  assert.equal(personScore([result, { ...result, year: 2024 }]), 200);
});
test('a name change cannot change the rank of tied participants', () => {
  const myRank = (name) =>
    rankOf(rankRows({ ...getState().me, name, achievements: [result] }), 'me');
  assert.equal(myRank('AAAA'), myRank('ZZZZ'));
});
test('recruiter contact is opt-in for new profiles', () => {
  assert.equal(getState().me.openToRecruiters, false);
});
test('contact links use the selected site and reject lookalikes, path redirects and mail headers', () => {
  assert.equal(profileUrl('github', 'demo-123'), 'https://github.com/demo-123');
  assert.equal(
    profileUrl('linkedin', 'www.linkedin.com/in/demo/?ref=foo'),
    'https://linkedin.com/in/demo',
  );
  for (const url of [
    'https://github.com.evil.invalid/a',
    'https://github.com@fake.invalid/a',
    '//other.invalid',
    'github.com/%2fother',
    'javascript:alert(1)',
  ]) {
    assert.equal(profileUrl('github', url), null);
  }
  assert.equal(emailLink('demo@example.org'), 'mailto:demo@example.org');
  assert.equal(emailLink('demo@example.org?cc=other@example.org'), null);
});
test('follow preserves edits from another tab and ignores malformed stored fragments', () => {
  let value = JSON.stringify({
    ...getState(),
    me: { name: 'Saved name', openToRecruiters: false },
    liked: null,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => value,
      setItem: (_key, next) => {
        value = next;
      },
    },
  });
  actions.toggleFollow('quang.dev');
  assert.equal(getState().me.name, 'Saved name');
  assert.equal(getState().me.openToRecruiters, false);
  assert.deepEqual(getState().liked, []);
  assert.equal(personScore(getState().me.achievements), 0);
});
test('deleting own post clears the associated like and preserves other people’s posts', () => {
  const other = getState().posts[0].id;
  actions.addPost('Kiểm thử', 'hack-at-hustly');
  const mine = getState().posts[0].id;
  actions.toggleLike(mine);
  actions.deletePost(mine);
  actions.deletePost(other);
  assert.ok(!getState().liked.includes(mine));
  assert.ok(getState().posts.some((p) => p.id === other));
});

test('idea search may relax words but keeps explicit eligibility, open date, location and team limits', () => {
  const q = 'Mình là học sinh muốn biến rác nhựa thành vật liệu mới';
  const candidates = (text) =>
    searchCompetitions(competitions, text, 'related');
  assert.deepEqual(ids(q), []);
  const shortlist = candidates(q);
  assert.ok(shortlist.some((c) => c.id === 'earth-prize-2027'));
  assert.ok(shortlist.every((c) => c.openTo.includes('High School Student')));
  assert.deepEqual(candidates(q + ' đội 20 người'), []);
  assert.deepEqual(candidates(q + ' ở Hà Nội đang mở'), []);
  assert.ok(candidates(q + ' thi cá nhân').every((c) => c.teamMin === 1));
  assert.ok(
    candidates('cùng làm ý tưởng sau đại học khởi nghiệp').some(
      (c) => c.id === 'mit-50k-vietnam',
    ),
  );
});

test('search and Open filters only promote supported registration and entry dates', () => {
  const open = readFilters(new URLSearchParams('status=Open'));
  const selected = () =>
    applyFilters(searchCompetitions(competitions, ''), open).map((c) => c.id);
  assert.deepEqual(selected(), [
    'acsl-2026-2027',
    'animayo-2027-poster',
    'earth-prize-2027',
    'if-design-student-award-2027',
    'blue-ocean-2027',
  ]);
  assert.deepEqual(ids('Blue Ocean đang mở'), ['blue-ocean-2027']);
  assert.deepEqual(ids('thiết kế đang mở').sort(), [
    'animayo-2027-poster',
    'if-design-student-award-2027',
  ]);
  Date.now.mock.mockImplementation(() => Date.parse('2027-02-03T22:58:59Z'));
  assert.deepEqual(selected(), [
    'if-design-student-award-2027',
    'blue-ocean-2027',
  ]);
  Date.now.mock.mockImplementation(() => Date.parse('2027-02-03T22:59Z'));
  assert.deepEqual(selected(), ['blue-ocean-2027']);
  Date.now.mock.mockImplementation(() => Date.parse('2027-02-21T17:00Z'));
  assert.deepEqual(selected(), []);
});

test('both detail action layouts, facts and sidebar render verified milestones only', async () => {
  const { render } = await vite.ssrLoadModule('/scripts/smoke-entry.tsx');
  for (const [id, expected, excluded] of [
    [
      'hack-at-hustly',
      'Hạn nộp bài · trước 21:00 UTC+07:00 · 19/12/2026',
      /23:59/,
    ],
    ['hir-writing-2026', 'Hạn nộp bài · 02/01/2027', /Hạn đăng ký/],
    [
      'diamond-challenge-2026-2027',
      'Hạn nộp bài · 14/01/2027',
      /Hạn đăng ký|13[/]01/,
    ],
    ['blue-ocean-2027', 'Đăng ký · Trước hạn nộp bài', /Hạn đăng ký|20[/]02/],
    ['acsl-2026-2027', 'Cố vấn đăng ký đội', /23:59/],
    ['mit-50k-vietnam', 'Trạng thái · Đã đóng đăng ký', /không nhận đăng ký/i],
    ['animayo-2027-poster', 'Hạn dự thi · 31/12/2026', /Hạn đăng ký/],
    [
      'factorz-tai-xinh-bo-mach',
      'Thời hạn · Chưa xác minh',
      /08[/]11|Hạn đăng ký/,
    ],
    ['ht-test-1', 'Thời hạn · Chưa xác minh', /20[/]12|Hạn đăng ký/],
  ]) {
    const html = render('/c/' + id).replaceAll('<!-- -->', '');
    const hero = html.match(/<header class="cd-hero[\s\S]*?<\/header>/)[0];
    assert.equal(hero.split(expected).length - 1, 2, id);
    assert.doesNotMatch(hero, excluded, id);
    const facts = html
      .split('aria-labelledby="facts-title"')[1]
      .split('</dl>')[0];
    assert.ok(facts.includes(expected.split(' · ')[0]), id);
    assert.doesNotMatch(html, /bLrxUf3sby/);
  }
  const sidebar = render('/').split('⏰ Sắp hết hạn')[1].split('</section>')[0];
  assert.match(sidebar, /Hạn dự thi · 31\/12\/2026/);
  assert.doesNotMatch(
    sidebar,
    /ht-test-1|diamond-challenge|dao-canh|factorz|blue-ocean/,
  );
});
