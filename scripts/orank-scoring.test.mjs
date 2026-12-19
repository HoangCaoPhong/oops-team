import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scoreSeason } from '../src/features/contest-ranking/scoring.ts';

// OOPS!_Tiêu chí xét O-Rank.pdf. Each pair counts passed indicators in
// criteria 1 and 2. Keep the expected points independent of the app rubric.
function pair(first, second) {
  return [first, second].map((hits) =>
    [0, 1, 2, 3].map((i) => (i < hits ? 1 : 0)),
  );
}

function assessment(groups) {
  return {
    eligibility: [1, 1, 1, 1, 1, 1],
    reviewed: true,
    groups: {
      OC: pair(4, 4),
      AQ: pair(4, 4),
      JQ: pair(4, 4),
      SC: pair(4, 4),
      EI: pair(4, 4),
      ...groups,
    },
  };
}

test('PDF pp. 2–3: each of the 40 indicators has its stated point value', () => {
  // Group maximum, points per indicator in criterion 1 and criterion 2.
  for (const [id, maximum, points] of [
    ['OC', 20, [2.5, 2.5]],
    ['AQ', 25, [3.75, 2.5]],
    ['JQ', 20, [2.5, 2.5]],
    ['SC', 15, [1.25, 2.5]],
    ['EI', 20, [2.5, 2.5]],
  ]) {
    for (const [criterion, value] of points.entries()) {
      for (let i = 0; i < 4; i++) {
        const input = assessment();
        input.groups[id][criterion][i] = 0;
        const label = `${id}${criterion + 1}.${i + 1}`;
        const result = scoreSeason(input);
        const group = result.groups.find((g) => g.id === id);
        assert.equal(group.maximum, maximum, label);
        assert.equal(group.score, maximum - value, label);
        assert.equal(result.score, 100 - value, label);
      }
    }
  }
});

test('PDF p. 3: the contest misses the team target but earns 98.75 and rank A', () => {
  const input = assessment();
  input.groups.SC[0] = [1, 0, 1, 1];
  const result = scoreSeason(input);
  assert.equal(result.groups.find((g) => g.id === 'SC').score, 13.75);
  assert.equal(result.score, 98.75);
  assert.equal(result.rank, 'A');
});

test('PDF p. 1: A, B and C include the exact cutoff and exclude one SC1 step below', () => {
  // The four groups outside SC total 75, 60 and 45 points in these cases.
  // SC adds 10 or 8.75. All five groups meet their floors in every case.
  for (const [groups, cutoff, at, below] of [
    [{ OC: pair(2, 2) }, 85, 'A', 'B'],
    [{ OC: pair(2, 2), AQ: pair(2, 2), EI: pair(3, 4) }, 70, 'B', 'C'],
    [
      { OC: pair(2, 2), AQ: pair(2, 2), JQ: pair(2, 2), EI: pair(2, 3) },
      55,
      'C',
      null,
    ],
  ]) {
    const input = assessment({ ...groups, SC: pair(2, 3) });
    const exact = scoreSeason(input);
    assert.equal(exact.score, cutoff);
    assert.equal(exact.rank, at, `at ${cutoff}`);
    // pp. 1–3: publication requires evidence and expert review.
    assert.equal(scoreSeason({ ...input, reviewed: false }).rank, null);
    input.groups.SC[0][1] = null;
    const pending = scoreSeason(input);
    assert.equal(pending.awaitingReview, true);
    assert.equal(pending.rank, null);
    input.groups.SC[0][1] = 0;
    const lower = scoreSeason(input);
    assert.equal(lower.score, cutoff - 1.25);
    assert.equal(lower.rank, below, `below ${cutoff}`);
  }
});

test('PDF p. 1: all groups need half for A/B, only AQ and JQ for C', () => {
  // Keep the total above 85 to isolate each group floor.
  for (const [id, underHalf, score, rank] of [
    ['OC', pair(1, 2), 87.5, 'C'],
    ['AQ', pair(3, 0), 86.25, null],
    ['JQ', pair(1, 2), 87.5, null],
    ['SC', pair(1, 2), 91.25, 'C'],
    ['EI', pair(1, 2), 87.5, 'C'],
  ]) {
    const half = scoreSeason(assessment({ [id]: pair(2, 2) }));
    assert.equal(half.rank, 'A', id);
    const lower = scoreSeason(assessment({ [id]: underHalf }));
    assert.equal(lower.score, score, id);
    assert.equal(lower.rank, rank, id);
  }
});
