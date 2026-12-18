import { after, test } from 'node:test';
import assert from 'node:assert/strict';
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
