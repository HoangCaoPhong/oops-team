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
const {
  achievementRank,
  achievementRowKeys,
  contestRank,
  creditedResults,
  currentYear,
  personScore,
  provisionalRank,
  submissionKey,
} = await vite.ssrLoadModule('/src/lib/orank.ts');
const { people, peopleByHandle } = await vite.ssrLoadModule(
  '/src/data/people.ts',
);
const { readFileSync, readdirSync } = await import('node:fs');
const { byId, competitions } = await vite.ssrLoadModule('/src/data/index.ts');
const { actions, getState } = await vite.ssrLoadModule('/src/lib/store.ts');
const { rankRows, rankOf } = await vite.ssrLoadModule(
  '/src/features/profile/ranking.ts',
);

// The stored B is from the previous rule. This linked 2026 season is now reviewed as A.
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

test('O-Rank credits only the highest approved result for a linked and a manually named season', () => {
  assert.equal(personScore([linked, manual]), 100);
  for (const pair of [
    [manual, linked],
    [linked, manual],
  ]) {
    assert.deepEqual(creditedResults(pair), [linked]);
  }
  assert.equal(personScore([linked, { ...manual, verified: false }]), 100);
  assert.equal(personScore([{ ...linked, verified: false }, manual]), 100);
  assert.equal(personScore([linked, { ...manual, result: 'Finalist' }]), 100);
  assert.equal(creditedResults([{ ...manual, tier: 'B' }, linked])[0], linked);
});

test('O-Rank respects IDs, declared years and explicit seasons', () => {
  assert.equal(personScore([linked, { ...linked, title: 'Old label' }]), 100);
  assert.equal(personScore([linked, { ...linked, year: 2025 }]), 160);
  assert.equal(personScore([linked, { ...manual, competitionId: '  ' }]), 100);
  assert.equal(
    personScore([linked, { ...linked, competitionId: 'legacy-id' }]),
    160,
  );
  for (const title of [
    'Hack @ Hustly 2025',
    'Hack @ Hustly 2025–2026',
    'Hack @ Hustly 2026–2027',
    'Hack 2026 @ Hustly',
    'Hustly',
    'HACK@HUSTLY Junior',
  ]) {
    assert.equal(personScore([linked, { ...manual, title }]), 200, title);
  }
});

test('O-Rank does not infer a link when the full title contradicts the declared year', () => {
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

test('O-Rank never expands short aliases or erases meaningful characters', () => {
  const mit = { ...linked, competitionId: 'mit-50k-vietnam' };
  const title = byId.get(mit.competitionId).title;
  assert.equal(personScore([mit, { ...manual, title }]), 100);
  for (const alias of ['MIT', 'MIT 2026', 'MIT $50K Vietnam', 'MIT AI Cup']) {
    assert.equal(personScore([mit, { ...manual, title: alias }]), 160, alias);
  }
  const names = ['C Cup', 'C++ Cup', 'C# Cup', 'C Up', 'C Úp'];
  assert.equal(personScore(names.map((title) => ({ ...manual, title }))), 500);
});

test('O-Rank does not attach a manual entry to one of several possible IDs', (t) => {
  const second = { ...byId.get(linked.competitionId), id: 'same-title' };
  byId.set(second.id, second);
  t.after(() => byId.delete(second.id));
  const other = { ...linked, competitionId: second.id };
  assert.equal(personScore([linked, other, manual]), 260);
  assert.equal(personScore([manual, { ...manual, tier: 'B' }]), 160);
});

test('a manual O-Rank winner neither hides linked evidence nor creates a public contest link', async (t) => {
  const { default: Detail } = await vite.ssrLoadModule(
    '/src/features/competitions/CompetitionDetail.tsx',
  );
  const person = {
    ...peopleByHandle.get('quang.dev'),
    name: 'O-Rank QA',
    handle: 'orank-qa',
    achievements: [manual, linked],
  };
  peopleByHandle.set(person.handle, person);
  t.after(() => peopleByHandle.delete(person.handle));
  const entrants = () => {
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
    assert.match(html, /id="ratings"/);
    assert.match(html, /id="o-rank"/);
    return html.split('<section id="people"')[1].split('</section>')[0];
  };
  const profileLink = 'href="/u/orank-qa?tab=achievements"';
  person.achievements = [linked];
  assert.ok(entrants().includes(profileLink), 'linked control');
  const finalist = { ...linked, result: 'Finalist' };
  for (const rows of [
    [manual, finalist],
    [finalist, manual],
  ]) {
    person.achievements = rows;
    const html = entrants();
    assert.equal(html.split(profileLink).length - 1, 1);
    assert.match(html, /Chung kết · 2026/);
    assert.match(html, /Hack @ Hustly 2026/);
    assert.match(html, /Có kết quả đã duyệt ở cuộc thi này \(demo\)/);
    assert.match(html, />Nhập tay</);
    assert.match(html, />100<\/td>/);
    assert.doesNotMatch(html, /href="\/c\/hack-at-hustly"/);
  }
  for (const rows of [
    [manual],
    [manual, { ...linked, verified: false }],
    [{ ...linked, competitionId: 'retired' }],
  ]) {
    person.achievements = rows;
    const html = entrants();
    assert.doesNotMatch(html, /O-Rank QA|orank-qa/);
    assert.match(html, /Trưởng nhóm kỹ thuật/);
    assert.match(html, /href="\/u\/quang.dev\?tab=achievements"/);
    assert.doesNotMatch(
      html,
      /Thành tích có minh chứng đã duyệt|Có kết quả đã duyệt/,
    );
  }
});

const { default: People } = await vite.ssrLoadModule(
  '/src/features/contest-detail/People.tsx',
);
function renderEntrants(achievements, competitionId = linked.competitionId) {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      null,
      createElement(People, {
        competitionId,
        entrants: [],
        vi: false,
        viewer: {
          handle: 'me',
          name: 'Local QA',
          headline: '',
          school: '',
          skills: [],
          achievements,
        },
      }),
    ),
  );
}

test('contest detail lists each linked season once for me without publishing private or pending proof', () => {
  const previous = {
    ...linked,
    year: 2025,
    result: 'Finalist',
    proofName: 'private.pdf',
  };
  const pending = { ...linked, year: 2024, verified: false };
  const html = renderEntrants([
    previous,
    pending,
    { ...previous, result: 'Participant' },
    linked,
    manual,
  ]);
  assert.match(html, /href="\/u\/me\?tab=achievements"/);
  assert.match(html, /Has an approved result in this contest \(demo\)/);
  const picker = html.split('</button>')[0];
  assert.equal(picker.split('Finalist · 2025').length - 1, 1);
  assert.equal(picker.split('Winner · 2026').length - 1, 1);
  assert.doesNotMatch(picker, /2024|Participant/);
  assert.doesNotMatch(html, /private\.pdf/);
  assert.match(html, />130<\/td>/);
  assert.doesNotMatch(
    renderEntrants([pending, manual]),
    /Local QA|href="\/u\/me/,
  );
});

test('recent O-Rank keeps the same credit as all results when an old ID has two titles', (t) => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-19T01:00:00Z'));
  const year = currentYear();
  const live = { ...linked, year };
  const retired = { ...live, competitionId: 'retired' };
  const rows = [
    live,
    { ...manual, year, title: live.title },
    { ...retired, tier: 'A', result: 'Participant' },
    { ...retired, title: 'Legacy Cup' },
  ];
  const metrics = (achievements) => {
    const html = renderEntrants(achievements);
    const row = (label) => {
      const cells = html.split('>' + label + '</th>')[1].split('</tr>')[0];
      return [...cells.matchAll(/<td[^>]*>(\d+)<\/td>/g)].map((m) =>
        Number(m[1]),
      );
    };
    return { counts: row('Results'), points: row('O-Rank score') };
  };

  // The 15-point row keeps the title ambiguous even though Legacy Cup beats it.
  for (const allRecent of [rows, [...rows].reverse()]) {
    assert.equal(personScore(allRecent), 260);
    assert.deepEqual(metrics(allRecent), {
      counts: [3, 3],
      points: [260, 260],
    });
  }
  assert.deepEqual(metrics([...rows, { ...live, year: year - 2 }]), {
    counts: [4, 3],
    points: [320, 260],
  });
  const html = renderEntrants(rows);
  assert.match(html, />Manual entry</);
  assert.match(html, />Link unavailable</);
});

const profile = (...achievements) => JSON.stringify({ me: { achievements } });
function savedProfile(t) {
  let saved;
  let writes = 0;
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => saved,
      setItem: (_key, value) => {
        writes++;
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
      writes = 0;
    },
    writes: () => writes,
    rows: () => JSON.parse(saved).me.achievements,
  };
}

test('O-Rank blocks new copies both ways and retains existing rows across writes', (t) => {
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
  test(`O-Rank matches only the full season of ${id} in either order`, (t) => {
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

test('O-Rank preserves ambiguity when an ID survives only in the profile', (t) => {
  const retired = { ...linked, competitionId: 'retired' };
  const saved = savedProfile(t);
  for (const rows of [
    [linked, retired, manual],
    [manual, retired, linked],
  ]) {
    assert.equal(personScore(rows), 260);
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

test('O-Rank blocks new identical manual claims without coalescing ambiguous saved evidence', (t) => {
  const saved = savedProfile(t);
  const retired = { ...linked, competitionId: 'retired' };
  for (const pair of [
    [linked, retired],
    [retired, linked],
  ]) {
    saved.load(...pair);
    assert.equal(actions.addResult(manual), true);
    assert.equal(personScore(saved.rows()), 160);
    assert.equal(actions.addResult(manual), false);
    const id = saved.rows().at(-1).id;
    actions.attachProof(id, 'sample.pdf');
    actions.approveDemo(id);
    assert.equal(personScore(saved.rows()), 260);
    assert.equal(
      actions.addResult({ ...manual, title: ' HACK@Hustly 2026 ' }),
      false,
    );
    assert.equal(actions.addResult(manual), false);
    assert.equal(saved.rows().length, 3);
    assert.equal(personScore(saved.rows()), 260);
    assert.equal(personScore([...saved.rows(), manual]), 360);
  }
});

test('O-Rank blocks manual year aliases before and after approval with conflicting IDs', (t) => {
  const saved = savedProfile(t);
  for (const id of [
    'hack-at-hustly',
    'mit-50k-vietnam',
    'blue-ocean-2027',
    'ht-test-1',
    'factorz-tai-xinh-bo-mach',
  ]) {
    const title = byId.get(id).title;
    const plain = { ...manual, title };
    const dated = { ...manual, title: title.replace('@', ' @ ') + ' 2026' };
    const old = {
      ...linked,
      title,
      id: 'one',
      competitionId: 'old-1',
      proofName: 'one.pdf',
    };
    const other = {
      ...old,
      id: 'two',
      competitionId: 'old-2',
      proofName: 'two.pdf',
    };
    const live = { ...old, competitionId: id };
    for (const first of [plain, dated]) {
      const second = first === plain ? dated : plain;
      for (const pair of [
        [old, other],
        [other, old],
        [live, other],
        [other, live],
      ]) {
        const base = pair.includes(live) && id === 'hack-at-hustly' ? 160 : 120;
        saved.load(...pair);
        assert.equal(actions.addResult(first), true, title);
        assert.equal(personScore(saved.rows()), base);
        assert.equal(
          actions.addResult(second),
          false,
          'pending ' + first.title,
        );
        const rowId = saved.rows().at(-1).id;
        actions.attachProof(rowId, 'new.pdf');
        actions.approveDemo(rowId);
        assert.equal(personScore(saved.rows()), base + 100);
        assert.equal(
          actions.addResult(second),
          false,
          'approved ' + first.title,
        );
        assert.deepEqual(saved.rows().slice(0, 2), pair);
        assert.equal(saved.rows().length, 3);
        // Legacy manual evidence already on disk cannot be attributed to either ID.
        assert.equal(personScore([...saved.rows(), second]), base + 200);
      }
    }
  }
});

test('O-Rank blocks both manual spellings when multiple catalog IDs have the same title', (t) => {
  const saved = savedProfile(t);
  const other = { ...byId.get(linked.competitionId), id: 'same-title' };
  byId.set(other.id, other);
  t.after(() => byId.delete(other.id));
  const plain = { ...manual, title: linked.title };
  for (const [first, second] of [
    [plain, manual],
    [manual, plain],
  ]) {
    saved.load(linked, { ...linked, competitionId: other.id }, first);
    assert.equal(actions.addResult(second), false);
    assert.equal(personScore(saved.rows()), 260);
    assert.equal(actions.addResult({ ...second, year: 2025 }), true);
  }
});

test('O-Rank treats only spacing around the FactorZ hyphen as optional', (t) => {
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
  assert.equal(personScore([entry, { ...manual, title: 'FactorZ' }]), 160);
  assert.equal(
    personScore([entry, { ...manual, title: title.replace(' - ', ' ') }]),
    160,
  );
});

for (const competitionId of [
  'factorz-tai-xinh-bo-mach',
  'dao-canh-trai-dat-2026',
]) {
  test(`O-Rank matches Unicode dash separators in either order for ${competitionId}`, (t) => {
    const saved = savedProfile(t);
    const title = byId.get(competitionId).title;
    assert.ok(title.includes(' - '));
    const entry = { ...linked, competitionId, title, tier: 'C' };
    for (const dash of ['-', '‐', '‑', '‒', '–', '—', '―', '−', '﹣', '－']) {
      for (const separator of [dash, ' ' + dash + ' ', '\u00a0' + dash]) {
        const typed = {
          ...manual,
          title: title.replace(' - ', separator),
          tier: 'C',
        };
        for (const [first, second] of [
          [entry, typed],
          [typed, entry],
        ]) {
          assert.equal(
            personScore([first, second]),
            competitionId === 'factorz-tai-xinh-bo-mach' ? 60 : 30,
            typed.title,
          );
          saved.load(first);
          assert.equal(actions.addResult(second), false, typed.title);
        }
      }
    }
  });
}

for (const [competitionId, tier, points] of [
  ['factorz-tai-xinh-bo-mach', 'B', 60],
  ['dao-canh-trai-dat-2026', 'A', 100],
]) {
  test(`O-Rank folds straight and curly quotes only for the full catalog title of ${competitionId}`, (t) => {
    const saved = savedProfile(t);
    const title = byId.get(competitionId).title;
    const entry = { ...linked, competitionId, title, tier };
    const swapped = title.includes('“')
      ? title.replace(/[“”]/g, '"')
      : title.replace(/"([^"]+)"/, '“$1”');
    assert.notEqual(swapped, title);
    for (const variant of [swapped, swapped.replace(' - ', '–')]) {
      const typed = { ...manual, title: variant, tier };
      for (const [first, second] of [
        [entry, typed],
        [typed, entry],
      ]) {
        saved.load({
          ...first,
          verified: false,
          id: 'pending',
          proofName: 'qa.pdf',
        });
        assert.equal(actions.addResult(second), false);
        assert.equal(saved.writes(), 0);
        actions.approveDemo('pending');
        assert.equal(personScore(saved.rows()), points);
        saved.load(...saved.rows());
        assert.equal(actions.addResult(second), false);
        assert.equal(saved.writes(), 0);
        saved.load(first, second);
        actions.setLang('vi');
        assert.equal(saved.rows().length, 2);
        assert.equal(personScore(getState().me.achievements), points);
      }
    }
    const other = { ...manual, title: swapped + ' Junior', tier };
    assert.equal(personScore([entry, other]), 2 * points);
    const outside = { ...other, title: title + ' Junior' };
    for (const pair of [
      [other, outside],
      [outside, other],
    ]) {
      saved.load(pair[0]);
      assert.equal(actions.addResult(pair[1]), true);
      assert.equal(personScore(pair), 2 * points);
    }
    const legacy = { ...entry, competitionId: 'retired', title: swapped };
    const typed = { ...entry, competitionId: null };
    saved.load(entry, legacy, typed);
    assert.equal(actions.addResult({ ...typed, title: swapped }), false);
    assert.equal(personScore(saved.rows()), 3 * points);
  });
}

test('O-Rank preserves significant punctuation outside season and quoted title separators', (t) => {
  const saved = savedProfile(t);
  const names = [
    'A-B Cup',
    'A - B Cup',
    'A–B Cup',
    'C++ Cup',
    'C# Cup',
    '“A”-B Cup',
    '“A” - B Cup',
    '"A" - B Cup',
    '“C++” Cup',
    '"C++" Cup',
    '"C#" Cup',
    'Local Cup',
    'Local Cup 2026',
  ];
  saved.load();
  for (const title of names)
    assert.equal(actions.addResult({ ...manual, title }), true, title);
  assert.equal(
    personScore(names.map((title) => ({ ...manual, title }))),
    names.length * 100,
  );
});

test('O-Rank rejects duplicates without rewriting a newer saved profile or losing undated proof', (t) => {
  const saved = savedProfile(t);
  const undated = {
    ...linked,
    id: 'legacy-0',
    year: undefined,
    proofName: 'old.pdf',
  };
  const valid = { ...linked, id: 'known', proofName: 'known.pdf' };
  saved.load(undated, valid);
  const original = saved.rows();
  assert.equal(actions.addResult(manual), false);
  assert.equal(saved.writes(), 0);
  assert.equal(getState().me.achievements[0].proofName, 'old.pdf');
  assert.equal(personScore(getState().me.achievements), 100);
  assert.equal(actions.addResult(undated), false);
  assert.equal(saved.writes(), 0);
  assert.equal(actions.addResult({ ...manual, year: 2025 }), true);
  assert.deepEqual(saved.rows().slice(0, 2), original);
});

async function renderAchievements(list, editable = true) {
  const { default: Achievements } = await vite.ssrLoadModule(
    '/src/features/profile/Achievements.tsx',
  );
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      null,
      createElement(Achievements, { list, editable }),
    ),
  );
}

test('O-Rank keeps absent and null years through reload without approving or scoring them', async (t) => {
  const saved = savedProfile(t);
  const old = {
    ...manual,
    id: 'legacy-0',
    year: undefined,
    proofName: 'saved.pdf',
  };
  const pending = { ...old, id: 'pending', year: null, verified: false };
  saved.load(old, pending);
  actions.setLang('vi');
  assert.equal(saved.rows().length, 2);
  saved.load(...saved.rows().reverse());
  actions.approveDemo(pending.id);
  assert.equal(saved.writes(), 0);
  const list = getState().me.achievements;
  assert.deepEqual(list[0], pending);
  assert.equal(Object.hasOwn(list[1], 'year'), false);
  assert.equal(list[1].proofName, 'saved.pdf');
  assert.equal(personScore(list), 0);
  const html = await renderAchievements(list);
  assert.match(html, /saved\.pdf/);
  assert.match(html, /Chưa rõ năm/);
  assert.doesNotMatch(html, /Duyệt thử/);
});

test('O-Rank preserves malformed legacy years verbatim without credit, approval or duplicate matches', async (t) => {
  const saved = savedProfile(t);
  const years = ['', 'bad', '2026', false, 2026.5, [2026], { toString: null }];
  const rows = years.flatMap((year, i) =>
    [true, false].map((verified) => ({
      ...linked,
      year,
      verified,
      id: 'old-' + i + '-' + verified,
      proofName: 'old-' + i + '.pdf',
    })),
  );
  saved.load(...rows);
  actions.setLang('vi');
  assert.deepEqual(saved.rows(), rows);
  saved.load(...saved.rows().reverse());
  for (const row of rows) {
    assert.equal(actions.addResult(row), false);
    assert.equal(submissionKey(row, rows), null);
    if (!row.verified) actions.approveDemo(row.id);
  }
  assert.equal(saved.writes(), 0);
  const list = getState().me.achievements;
  assert.deepEqual(list, [...rows].reverse());
  assert.equal(personScore(list), 0);
  const html = await renderAchievements(list);
  assert.match(html, /old-2\.pdf/);
  assert.equal(html.split('Chưa rõ năm').length - 1, rows.length);
  assert.doesNotMatch(html, /Duyệt thử/);
  const early = {
    ...linked,
    year: 2014,
    id: 'early',
    verified: false,
    proofName: 'early.pdf',
  };
  const earlyHtml = await renderAchievements([early]);
  assert.match(earlyHtml, /2014/);
  assert.doesNotMatch(earlyHtml, /Duyệt thử/);
  assert.equal(actions.addResult(manual), true);
  const added = saved.rows().at(-1);
  actions.attachProof(added.id, 'valid.pdf');
  actions.approveDemo(added.id);
  assert.equal(personScore(saved.rows()), 100);
  assert.deepEqual(saved.rows().slice(0, -1), [...rows].reverse());
});

test('public achievement keys follow distinct competition and evidence IDs when rows move', async () => {
  const other = { ...linked, competitionId: 'retired' };
  assert.equal(new Set(achievementRowKeys([linked, { ...linked }])).size, 2);
  const html = await renderAchievements(
    [
      { ...linked, id: 'one', proofName: 'private.pdf' },
      { ...other, id: 'two', proofName: 'retired.pdf' },
    ],
    false,
  );
  assert.equal(html.split('<article').length - 1, 2);
  assert.doesNotMatch(html, /\.pdf|Duyệt thử/);
  for (const pair of [
    [linked, other],
    [linked, { ...linked, verified: false }],
    [
      { ...linked, id: 'one' },
      { ...linked, id: 'two' },
    ],
  ]) {
    const keys = achievementRowKeys(pair);
    assert.notEqual(keys[0], keys[1]);
    assert.deepEqual(
      achievementRowKeys([...pair].reverse()),
      [...keys].reverse(),
    );
  }
});

test('O-Rank retains unnamed legacy rows without assigning unsupported points', (t) => {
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
  assert.equal(personScore([{ ...linked, title: '' }]), 100);
});

test('O-Rank repairs legacy IDs before proof, approval and removal in either order', (t) => {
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

test('O-Rank uses the reviewed rubric rank and falls back to the provisional rule', () => {
  // HACK@HUSTLY and FactorZ have demo rubric assessments that differ from the rule.
  assert.deepEqual(contestRank(byId.get('hack-at-hustly')), {
    rank: 'A',
    provisional: false,
  });
  assert.equal(provisionalRank(byId.get('hack-at-hustly')), 'B');
  assert.deepEqual(contestRank(byId.get('factorz-tai-xinh-bo-mach')), {
    rank: 'B',
    provisional: false,
  });
  assert.deepEqual(contestRank(byId.get('if-design-student-award-2027')), {
    rank: 'A',
    provisional: true,
  });
});

test('sample results linked to a catalog contest carry that contest O-Rank', () => {
  for (const person of people)
    for (const a of person.achievements) {
      const c = a.competitionId && byId.get(a.competitionId);
      if (c)
        assert.equal(a.tier, contestRank(c).rank, person.handle + ' ' + c.id);
    }
});

test('the old HCORE name is gone from the source', () => {
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(dir + '/' + e.name) : [dir + '/' + e.name],
    );
  for (const file of walk('src'))
    assert.doesNotMatch(readFileSync(file, 'utf8'), /hcore/i, file);
});

test('stored and new linked results use the same reviewed season without rewriting evidence', async (t) => {
  const saved = savedProfile(t);
  // People initially selects the first entrant. Isolate the viewer from seeded winners.
  t.mock.method(peopleByHandle, 'values', () => [].values());
  for (const [competitionId, tier, rank, points] of [
    ['hack-at-hustly', 'B', 'A', 100],
    ['factorz-tai-xinh-bo-mach', 'C', 'B', 60],
  ]) {
    const contest = byId.get(competitionId);
    const old = {
      ...linked,
      competitionId,
      title: contest.title,
      tier,
      id: 'old',
      proofName: 'original.pdf',
    };
    const fresh = { ...old, tier: contestRank(contest).rank };
    saved.load(old);
    assert.equal(actions.addResult(fresh), false);
    const rows = getState().me.achievements;
    assert.equal(personScore(rows), points);
    assert.equal(personScore([fresh]), points);
    const board = (achievements) =>
      rankRows({ ...getState().me, achievements });
    assert.equal(rankOf(board(rows), 'me'), rankOf(board([fresh]), 'me'));
    assert.equal(board(rows).find((r) => r.isMe).score, points);
    for (const editable of [true, false]) {
      const html = await renderAchievements(rows, editable);
      assert.ok(html.includes('title="O-Rank ' + rank + '"'));
      assert.ok(html.includes('+' + points + '<'));
      assert.ok(html.includes(points + ' × 1'));
      assert.equal(html.includes('original.pdf'), editable);
    }
    const publicHtml = renderEntrants(rows, competitionId);
    const profile =
      publicHtml.split('<article')[1]?.split('</article>')[0] ?? '';
    assert.match(profile, /href="\/u\/me\?tab=achievements"/);
    assert.match(profile, /Local QA/);
    const result = profile
      .split('<tr')
      .map((row) => row.split('</tr>')[0])
      .find((row) => row.includes('href="/c/' + competitionId + '"'));
    assert.ok(result, competitionId);
    assert.ok(result.includes('title="O-Rank ' + rank + '"'));
    assert.ok(result.includes('>' + points + '</td>'));
    assert.doesNotMatch(publicHtml, /original\.pdf/);
    assert.equal(saved.writes(), 0);
    actions.setLang('vi');
    assert.deepEqual(saved.rows(), [old]);
    saved.load({ ...old, verified: false });
    assert.equal(actions.addResult(fresh), false);
    assert.equal(personScore(getState().me.achievements), 0);
    actions.approveDemo(old.id);
    assert.deepEqual(saved.rows(), [old]);
    assert.equal(personScore(saved.rows()), points);

    saved.load();
    assert.equal(actions.addResult(fresh), true);
    const added = saved.rows()[0];
    assert.equal(added.tier, rank);
    actions.attachProof(added.id, 'new.pdf');
    actions.approveDemo(added.id);
    assert.equal(personScore(saved.rows()), points);
  }
});

test('only a unique reviewed season can replace the saved rank in a score', async (t) => {
  for (const record of [
    { ...linked, competitionId: null },
    { ...linked, competitionId: 'retired' },
    { ...linked, year: 2025 },
    { ...linked, competitionId: 'ht-test-1', tier: 'A' },
    { ...linked, competitionId: 'if-design-student-award-2027' },
  ]) {
    assert.equal(personScore([record]), record.tier === 'A' ? 100 : 60);
  }
  const { seasons } = await vite.ssrLoadModule(
    '/src/features/contest-ranking/seasons.ts',
  );
  const season = seasons.find((s) => s.competitionId === linked.competitionId);
  const original = season.assessment;
  t.after(() => {
    season.assessment = original;
  });
  season.assessment = { ...original, reviewed: false };
  assert.equal(personScore([linked]), 60);
  season.assessment = original;
  const duplicate = { ...season, id: 'duplicate' };
  seasons.push(duplicate);
  t.after(() => seasons.splice(seasons.indexOf(duplicate), 1));
  assert.equal(personScore([linked]), 60);
});

test('a range overlapping a single-year season keeps the saved tier in either order', async (t) => {
  const { seasons } = await vite.ssrLoadModule(
    '/src/features/contest-ranking/seasons.ts',
  );
  const original = [...seasons];
  t.after(() => seasons.splice(0, seasons.length, ...original));
  const season = original.find((s) => s.competitionId === linked.competitionId);
  const old = Object.freeze({ ...linked, proofName: 'original.pdf' });
  for (const year of [
    '2025–2026',
    '2026–2027',
    '2025–2027',
    '2025-2026',
    'unknown',
    '2027–2025',
  ]) {
    const extra = { ...season, id: 'other', year, assessment: undefined };
    for (const pair of [
      [season, extra],
      [extra, season],
    ]) {
      seasons.splice(0, seasons.length, ...pair);
      assert.equal(achievementRank(old), 'B', year);
      assert.equal(personScore([old]), 60);
    }
  }
  const separate = { ...season, id: 'past', year: '2024–2025' };
  seasons.splice(0, seasons.length, season, separate, {
    ...season,
    id: 'foreign',
    competitionId: 'other',
    year: '2025–2026',
  });
  assert.equal(personScore([old]), 100);
});

test('a duplicate catalog ID cannot identify a reviewed rank', (t) => {
  const copy = { ...byId.get(linked.competitionId), title: 'Other contest' };
  competitions.push(copy);
  t.after(() => competitions.splice(competitions.indexOf(copy), 1));
  assert.equal(achievementRank(linked), 'B');
});
