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
const { rankRows, rankOf } = await vite.ssrLoadModule(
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

const profile = (...achievements) => JSON.stringify({ me: { achievements } });
function savedProfile(t) {
  let saved;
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
  return {
    load: (...rows) => {
      saved = profile(...rows);
    },
    rows: () => JSON.parse(saved).me.achievements,
  };
}

test('HCORE blocks new copies both ways and retains existing rows across writes', (t) => {
  const saved = savedProfile(t);
  saved.load(linked);
  assert.equal(actions.addResult(manual), false);
  saved.load(manual);
  assert.equal(actions.addResult(linked), false);
  saved.load(linked, { ...manual, competitionId: undefined });
  assert.equal(actions.addResult(manual), false);
  assert.equal(saved.rows().length, 2);
  const row = rankRows(getState().me).find((person) => person.isMe);
  assert.equal(row.score, 100);
  assert.equal(row.verifiedCount, 1);
  assert.equal(actions.addResult({ ...linked, year: 2025 }), true);
  assert.equal(personScore(getState().me.achievements), 100);
  assert.deepEqual(
    saved.rows().map((a) => [a.title, a.tier, a.verified]),
    [
      [linked.title, 'B', true],
      [manual.title, 'A', true],
      [linked.title, 'B', false],
    ],
  );
});

for (const id of ['acsl-2026-2027', 'diamond-challenge-2026-2027']) {
  test(`HCORE matches only the full season of ${id} in either order`, (t) => {
    const saved = savedProfile(t);
    const title = byId.get(id).title;
    const entry = { ...manual, title, competitionId: id };
    for (const season of ['2026-2027', '2026 – 2027', '2026\u00a0—  2027']) {
      const typed = { ...manual, title: title.replace('2026–2027', season) };
      for (const [first, second] of [
        [entry, typed],
        [typed, entry],
      ]) {
        assert.equal(personScore([first, second]), 100);
        saved.load(first);
        assert.equal(actions.addResult(second), false);
      }
    }
    for (const season of ['2025-2026', '2026', '']) {
      assert.equal(
        personScore([
          entry,
          { ...manual, title: title.replace('2026–2027', season) },
        ]),
        200,
      );
    }
    assert.equal(
      personScore([entry, { ...manual, title: 'ACSL 2026-2027' }]),
      200,
    );
    assert.equal(
      personScore([entry, { ...manual, title, year: undefined }]),
      100,
    );
    assert.equal(personScore([entry, { ...entry, year: 2025 }]), 200);
  });
}

test('HCORE preserves ambiguity when an ID survives only in the profile', (t) => {
  const retired = { ...linked, competitionId: 'retired' };
  const saved = savedProfile(t);
  for (const rows of [
    [linked, retired, manual],
    [manual, retired, linked],
  ]) {
    assert.equal(personScore(rows), 220);
    saved.load(...rows.slice(0, 2));
    assert.equal(actions.addResult(rows[2]), true);
  }
  assert.equal(personScore([linked, manual]), 100);
  for (const rows of [
    [linked, manual],
    [manual, linked],
  ]) {
    saved.load(...rows);
    actions.setLang('vi');
    const rank = () => rankOf(rankRows(getState().me), 'me');
    const before = rank();
    assert.equal(actions.addResult(retired), true);
    assert.equal(personScore(saved.rows()), 100);
    assert.equal(rank(), before);
    actions.removeResult(saved.rows().at(-1).id);
    assert.equal(personScore(saved.rows()), 100);
    assert.equal(rank(), before);
    const pending = { ...retired, verified: false };
    for (const all of [
      [pending, ...rows],
      [...rows, pending],
    ]) {
      const me = (achievements) =>
        rankRows({ ...getState().me, achievements }).find((p) => p.isMe);
      assert.equal(me(all).score, 100);
      assert.equal(me(all).score, personScore(all.filter((a) => a.verified)));
      assert.equal(me(all).verifiedCount, 1);
    }
  }
  assert.equal(
    personScore([linked, { ...retired, title: 'Other Cup' }, manual]),
    160,
  );
});

test('HCORE blocks new identical manual claims without coalescing ambiguous saved evidence', (t) => {
  const saved = savedProfile(t);
  const retired = { ...linked, competitionId: 'retired' };
  for (const pair of [
    [linked, retired],
    [retired, linked],
  ]) {
    saved.load(...pair);
    assert.equal(actions.addResult(manual), true);
    assert.equal(personScore(saved.rows()), 120);
    assert.equal(actions.addResult(manual), false);
    const id = saved.rows().at(-1).id;
    actions.attachProof(id, 'sample.pdf');
    actions.approveDemo(id);
    assert.equal(personScore(saved.rows()), 220);
    assert.equal(
      actions.addResult({ ...manual, title: ' HACK@Hustly 2026 ' }),
      false,
    );
    assert.equal(actions.addResult(manual), false);
    assert.equal(saved.rows().length, 3);
    assert.equal(personScore(saved.rows()), 220);
    assert.equal(personScore([...saved.rows(), manual]), 320);
  }
});

test('HCORE treats only spacing around the FactorZ hyphen as optional', (t) => {
  const saved = savedProfile(t);
  const competitionId = 'factorz-tai-xinh-bo-mach';
  const title = byId.get(competitionId).title;
  const entry = { ...linked, competitionId, title, tier: 'C' };
  const typed = { ...manual, title: title.replace(' - FactorZ', '-FactorZ') };
  assert.notEqual(typed.title, title);
  for (const [first, second] of [
    [entry, typed],
    [typed, entry],
  ]) {
    assert.equal(personScore([first, second]), 100);
    saved.load(first);
    assert.equal(actions.addResult(second), false);
  }
  assert.equal(personScore([entry, { ...manual, title: 'FactorZ' }]), 130);
});

test('HCORE retains unnamed legacy rows without assigning unsupported points', (t) => {
  const blank = { ...manual, title: '  ', competitionId: undefined };
  const saved = savedProfile(t);
  saved.load(
    blank,
    { ...blank, title: undefined },
    { ...blank, competitionId: 'unknown' },
  );
  actions.setLang('vi');
  assert.equal(personScore(saved.rows()), 0);
  assert.equal(saved.rows().length, 3);
  assert.equal(
    personScore([{ ...blank, competitionId: null, verified: false }]),
    0,
  );
  assert.equal(personScore([{ ...linked, title: '' }]), 60);
});

test('HCORE repairs legacy IDs before proof, approval and removal in either order', (t) => {
  const saved = savedProfile(t);
  const original = { ...linked, id: 'legacy-0', verified: false };
  const missing = { ...manual, title: 'Local Cup', verified: false };
  for (const rows of [
    [missing, original],
    [original, missing],
  ]) {
    saved.load(...rows);
    actions.setLang('vi');
    const id = saved.rows().find((a) => a.title === missing.title).id;
    assert.notEqual(id, original.id);
    actions.approveDemo(id);
    assert.equal(personScore(saved.rows()), 0);
    actions.attachProof(id, 'sample.pdf');
    saved.load(...saved.rows());
    actions.approveDemo(id);
    assert.deepEqual(
      saved.rows().find((a) => a.id === original.id),
      original,
    );
    assert.equal(personScore(saved.rows()), 100);
    actions.removeResult(id);
    assert.deepEqual(saved.rows(), [original]);
  }
  saved.load(original, { ...missing, id: original.id }, { ...missing, id: '' });
  actions.setLang('vi');
  assert.equal(new Set(saved.rows().map((a) => a.id)).size, 3);
  assert.ok(saved.rows().every((a) => a.id));
  const repaired = saved.rows()[1].id;
  actions.attachProof(repaired, 'second.pdf');
  actions.approveDemo(repaired);
  assert.deepEqual(
    saved.rows().map((a) => a.verified),
    [false, true, false],
  );
  actions.removeResult(repaired);
  assert.equal(saved.rows().length, 2);
  assert.deepEqual(saved.rows()[0], original);
});
