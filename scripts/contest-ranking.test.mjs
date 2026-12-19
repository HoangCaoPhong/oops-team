import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
  logLevel: 'error',
});
after(() => vite.close());
const { scoreSeason, participantScore } = await vite.ssrLoadModule(
  '/src/features/contest-ranking/scoring.ts',
);
const { seasons } = await vite.ssrLoadModule(
  '/src/features/contest-ranking/seasons.ts',
);
const { default: ORankPanel } = await vite.ssrLoadModule(
  '/src/features/contest-detail/ORankPanel.tsx',
);

function panel(input, vi = true) {
  return renderToStaticMarkup(
    createElement(ORankPanel, {
      assessment: input,
      expert: scoreSeason(input),
      vi,
    }),
  );
}

const complete = [1, 1, 1, 1];
const partial = [1, 1, 1, null];
const zero = [0, 0, 0, 0];

function assessment(groups = {}) {
  return {
    eligibility: [1, 1, 1, 1, 1, 1],
    reviewed: true,
    groups: {
      OC: [complete, complete],
      AQ: [complete, complete],
      JQ: [complete, complete],
      SC: [complete, complete],
      EI: [complete, complete],
      ...groups,
    },
  };
}

test('O-Rank applies the weights, the five-star cap and the group floors', () => {
  const full = scoreSeason(assessment());
  assert.equal(full.score, 100);
  assert.equal(full.stars, 5);
  assert.equal(full.rank, 'A');
  assert.equal(scoreSeason(assessment({ SC: [zero, zero] })).score, 85);
  assert.equal(scoreSeason(assessment({ SC: [zero, zero] })).rank, 'C');
  assert.equal(scoreSeason(assessment({ AQ: [zero, complete] })).rank, null);
  assert.deepEqual(
    seasons
      .filter(({ assessment }) => assessment)
      .map(({ assessment }) => scoreSeason(assessment).rank),
    // Three fictional samples, then the demo panels for HT Test 1, HACK@HUSTLY and FactorZ.
    ['A', 'B', 'C', 'C', 'A', 'B'],
  );
});

test('incomplete, unreviewed or ineligible evidence never publishes an O-Rank', () => {
  assert.equal(scoreSeason(), null);
  const missingEvidence = scoreSeason(assessment({ OC: [partial, complete] }));
  assert.equal(missingEvidence.score, null);
  assert.equal(missingEvidence.stars, null);
  assert.equal(missingEvidence.rank, null);
  assert.equal(missingEvidence.awaitingReview, true);
  assert.equal(
    scoreSeason({ ...assessment(), eligibility: [0, 1, 1, 1, 1, 1] }).rank,
    null,
  );
  assert.equal(scoreSeason({ ...assessment(), reviewed: false }).rank, null);
});

test('only approved, evidenced, single-per-participant ratings count', () => {
  const approved = { verification: 'approved', evidence: 'certificate' };
  const result = participantScore([
    { participantId: 'a', stars: 1, ...approved },
    { participantId: 'a', stars: 5, ...approved },
    { participantId: 'b', stars: 4, ...approved },
    {
      participantId: 'c',
      stars: 5,
      verification: 'pending',
      evidence: 'certificate',
    },
    { participantId: 'd', stars: 1, verification: 'approved' },
    { participantId: 'e', stars: 6, ...approved },
  ]);
  assert.deepEqual(result, { average: 4.5, count: 2 });
  assert.deepEqual(participantScore([]), { average: null, count: 0 });
});

test('PDF p. 3: 180 teams miss the 200 target but clear the 150 benchmark', () => {
  const result = scoreSeason(assessment({ SC: [[1, 0, 1, 1], complete] }));
  assert.equal(result.groups.find((group) => group.id === 'SC').score, 13.75);
  assert.equal(result.score, 98.75);
  assert.equal(result.rank, 'A');
});

test('O-Rank distinguishes pending evidence, a failed indicator and no assessment', () => {
  const row = (html) => html.match(/<details\b.*?<\/details>/s)?.[0] ?? '';
  const waiting = panel(assessment({ OC: [partial, complete] }));
  const failed = panel(assessment({ OC: [[1, 1, 1, 0], complete] }));
  assert.match(row(waiting), /Chờ xác minh/);
  assert.doesNotMatch(row(waiting), /7,5|Không đạt|Đạt 3\/4/);
  const mixed = panel({ ...assessment(), eligibility: [null, 0, 1, 1, 1, 1] });
  assert.match(
    mixed,
    /Danh tính và trách nhiệm BTC.*?Chờ xác minh.*?Mục tiêu, phạm vi chuyên môn.*?Không đạt/s,
  );
  assert.doesNotMatch(mixed, /Hạng minh họa/);
  assert.match(row(failed), /Không đạt/);
  assert.match(row(failed), /7,5/);
  assert.doesNotMatch(row(failed), /Chờ xác minh/);
  assert.match(panel({ ...assessment(), reviewed: false }), /Chưa thẩm định/);
  assert.match(panel(), /Chưa có dữ liệu thẩm định/);
  assert.doesNotMatch(panel(), /Không đạt|Chờ xác minh/);
});

test('O-Rank renders six checks and ten sets of four indicators in both languages', () => {
  for (const vi of [true, false]) {
    const html = panel(assessment(), vi);
    const sections = html.match(/<details\b.*?<\/details>/gs);
    assert.equal(sections?.length, 10);
    for (const section of sections)
      assert.equal(section.match(/<li\b/g)?.length, 4);
    const gates = html.match(/<ol\b.*?<\/ol>/s)?.[0];
    assert.equal(gates?.match(/<li\b/g)?.length, 6);
    assert.match(html, vi ? /Dữ liệu minh họa/ : /Demo data/);
  }
  assert.match(
    panel(assessment()),
    /Có hồ sơ, dữ liệu thực tế để kiểm chứng\./,
  );
  assert.match(panel(assessment()), /Ghi nhận từ bên độc lập\./);
  assert.match(
    panel(assessment()),
    /Có minh chứng lợi ích\/ứng dụng sau thi\./,
  );
});

test('malformed assessments never score, publish a rank or break the panel', () => {
  const { groups, eligibility } = assessment();
  const sparseGates = [...eligibility];
  delete sparseGates[3];
  const sparseIndicators = [...complete];
  delete sparseIndicators[1];
  const missingGroup = { ...groups };
  delete missingGroup.EI;
  const bad = [
    null,
    false,
    'invalid',
    {},
    { ...assessment(), reviewed: undefined },
    { ...assessment(), reviewed: 'false' },
    { ...assessment(), reviewed: 1 },
    ...[
      undefined,
      null,
      {},
      [],
      eligibility.slice(1),
      [...eligibility, 1],
      sparseGates,
      [1, 1, 1, true, 1, 1],
      [1, 1, 1, 1, 1, '1'],
    ].map((gates) => ({ ...assessment(), eligibility: gates })),
    ...[
      undefined,
      null,
      [],
      missingGroup,
      { ...groups, other: groups.OC },
      { ...missingGroup, other: groups.EI },
    ].map((value) => ({ ...assessment(), groups: value })),
    ...[
      null,
      {},
      [complete],
      [complete, complete, complete],
      Array(2),
      [complete, null],
      [complete, '1111'],
    ].map((OC) => assessment({ OC })),
    ...[
      complete.slice(1),
      [...complete, 1],
      sparseIndicators,
      ...[2, -1, '1', false, undefined, NaN, {}, []].map((v) => [v, 1, 1, 1]),
    ].map((row) => assessment({ EI: [complete, row] })),
  ];
  for (const input of bad) {
    assert.equal(scoreSeason(input), null, JSON.stringify(input));
    const html = panel(input);
    assert.match(html, /Dữ liệu thẩm định không hợp lệ/);
    assert.doesNotMatch(
      html,
      /Hạng minh họa|aria-current|Không đạt|Chờ xác minh/,
    );
  }
});

test('all six gates and forty indicators accept 0 or null without coercion', () => {
  for (const value of [0, null]) {
    for (let i = 0; i < 6; i++) {
      const input = assessment();
      input.eligibility[i] = value;
      const result = scoreSeason(input);
      assert.equal(result.rank, null);
      assert.equal(result.awaitingReview, value === null);
    }
    for (const group of Object.keys(assessment().groups)) {
      for (let i = 0; i < 8; i++) {
        const input = assessment();
        const row = [...complete];
        row[i % 4] = value;
        input.groups[group][Math.floor(i / 4)] = row;
        const result = scoreSeason(input);
        assert.equal(result.awaitingReview, value === null);
        assert.equal(result.rank, value === null ? null : 'A');
        if (value === null) {
          assert.equal(result.score, null);
          assert.equal(result.stars, null);
        } else assert.ok(result.score < 100 && result.score >= 96.25);
      }
    }
  }
});
