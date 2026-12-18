import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
  logLevel: 'error',
});
after(() => vite.close());
const { creditedResults, personScore } =
  await vite.ssrLoadModule('/src/lib/hcore.ts');
const { byId } = await vite.ssrLoadModule('/src/data/index.ts');
const { actions, getState } = await vite.ssrLoadModule('/src/lib/store.ts');
const { rankRows } = await vite.ssrLoadModule(
  '/src/features/profile/ranking.ts',
);

const linked = {
  competitionId: 'hack-at-hustly',
  title: 'HACK@HUSTLY',
  year: 2026,
  tier: 'B',
  result: 'Winner',
  verified: true,
};
const manual = {
  ...linked,
  competitionId: null,
  title: 'Hack @ Hustly 2026',
  tier: 'A',
};

test('HCORE credits only the highest approved result for a linked and a manually named season', () => {
  assert.equal(personScore([linked, manual]), 100);
  assert.deepEqual(creditedResults([manual, linked]), [manual]);
  assert.equal(personScore([linked, { ...manual, verified: false }]), 60);
  assert.equal(personScore([{ ...linked, verified: false }, manual]), 100);
  assert.equal(personScore([linked, { ...manual, result: 'Finalist' }]), 60);
  assert.equal(creditedResults([{ ...manual, tier: 'B' }, linked])[0], linked);
});

test('HCORE respects IDs, declared years and explicit seasons', () => {
  assert.equal(personScore([linked, { ...linked, title: 'Old label' }]), 60);
  assert.equal(personScore([linked, { ...linked, year: 2025 }]), 120);
  assert.equal(personScore([linked, { ...manual, competitionId: '  ' }]), 100);
  assert.equal(
    personScore([linked, { ...linked, competitionId: 'legacy-id' }]),
    120,
  );
  for (const title of [
    'Hack @ Hustly 2025',
    'Hack @ Hustly 2025–2026',
    'Hack @ Hustly 2026–2027',
    'Hack 2026 @ Hustly',
    'Hustly',
    'HACK@HUSTLY Junior',
  ]) {
    assert.equal(personScore([linked, { ...manual, title }]), 160, title);
  }
});

test('HCORE does not infer a link when the full title contradicts the declared year', () => {
  for (const id of ['hir-writing-2026', 'acsl-2026-2027']) {
    const title = byId.get(id).title;
    const catalog = { ...linked, competitionId: id, title, year: 2025 };
    const typed = { ...manual, title, year: 2025 };
    assert.equal(personScore([catalog, typed]), 160);
    assert.equal(
      personScore([
        { ...catalog, year: 2026 },
        { ...typed, year: 2026 },
      ]),
      100,
    );
  }
});

test('HCORE never expands short aliases or erases meaningful characters', () => {
  const mit = { ...linked, competitionId: 'mit-50k-vietnam' };
  const title = byId.get(mit.competitionId).title;
  assert.equal(personScore([mit, { ...manual, title }]), 100);
  for (const alias of ['MIT', 'MIT 2026', 'MIT $50K Vietnam', 'MIT AI Cup']) {
    assert.equal(personScore([mit, { ...manual, title: alias }]), 160, alias);
  }
  const names = ['C Cup', 'C++ Cup', 'C# Cup', 'C Up', 'C Úp'];
  assert.equal(personScore(names.map((title) => ({ ...manual, title }))), 500);
});

test('HCORE does not attach a manual entry to one of several possible IDs', (t) => {
  const second = { ...byId.get(linked.competitionId), id: 'same-title' };
  byId.set(second.id, second);
  t.after(() => byId.delete(second.id));
  const other = { ...linked, competitionId: second.id };
  assert.equal(personScore([linked, other, manual]), 220);
  assert.equal(personScore([manual, { ...manual, tier: 'B' }]), 160);
});

test('a manual HCORE winner neither hides linked evidence nor creates a public contest link', async (t) => {
  const { people } = await vite.ssrLoadModule('/src/data/people.ts');
  const { default: Detail } = await vite.ssrLoadModule(
    '/src/features/competitions/CompetitionDetail.tsx',
  );
  const person = {
    name: 'HCORE QA',
    handle: 'hcore-qa',
    achievements: [manual, linked],
  };
  people.push(person);
  t.after(() => people.pop());
  const alumniCount = () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/c/hack-at-hustly'] },
        createElement(
          Routes,
          null,
          createElement(Route, {
            path: '/c/:id',
            element: createElement(Detail),
          }),
        ),
      ),
    );
    return html.split('href="/u/hcore-qa?tab=achievements"').length - 1;
  };
  assert.equal(alumniCount(), 1);
  person.achievements = [manual, { ...linked, verified: false }];
  assert.equal(alumniCount(), 0);
});

test('HCORE blocks new copies both ways and retains existing rows across writes', (t) => {
  const profile = (...achievements) => JSON.stringify({ me: { achievements } });
  let saved = profile(linked);
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => saved,
      setItem: (_key, value) => {
        saved = value;
      },
    },
  });
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
    else delete globalThis.localStorage;
  });
  assert.equal(actions.addResult(manual), false);
  saved = profile(manual);
  assert.equal(actions.addResult(linked), false);
  saved = profile(linked, { ...manual, competitionId: undefined });
  assert.equal(actions.addResult(manual), false);
  assert.equal(JSON.parse(saved).me.achievements.length, 2);
  const row = rankRows(getState().me).find((person) => person.isMe);
  assert.equal(row.score, 100);
  assert.equal(row.verifiedCount, 1);
  assert.equal(actions.addResult({ ...linked, year: 2025 }), true);
  assert.equal(personScore(getState().me.achievements), 100);
  assert.deepEqual(
    JSON.parse(saved).me.achievements.map((a) => [a.title, a.tier, a.verified]),
    [
      [linked.title, 'B', true],
      [manual.title, 'A', true],
      [linked.title, 'B', false],
    ],
  );
});
