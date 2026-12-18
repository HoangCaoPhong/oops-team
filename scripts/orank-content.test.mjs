import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  criteria,
  gateNames,
} from '../src/features/contest-ranking/orankContent.ts';
import { rubric } from '../src/features/contest-ranking/scoring.ts';

// Recheck against the PDF identified in orankContent.ts with pdftotext -raw.
// Read p. 2's repeated layer once. Normalize NFC and PDF line wraps, then
// hash each page's "ID text" rows in print order, LF-separated, no final LF.
const pageDigests = [
  '5fc96b51d34d308cf9eebb1c31bca7c58054848bdc8f4905d648ccaf74e0b40f',
  '22da650d34507909c0f14089cace9a9f5c1c887ad319cf01f32cadfc37815964',
  'd9c4d1853b625b5d09448542c806feae73ca9d595fb5c844f0de75d5f8e9f9c0',
];

test('all 56 O-Rank labels match the Vietnamese PDF in rubric order and have English text', () => {
  const row = (id, { vi, en }) => {
    assert.match(en, /[a-z]/i, id);
    assert.notEqual(en.trim(), vi, id);
    return `${id} ${vi}`;
  };
  assert.deepEqual(
    rubric.map(({ id }) => id),
    ['OC', 'AQ', 'JQ', 'SC', 'EI'],
  );
  const pages = [gateNames.map((gate, i) => row(`0${i + 1}`, gate)), [], []];
  for (const { id } of rubric) {
    const page = ['SC', 'EI'].includes(id) ? pages[2] : pages[1];
    criteria[id].forEach((criterion, i) => {
      const code = id + (i + 1);
      page.push(row(code, criterion));
      criterion.indicators.forEach((indicator, j) =>
        page.push(row(`${code}.${j + 1}`, indicator)),
      );
    });
  }
  assert.deepEqual(
    pages.map((page) => page.length),
    [6, 30, 20],
  );
  pages.forEach((page, i) => {
    const digest = createHash('sha256').update(page.join('\n')).digest('hex');
    assert.equal(digest, pageDigests[i], `Check O-Rank PDF page ${i + 1}`);
  });
});
