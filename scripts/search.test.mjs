import assert from 'node:assert/strict';
import { test } from 'node:test';
import data from '../src/data/competitions.json' with { type: 'json' };
import { normalize, searchCompetitions } from '../src/lib/search.ts';

const ids = (q) => searchCompetitions(data.competitions, q).map((c) => c.id);

test('literal title prefixes survive synonym folding in both languages', () => {
  for (const query of [
    'American Comp',
    'SCIEN   League',
    'American Computer Science League — ACSL 2026-2027',
    'American Comp cho học sinh đội 3 người',
    'American Comp for high school students team of 3',
  ]) {
    assert.deepEqual(ids(query), ['acsl-2026-2027'], query);
  }
  assert.deepEqual(ids('  HIR: acad  '), ['hir-writing-2026']);
  assert.deepEqual(ids('HIR Academic Writing'), ['hir-writing-2026']);
});

test('Vietnamese names keep their identity with or without accents', () => {
  for (const { id, title } of data.competitions) {
    assert.equal(ids(normalize(title).toUpperCase())[0], id, title);
  }
  for (const q of ['Đôi Cánh Của Trái Đất', 'doi canh cua trai dat']) {
    assert.deepEqual(ids(q), ['dao-canh-trai-dat-2026']);
  }
  assert.deepEqual(ids('tai xinh bo mach'), ['factorz-tai-xinh-bo-mach']);
  for (const q of [
    'năng lượng tái tạo',
    'nang luong tai tao',
    'renewable energy',
  ]) {
    assert.deepEqual(ids(q), ['earth-prize-2027'], q);
  }
});

test('title prefixes respect constraints and do not turn short words into substrings', () => {
  assert.deepEqual(ids('American Comp for university students'), []);
  assert.deepEqual(ids('American Comp ở Hà Nội'), []);
  assert.deepEqual(ids('HIR Acad đội 3 người'), []);
  assert.deepEqual(ids('AI'), ['hack-at-hustly']);
  assert.deepEqual(ids('American Com'), []);
  assert.deepEqual(ids('zz-no-match'), []);
  assert.deepEqual(
    ids('   '),
    data.competitions.map((c) => c.id),
  );
});
