import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { createServer } from 'vite';
import {
  generateOverview as rulesOnly,
  handleOverviewRequest,
} from '../server/overview.mjs';
import { daysLeft, today, mockOverview } from '../server/mockOverview.mjs';

import { fakeStore, instance } from './summary-fixture.mjs';
process.env.AI_PROVIDER = 'rules';
let app;
async function generateOverview(body) {
  if (!app) return rulesOnly(body);
  const r = await app.post(body);
  return { status: r.status, json: await r.json() };
}
const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: 'custom',
  logLevel: 'error',
});
after(() => vite.close());
const { competitions, byId } = await vite.ssrLoadModule('/src/data/index.ts');
const { readAnswer, watchAnswer } = await vite.ssrLoadModule(
  '/src/features/search/overviewAnswer.ts',
);
const { searchCompetitions, overviewSelection } =
  await vite.ssrLoadModule('/src/lib/search.ts');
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
  const headers = { 'content-type': 'application/json' };
  const response = (body) =>
    handleOverviewRequest(new Request(url, { method: 'POST', headers, body }));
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

function mockIdea(t, index) {
  app = instance(fakeStore());
  t.after(() => {
    app = undefined;
  });
  process.env.AI_PROVIDER = 'gemini';
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  t.after(() => (process.env.AI_PROVIDER = 'rules'));
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      candidates: [
        {
          finishReason: 'STOP',
          content: { parts: [{ text: JSON.stringify({ index }) }] },
        },
      ],
    }),
  );
}

test('a closed HACK is reference-only, never a related AI suggestion for Hanoi students', async (t) => {
  Date.now.mock.mockImplementation(() =>
    Date.parse('2026-12-18T21:38:00+07:00'),
  );
  mockIdea(t, 1);
  const query = 'Sinh viên muốn làm ứng dụng AI ở Hà Nội';
  assert.deepEqual(searchCompetitions(competitions, query), []);
  const ideas = searchCompetitions(competitions, query, 'related');
  const ids = ideas.map((c) => c.id);
  assert.deepEqual(ids, ['hack-at-hustly']);
  const input = { query, ids, total: ids.length, lang: 'vi', related: true };
  const { json } = await generateOverview(input);
  assert.equal(json.note, 'no-match');
  assert.deepEqual(readAnswer(json, input, 0).picks, []);
  const reference = await generateOverview({ ...input, related: false });
  assert.equal(reference.json.source, 'mock');
  assert.match(reference.json.summary, /không nhận đăng ký/i);
  assert.equal(fetch.mock.callCount(), 0);
});

test('P2-05: a delayed Earth Prize reply loses confirmed-open status on receipt, even with clock skew', async (t) => {
  const input = {
    query: 'Học sinh muốn làm điện mặt trời',
    ids: ['earth-prize-2027'],
    total: 1,
    related: true,
    lang: 'vi',
  };
  const setHanoi = (time) =>
    Date.now.mock.mockImplementation(() => Date.parse(time + '+07:00'));
  mockIdea(t, 1);
  setHanoi('2027-01-09T23:59:59');
  const { json } = await generateOverview(input);
  assert.equal(json.picks[0].id, input.ids[0]);
  setHanoi('2027-01-10T00:00:01');
  assert.equal((await generateOverview(input)).json.note, 'no-match');
  assert.equal(readAnswer(json, input, 50).source, 'ai'); // Fast client clock.
  for (const clock of ['2027-01-10T00:00:01', '2027-01-09T23:58:01']) {
    setHanoi(clock);
    const late = readAnswer(json, input, 2000);
    assert.deepEqual(late.picks, []);
    assert.equal(late.note, 'no-match');
  }
  assert.equal(fetch.mock.callCount(), 1);
});

test('P2-05: cache hits get fresh timing and an unselected expiry keeps Animayo', async (t) => {
  const input = {
    query: 'Tôi muốn thiết kế áp phích',
    ids: ['dao-canh-trai-dat-2026', 'animayo-2027-poster'],
    total: 2,
    related: true,
    lang: 'vi',
  };
  mockIdea(t, 2);
  const cutoff = Date.parse('2026-12-31T22:59:00+07:00');
  Date.now.mock.mockImplementation(() => cutoff - 60_000);
  await generateOverview(input);
  Date.now.mock.mockImplementation(() => cutoff - 1000);
  const { json } = await generateOverview(input);
  assert.equal(fetch.mock.callCount(), 1);
  Date.now.mock.mockImplementation(() => Date.parse('2027-01-02'));
  const view = readAnswer(json, input, 2000);
  assert.equal(view.asOf, '2026-12-31');
  assert.equal(view.serverStartedAt, cutoff - 1000);
  assert.equal(view.axis, 'topic');
  assert.equal(view.picks[0].id, input.ids[1]);
  assert.equal(view.source, 'ai');
});

const marketing = {
  query: 'Marketing',
  ids: ['diamond-challenge-2026-2027', 'blue-ocean-2027'],
  lang: 'vi',
  total: 2,
  related: false,
};

test('P2-05: on delivery only drop the expired pick in both rules and AI comparisons', async () => {
  const cutoff = Date.parse('2027-01-15T05:00:00+07:00');
  Date.now.mock.mockImplementation(() => cutoff - 1000);
  const { json } = await generateOverview(marketing);
  Date.now.mock.mockImplementation(() => cutoff + 60_000);
  const ai = { ...json, source: 'ai', provider: 'gemini', axis: 'team' };
  for (const answer of [json, ai]) {
    assert.deepEqual(readAnswer(answer, marketing, 999).picks, json.picks);
    const late = readAnswer(answer, marketing, 1000);
    assert.deepEqual(
      late.picks.map((p) => p.id),
      [marketing.ids[1]],
    );
    assert.doesNotMatch(late.summary, /Diamond/);
  }
});

test('a date-only idea leaves confirmed-open suggestions on Hanoi rollover, resume or reopen without fetching', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
  const document = new EventTarget();
  Object.assign(globalThis, { window, document });
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
  const fetch = t.mock.method(globalThis, 'fetch', () => {
    throw Error('Unexpected request');
  });
  let elapsed = 0;
  t.mock.method(performance, 'now', () => 5000 + elapsed);
  const input = {
    query: 'Tôi muốn làm điện mặt trời',
    ids: ['earth-prize-2027'],
    total: 1,
    related: true,
    lang: 'vi',
  };
  const answer = {
    source: 'ai',
    axis: 'topic',
    provider: 'gemini',
    picks: [{ id: input.ids[0] }],
    asOf: '2027-01-09',
    serverStartedAt: Date.parse('2027-01-09T23:59:59+07:00'),
  };
  const midnight = () => t.mock.timers.tick(1000);
  const visible = () => document.dispatchEvent(new Event('visibilitychange'));
  for (const wake of [
    midnight,
    visible,
    () => window.dispatchEvent(new Event('pageshow')),
    () => window.dispatchEvent(new Event('focus')),
    null,
  ]) {
    const controller = new AbortController();
    const views = [];
    elapsed = 0;
    const reopen = watchAnswer(answer, input, 5000, controller.signal, (v) =>
      views.push(v),
    );
    assert.equal(views.at(-1).source, 'ai');
    elapsed = 1000;
    (wake ?? reopen)();
    assert.equal(views.at(-1).note, 'no-match');
    assert.deepEqual(views.at(-1).picks, []);
    visible();
    reopen();
    assert.equal(views.length, 2);
    controller.abort();
    assert.equal(getEventListeners(document, 'visibilitychange').length, 0);
    assert.equal(getEventListeners(window, 'pageshow').length, 0);
    assert.equal(getEventListeners(window, 'focus').length, 0);
  }
  // A query change aborts the old effect, including any queued callback or late reply.
  const old = new AbortController();
  const next = new AbortController();
  const update = t.mock.fn();
  elapsed = 0;
  const stale = watchAnswer(answer, input, 5000, old.signal, update);
  old.abort();
  const second = {
    ...answer,
    axis: 'team',
    picks: [{ id: marketing.ids[1] }],
  };
  watchAnswer(second, marketing, 5000, next.signal, update);
  elapsed = 2000;
  stale();
  visible();
  midnight();
  watchAnswer(answer, input, 5000, old.signal, update);
  const views = update.mock.calls.map((call) => call.arguments[0]);
  assert.deepEqual(
    views.map((v) => v.picks[0].id),
    [input.ids[0], marketing.ids[1], marketing.ids[1]],
  );
  assert.equal(views.at(-1).asOf, '2027-01-10');
  next.abort();
  assert.equal(fetch.mock.callCount(), 0);
});

test('a timestamp without asOf still uses the server clock for the original selection', () => {
  Date.now.mock.mockImplementation(() => Date.parse('2027-01-15'));
  const answer = {
    source: 'ai',
    axis: 'team',
    provider: 'gemini',
    picks: marketing.ids.map((id) => ({ id })),
    serverStartedAt: Date.parse('2027-01-15T04:59:59+07:00'),
  };
  assert.equal(readAnswer(answer, marketing, 0).picks.length, 2);
  assert.deepEqual(
    readAnswer(answer, marketing, 1000).picks.map((p) => p.id),
    [marketing.ids[1]],
  );
});

test('VI/EN rules count all eight selected records even with three displayed picks', async () => {
  Date.now.mock.mockImplementation(() =>
    Date.parse('2026-12-19T08:00:00+07:00'),
  );
  for (const [lang, query, count] of [
    ['vi', 'cuộc thi', /Trong 8 kết quả có nguồn được chọn, có 5 cuộc thi/],
    ['en', 'competitions', /5 of the 8 selected matches with deadline sources/],
  ]) {
    const input = {
      query,
      lang,
      related: false,
      ...overviewSelection(searchCompetitions(competitions, query)),
    };
    const { json } = await generateOverview(input);
    assert.equal(json.note, 'rules');
    assert.equal(input.ids.length, 8);
    assert.equal(json.picks.length, 3);
    assert.match(json.summary, count);
    const view = readAnswer({ ...json, summary: 'untrusted' }, input, 0);
    assert.equal(view.summary, json.summary);
    assert.deepEqual(view.picks, json.picks);
  }
});

test('P3: an empty rules reply cannot hide sourced results or invent idea picks', () => {
  const empty = {
    source: 'mock',
    note: 'rules',
    asOf: '2027-01-16',
    picks: [],
  };
  const view = readAnswer(empty, marketing, 0);
  assert.deepEqual(
    view.picks.map((p) => p.id),
    [marketing.ids[1]],
  );
  assert.match(view.summary, /Blue Ocean/);
  assert.match(
    readAnswer(empty, { ...marketing, ids: ['ht-test-1'], total: 1 }, 0)
      .summary,
    /Chưa có nguồn/,
  );
  assert.deepEqual(
    readAnswer(empty, { ...marketing, related: true }, 0).picks,
    [],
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
