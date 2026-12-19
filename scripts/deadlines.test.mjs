import assert from 'node:assert/strict';
import { test } from 'node:test';
import data from '../src/data/competitions.json' with { type: 'json' };
import {
  deadlineRows,
  registrationDay,
  registrationOpen,
  registrationState,
  hasActiveDeadline,
  nextCutoff,
  statusAt,
  cutoff,
} from '../server/deadlines.mjs';
import { mockOverview } from '../server/mockOverview.mjs';
import { generateOverview } from '../server/overview.mjs';

const byId = Object.fromEntries(data.competitions.map((c) => [c.id, c]));
const clock = (t, at) => {
  let time = Date.parse(at);
  t.mock.method(Date, 'now', () => time);
  return (next) => {
    time = Date.parse(next);
  };
};
const text = (id, lang) => deadlineRows(byId[id], lang).flat().join(' ');

// Transcribed from the sources in docs/deadlines.md. No fixture derived from the live JSON.
test('12 records preserve source dates, offsets, type and missing registration dates', () => {
  const expected = {
    'ht-test-1': ['unverified', null, null, null],
    'hack-at-hustly': [
      'registration',
      '2026-12-13',
      '20:00+07:00',
      '2026-12-19T21:00+07:00',
    ],
    'dao-canh-trai-dat-2026': [
      'submission',
      null,
      null,
      '2026-12-31T23:59+08:00',
    ],
    'acsl-2026-2027': ['registration', '2026-12-31', null, null],
    'animayo-2027-poster': ['entry', '2026-12-31', '23:59+00:00', null],
    'mit-50k-vietnam': [
      'registration',
      '2026-11-22',
      '23:59+07:00',
      '2026-11-22T23:59+07:00',
    ],
    'hir-writing-2026': ['submission', null, null, '2027-01-02'],
    'earth-prize-2027': [
      'registration',
      '2027-01-10',
      null,
      '2027-01-31T12:00+01:00',
    ],
    'diamond-challenge-2026-2027': [
      'submission',
      null,
      null,
      '2027-01-14T17:00-05:00',
    ],
    'if-design-student-award-2027': [
      'registration',
      '2027-02-03',
      '23:59+01:00',
      '2027-02-03',
    ],
    'blue-ocean-2027': ['submission', null, null, '2027-02-21T23:59'],
    'factorz-tai-xinh-bo-mach': ['unverified', null, null, null],
  };
  const sources = {
    'hack-at-hustly': 'https://www.hustlyspace.com/c/6Egf9ne6yu',
    'dao-canh-trai-dat-2026':
      'https://www.centre-unesco-troyes.org/wp-content/uploads/2026/11/English-Wings-of-the-Earth-2026Competition-Rules.pdf',
    'acsl-2026-2027': 'https://www.acsl.org/Registration',
    'animayo-2027-poster':
      'https://www.animayo.com/pdf/Bases_Concurso_Carteles_2027_en.pdf?id=1574561841#page=2',
    'mit-50k-vietnam': 'https://www.mit50kvn.org.vn/rules.php?lang=vi',
    'hir-writing-2026': 'https://harvardinternationalreview.com/contest',
    'earth-prize-2027': 'https://www.theearthprize.org/rules',
    'diamond-challenge-2026-2027':
      'https://horn.udel.edu/participant-toolkit-2627',
    'if-design-student-award-2027':
      'https://ifdesign.com/en/if-design-student-award-faqs',
    'blue-ocean-2027': 'https://blueoceancompetition.org/submit/',
  };
  assert.equal(data.competitions.length, Object.keys(expected).length);
  for (const [id, row] of Object.entries(expected)) {
    const c = byId[id];
    assert.deepEqual(
      [
        c.deadlineKind,
        c.deadline,
        c.deadlineTime ?? null,
        c.submission ?? null,
      ],
      row,
      id,
    );
    assert.equal(c.deadlineSource, sources[id], id);
    assert.equal(
      c.registrationSource,
      id === 'blue-ocean-2027'
        ? 'https://blueoceancompetition.org/compete/'
        : undefined,
      id,
    );
  }
});

test('VI and EN preserve HACK, HIR, local time, entry and unresolved records', (t) => {
  clock(t, '2026-12-18T12:00Z');
  assert.match(
    text('hack-at-hustly', 'vi'),
    /Đã đóng đăng ký.*Hạn đăng ký 13\/12\/2026.*20:00.*Hạn nộp bài trước 21:00 UTC\+07:00.*19\/12\/2026/,
  );
  assert.match(
    text('hack-at-hustly', 'en'),
    /Registration closed.*Registration deadline 13\/12\/2026.*Submission deadline before 21:00/,
  );
  assert.match(
    text('hir-writing-2026', 'en'),
    /Registration closed Submission deadline 02\/01\/2027$/,
  );
  assert.doesNotMatch(
    text('hir-writing-2026', 'vi'),
    /Hạn đăng ký|00:00|23:59/,
  );
  assert.match(
    text('blue-ocean-2027', 'vi'),
    /Trước hạn nộp bài.*23:59 giờ địa phương của thí sinh/,
  );
  assert.match(text('blue-ocean-2027', 'en'), /23:59 participant’s local time/);
  assert.match(
    text('animayo-2027-poster', 'vi'),
    /^Hạn dự thi 31\/12\/2026 · 23:59 UTC\+00:00/,
  );
  for (const c of data.competitions.filter((c) => c.deadline === null)) {
    const blue = c.id === 'blue-ocean-2027';
    assert.equal(registrationOpen(c), blue, c.id);
    assert.equal(statusAt(c) === 'Open', blue, c.id);
    assert.equal(registrationDay(c), null);
    assert.doesNotMatch(text(c.id, 'vi'), /Hạn đăng ký/);
    assert.doesNotMatch(text(c.id, 'en'), /Registration deadline/);
  }
});

test('date-only registration stops promoting on the published day without inventing a cutoff', (t) => {
  const set = clock(t, '2026-12-30T16:59:59Z');
  for (const [id, before, day, after] of [
    [
      'acsl-2026-2027',
      '2026-12-30T16:59:59Z',
      '2026-12-30T17:00Z',
      '2026-12-31T17:00Z',
    ],
    [
      'earth-prize-2027',
      '2027-01-09T16:59:59Z',
      '2027-01-09T17:00Z',
      '2027-01-10T17:00Z',
    ],
  ]) {
    const c = byId[id];
    set(before);
    assert.equal(registrationOpen(c), true);
    assert.equal(nextCutoff([c]), Date.parse(day));
    set(day);
    assert.equal(registrationState(c), 'check');
    assert.equal(registrationOpen(c), false);
    assert.match(text(id, 'en'), /Check closing time/);
    assert.doesNotMatch(text(id, 'vi'), /Đã đóng|23:59/);
    set(after);
    assert.equal(registrationState(c), 'check');
    assert.doesNotMatch(text(id, 'en'), /Registration closed/);
  }
});

test('instants on the next Hanoi day override date-only endDate until the verified cutoff', (t) => {
  const set = clock(t, '2026-12-31T23:58Z');
  for (const [id, day, at] of [
    ['animayo-2027-poster', '2027-01-01', '2026-12-31T23:59Z'],
    ['if-design-student-award-2027', '2027-02-04', '2027-02-03T22:59Z'],
  ]) {
    const c = byId[id];
    set(new Date(Date.parse(at) - 1000).toISOString());
    assert.equal(registrationDay(c), day);
    assert.equal(cutoff(c), Date.parse(at));
    assert.equal(nextCutoff([c]), Date.parse(at));
    assert.equal(statusAt(c), 'Open');
    set(at);
    assert.equal(registrationOpen(c), false);
    assert.notEqual(statusAt(c), 'Open');
    assert.ok(nextCutoff([c]) > Date.now());
    set(new Date(Date.parse(at) + 1000).toISOString());
    assert.equal(registrationState(c), 'closed');
  }
  assert.equal(cutoff(byId['hack-at-hustly']), Date.parse('2026-12-13T13:00Z'));
  assert.equal(
    cutoff(byId['mit-50k-vietnam']),
    Date.parse('2026-11-22T16:59Z'),
  );
});

test('submission-only and unverified dates cannot become registration recommendations', async (t) => {
  const set = clock(t, '2026-12-18T12:00Z');
  const unknown = ['ht-test-1', 'factorz-tai-xinh-bo-mach'];
  for (const id of unknown) {
    assert.match(text(id, 'vi'), /Chưa xác minh/);
    assert.match(text(id, 'en'), /Unverified/);
    const stale = { ...byId[id], deadline: '2026-12-21', status: 'Open' };
    assert.equal(registrationOpen(stale), false);
    assert.equal(hasActiveDeadline(stale), false);
    assert.deepEqual(mockOverview('test', [stale], 'vi').picks, []);
  }
  assert.deepEqual(
    (await generateOverview({ query: 'test', ids: unknown })).json.picks,
    [],
  );
  for (const id of [
    'dao-canh-trai-dat-2026',
    'diamond-challenge-2026-2027',
    'blue-ocean-2027',
  ]) {
    const json = mockOverview('pitch', [byId[id]], 'en');
    assert.match(json.picks[0].reason, /Submission deadline/);
    assert.doesNotMatch(
      JSON.stringify(json),
      /Registration deadline|Registration closed|Apply by/,
    );
  }
  assert.equal(hasActiveDeadline(byId['blue-ocean-2027']), false);
  const diamond = byId['diamond-challenge-2026-2027'];
  set('2027-01-14T21:59:59Z');
  assert.equal(hasActiveDeadline(diamond), true);
  set('2027-01-14T22:00Z');
  assert.equal(hasActiveDeadline(diamond), false);
});

test('Blue Ocean accepts registrations before submission without any dated registration deadline', (t) => {
  const set = clock(t, '2026-12-19T02:00Z');
  const c = byId['blue-ocean-2027'];
  assert.equal(c.registrationRule, 'before-submission');
  assert.equal(registrationState(c), 'open');
  assert.equal(statusAt(c), 'Open');
  assert.equal(registrationDay(c), null);
  assert.ok(Number.isNaN(cutoff(c)));
  assert.equal(hasActiveDeadline(c), false);
  const mixed = mockOverview('ocean', [byId['acsl-2026-2027'], c], 'en');
  assert.match(mixed.summary, /2 of the 2 matches/);
  assert.match(mixed.summary, /31\/12\/2026/);
  assert.doesNotMatch(mixed.summary, /21\/02|20\/02|Blue Ocean/);
  for (const override of [
    { registrationSource: undefined },
    { deadlineSource: undefined },
    { registrationRule: undefined },
    { submission: undefined },
    { submission: '2027-02-21' },
    { submission: 'invalid' },
    { status: 'Completed' },
  ]) {
    assert.equal(registrationOpen({ ...c, ...override }), false);
  }
  // Local deadline of 23:59 on Feb 21 spans UTC+14 through UTC-12.
  set('2027-02-21T09:58:59Z');
  assert.equal(registrationState(c), 'open');
  assert.equal(nextCutoff([c]), Date.parse('2027-02-21T09:59Z'));
  set('2027-02-21T09:59Z');
  assert.equal(registrationState(c), 'check');
  assert.notEqual(statusAt(c), 'Open');
  assert.match(text(c.id, 'en'), /local time/);
  set('2027-02-22T11:58:59Z');
  assert.equal(registrationState(c), 'check');
  assert.equal(nextCutoff([c]), Date.parse('2027-02-22T11:59Z'));
  set('2027-02-22T11:59Z');
  assert.equal(registrationState(c), 'closed');
  assert.match(text(c.id, 'vi'), /Đã đóng đăng ký/);
  assert.doesNotMatch(text(c.id, 'en'), /UTC|Registration deadline/);
});

test('ACSL registration is for team advisors and MIT is closed in the filtered overview', (t) => {
  clock(t, '2026-12-19T02:00Z');
  const id = 'acsl-2026-2027';
  assert.equal(byId[id].registrationRule, 'team-advisor');
  assert.match(text(id, 'vi'), /Cố vấn đăng ký đội/);
  assert.match(text(id, 'en'), /Team advisors register teams/);
  assert.doesNotMatch(text(id, 'en'), /23:59|UTC/);
  const mit = mockOverview('khởi nghiệp', [byId['mit-50k-vietnam']], 'vi');
  assert.match(mit.summary, /MIT \$50K Vietnam.*Đã đóng đăng ký.*22\/11\/2026/);
});

test('Blue Ocean registration stays closed when the competition finishes in May', (t) => {
  const c = byId['blue-ocean-2027'];
  const set = clock(t, '2027-05-13T16:59:59Z');
  for (const [now, status] of [
    ['2027-05-13T16:59:59Z', 'Ongoing'],
    ['2027-05-13T17:00:00Z', 'Completed'],
    ['2027-05-15T12:00:00Z', 'Completed'],
  ]) {
    set(now);
    assert.equal(statusAt(c), status);
    assert.equal(registrationState(c), 'closed');
    assert.equal(registrationOpen(c), false);
    assert.equal(registrationDay(c), null);
    assert.equal(hasActiveDeadline(c), false);
    assert.match(text(c.id, 'vi'), /Đã đóng đăng ký.*Hạn nộp bài/);
    assert.match(text(c.id, 'en'), /Registration closed.*Submission deadline/);
  }
  assert.equal(registrationState(c, '2027-05-14'), 'closed');
  assert.equal(
    registrationState({ ...c, registrationSource: undefined }),
    'unknown',
  );
});
