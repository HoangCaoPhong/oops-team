import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { searchCompetitions, overviewSelection } from '../src/lib/search.ts';
import data from '../src/data/competitions.json' with { type: 'json' };
import {
  canCountDown,
  registrationOpen,
  hasActiveDeadline,
} from '../server/deadlines.mjs';
import { generateOverview } from '../server/overview.mjs';

const all = data.competitions;
const byId = (id) => all.find((c) => c.id === id);
const blue = byId('blue-ocean-2027');
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
  logLevel: 'error',
  define: { 'import.meta.env.VITE_ROUTER': JSON.stringify('memory') },
});
after(() => vite.close());
const { default: Panel } = await vite.ssrLoadModule(
  '/src/features/search/AiOverviewPanel.tsx',
);
const { getState } = await vite.ssrLoadModule('/src/lib/store.ts');
beforeEach((t) => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-19T01:00:00Z'));
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Unexpected network request');
  });
});

function panel(results, lang) {
  getState().lang = lang;
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      null,
      createElement(Panel, {
        query: lang === 'vi' ? 'cuộc thi' : 'competitions',
        results,
      }),
    ),
  )
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
}

test('open registration without a fixed date ties with live deadlines, below stronger text matches', () => {
  const acsl = byId('acsl-2026-2027');
  const diamond = byId('diamond-challenge-2026-2027');
  const hir = byId('hir-writing-2026');
  assert.equal(registrationOpen(blue), true);
  assert.equal(hasActiveDeadline(blue), false);
  assert.equal(canCountDown(blue), false);
  assert.equal(hasActiveDeadline(diamond), true);
  for (const q of ['quốc tế', 'international']) {
    for (const order of [
      [blue, acsl, diamond],
      [diamond, acsl, blue],
    ]) {
      assert.deepEqual(searchCompetitions([hir, ...order], q), [...order, hir]);
    }
  }
  assert.equal(searchCompetitions([blue, hir], 'HIR', 'related')[0].id, hir.id);
  assert.equal(
    searchCompetitions([blue, hir], 'viết luận', 'related')[0].id,
    hir.id,
  );
  assert.deepEqual(searchCompetitions(all, ''), all);
});

test('VI/EN panel distinguishes matches, sourced records and the capped selection', () => {
  for (const [lang, q] of [
    ['vi', 'cuộc thi'],
    ['en', 'competitions'],
  ]) {
    const results = searchCompetitions(all, q);
    const full = panel(results, lang);
    assert.doesNotMatch(full, /kết quả đầu|the top|first 8/i);
    assert.match(
      full,
      lang === 'vi'
        ? /Trong 8 kết quả có nguồn được chọn, có 5 cuộc thi/
        : /5 of the 8 selected matches with deadline sources/,
    );
    assert.match(
      full,
      lang === 'vi'
        ? /12 kết quả · 10 có nguồn về thời hạn · 8 được chọn/
        : /12 matches · 10 with deadline sources · 8 selected/,
    );
    const partial = panel(
      [byId('ht-test-1'), blue, byId('factorz-tai-xinh-bo-mach')],
      lang,
    );
    assert.match(
      partial,
      lang === 'vi'
        ? /3 kết quả · 1 có nguồn về thời hạn · 1 được chọn/
        : /3 matches · 1 with deadline sources · 1 selected/,
    );
    assert.equal(
      panel([byId('ht-test-1'), byId('factorz-tai-xinh-bo-mach')], lang),
      '',
    );
    assert.equal(fetch.mock.callCount(), 0);
  }
});

test('VI/EN exact and related selections retain open registrations without sending a made-up date', async (t) => {
  const original = process.env.AI_PROVIDER;
  t.after(() => {
    if (original === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = original;
  });
  process.env.AI_PROVIDER = 'ollama';
  let choices;
  fetch.mock.mockImplementation(async (_url, opts) => {
    choices = JSON.parse(JSON.parse(opts.body).messages[1].content).choices;
    const index = choices.find((c) => c.title === blue.title)?.index;
    const plan =
      'registration' in choices[0]
        ? { axis: 'deadline', order: [index] }
        : { index: 0 };
    return Response.json({
      done: true,
      message: { content: JSON.stringify(plan) },
    });
  });
  for (const [lang, query, related, count, total] of [
    ['vi', 'cuộc thi', false, 12, 10],
    ['en', 'competitions', false, 12, 10],
    ['vi', 'quốc tế', false, 9, 9],
    ['en', 'international', false, 9, 9],
    ['vi', 'tôi muốn làm một ý tưởng lạ', true, 12, 10],
    ['en', 'I want to save our oceans', true, 12, 10],
  ]) {
    const results = searchCompetitions(
      all,
      query,
      related ? 'related' : 'exact',
    );
    const before = [...results];
    const selection = overviewSelection(results);
    assert.deepEqual(results, before);
    assert.equal(results.length, count);
    assert.equal(selection.total, total);
    assert.equal(new Set(selection.ids).size, 8);
    assert.ok(selection.ids.every((id) => byId(id).deadlineSource));
    assert.ok(selection.ids.includes(blue.id), query);
    choices = undefined;
    const { status, json } = await generateOverview({
      query,
      lang,
      related,
      ...selection,
    });
    assert.equal(status, 200);
    assert.deepEqual(
      choices.map((c) => c.title),
      results
        .filter(
          (c) =>
            ![
              'ht-test-1',
              'hack-at-hustly',
              'mit-50k-vietnam',
              'hir-writing-2026',
              'factorz-tai-xinh-bo-mach',
            ].includes(c.id),
        )
        .map((c) => c.title),
    );
    if (related) {
      assert.equal(json.note, 'no-match');
      continue;
    }
    const listing = choices.find((c) => c.title === blue.title);
    assert.equal(listing.registration, 'open');
    assert.equal(listing.registrationRule, 'before-submission');
    assert.equal('deadline' in listing, false);
    assert.equal(json.source, 'ai');
    assert.equal(json.picks[0].id, blue.id);
    assert.match(
      json.summary,
      lang === 'vi'
        ? /Trước hạn nộp bài.*Hạn nộp bài.*23:59 giờ địa phương/
        : /Before the submission deadline.*Submission deadline.*23:59 participant/,
    );
    assert.doesNotMatch(json.summary, /Hạn đăng ký|Registration deadline/i);
  }
  assert.equal(fetch.mock.callCount(), 6);
});

test('the shortlist keeps search order among equally active candidates and when none are active', () => {
  const dated = Array.from({ length: 8 }, (_, i) => ({
    ...byId('acsl-2026-2027'),
    id: 'dated-' + i,
  }));
  for (const results of [
    [blue, ...dated],
    [...dated, blue],
  ]) {
    assert.deepEqual(
      overviewSelection(results).ids,
      results.slice(0, 8).map((c) => c.id),
    );
  }
  const sourced = all.filter((c) => c.deadlineSource);
  assert.deepEqual(
    overviewSelection(sourced.slice(0, 8)).ids,
    sourced.slice(0, 8).map((c) => c.id),
  );
  Date.now.mock.mockImplementation(() => Date.parse('2028-01-01T00:00Z'));
  assert.deepEqual(
    overviewSelection(all).ids,
    sourced.slice(0, 8).map((c) => c.id),
  );
});
