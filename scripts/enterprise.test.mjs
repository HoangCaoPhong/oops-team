import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
  logLevel: 'error',
});
after(() => vite.close());
const { availableCandidates, candidates, findCandidates } =
  await vite.ssrLoadModule('/src/features/enterprise/recruitment.ts');
const { people } = await vite.ssrLoadModule('/src/data/people.ts');

test('Enterprise only exposes opt-in demo profiles and credited results', () => {
  const example = people.find((p) => p.contact.openToRecruiters);
  assert.deepEqual(
    availableCandidates([
      { ...example, demo: false },
      { ...example, contact: { openToRecruiters: false } },
    ]),
    [],
  );
  assert.deepEqual(
    candidates.map((c) => c.handle),
    people
      .filter((p) => p.demo && p.contact.openToRecruiters)
      .map((p) => p.handle),
  );
  assert.ok(
    candidates.every(
      (c) => !('contact' in c) && c.results.every((a) => a.verified),
    ),
  );
  assert.deepEqual(findCandidates(candidates, '', '', 'Demo AI Challenge'), []);
});

test('Enterprise combines role, location and all keywords without stripping technical symbols', () => {
  const handles = (role, city, query) =>
    findCandidates(candidates, role, city, query).map((c) => c.handle);
  assert.deepEqual(handles('developer', 'Hà Nội', 'lap trinh React NODE.js'), [
    'quang.dev',
  ]);
  assert.deepEqual(handles('developer', 'Hồ Chí Minh', 'React'), []);
  assert.deepEqual(handles('design', '', 'React'), []);
  assert.deepEqual(handles('', '', 'figma iF design'), ['my.design']);
  assert.deepEqual(
    handles('', '', '  '),
    candidates.map((c) => c.handle),
  );
  for (const term of ['C++', 'C#', 'React Figma', '...']) {
    assert.deepEqual(handles('', '', term), [], term);
  }
});

test('C++, C# and C are separate skills even in combinations', () => {
  const pool = ['C++', 'C#', 'C', 'React'].map((skill) => ({
    ...candidates[0],
    skills: [skill, 'SQL'],
    roles: [],
    results: [],
  }));
  for (const skill of ['C++', 'C#', 'C']) {
    for (const query of [skill.toLowerCase() + ' sql', skill + ' + SQL']) {
      assert.deepEqual(
        findCandidates(pool, '', '', query).map((c) => c.skills[0]),
        [skill],
        query,
      );
    }
  }
});

test('Enterprise distinguishes a role keyword from shared keywords without guessing from order', () => {
  const quang = candidates.find((c) => c.handle === 'quang.dev');
  const reversed = { ...quang, roles: [...quang.roles].reverse() };
  for (const profile of [quang, reversed]) {
    const choices = (query, role = '') =>
      findCandidates([profile], role, '', query)
        .flatMap((c) => c.roles.map((r) => r.id))
        .sort();
    for (const q of [
      'backend',
      'LẬP TRÌNH BACKEND',
      'lap trinh bac',
      'backend developer',
      'backend node.js ha noi',
    ]) {
      assert.deepEqual(choices(q), ['backend'], q);
    }
    assert.deepEqual(choices('web quang'), ['developer']);
    for (const q of [
      '',
      'Quang',
      'Node.js',
      'lập trình',
      'developer',
      'web backend',
    ]) {
      assert.deepEqual(choices(q), ['backend', 'developer'], q);
    }
    assert.deepEqual(choices('node.js', 'backend'), ['backend']);
    assert.deepEqual(choices('backend', 'developer'), []);
    assert.deepEqual(choices('backend design'), []);
  }
});

test('Enterprise accepts equivalent backend and Node.js spellings without dropping other terms', () => {
  const matches = (query, role = '', city = '') =>
    findCandidates(candidates, role, city, query).map((c) => [
      c.handle,
      c.roles.map((r) => r.id).sort(),
    ]);
  const backend = [['quang.dev', ['backend']]];
  const both = [['quang.dev', ['backend', 'developer']]];
  for (const query of [
    'backend node js',
    'backend Node.js',
    'backend NODEJS',
    'back-end, node.js',
    '  back \t end   NODE-JS  ',
    'LẬP TRÌNH BACK–END + NodeJS, HÀ NỘI',
    'ha noi / nodejs / lap trinh backend',
    'Node.js + backend + Postgres',
  ]) {
    assert.deepEqual(matches(query), backend, query);
  }
  for (const query of [
    'js',
    'NodeJS',
    'web + backend',
    'web+backend',
    'web/backend',
  ]) {
    assert.deepEqual(matches(query), both, query);
  }
  assert.deepEqual(matches('NodeJS', 'backend', 'Hà Nội'), backend);
  assert.deepEqual(matches('web + backend', 'backend'), []);
  assert.deepEqual(matches('backend nodejs', 'developer'), []);
  assert.deepEqual(matches('backend nodejs', '', 'Hồ Chí Minh'), []);
  for (const query of [
    'backend node js sai',
    'backend nodejsx',
    'backend node.jsx',
    'backend node js Figma',
    'backend + SQL',
    'back-ending',
    'notnodejs',
    'nodejs + C++',
    'C# + React',
    ' + , / ',
  ]) {
    assert.deepEqual(matches(query), [], query);
  }
});
