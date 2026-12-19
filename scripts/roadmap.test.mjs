import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateRoadmap, handleRoadmapRequest } from '../server/roadmap.mjs';

const form = {
  phase: 'assessment',
  lang: 'vi',
  level: 'Intern',
  style: 'guided',
  role: 'student',
  signals: ['python'],
};

test('roadmap offers a key-free path and validates the bounded input', async (t) => {
  t.mock.method(globalThis, 'fetch', () => Response.error());
  const previous = process.env.AI_PROVIDER;
  process.env.AI_PROVIDER = 'rules';
  t.after(() => {
    if (previous === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = previous;
  });
  assert.deepEqual(await generateRoadmap(form), {
    status: 200,
    json: { source: 'rules' },
  });
  assert.equal(
    (await generateRoadmap({ ...form, signals: ['sql', 'sql'] })).status,
    400,
  );
  const request = new Request('http://localhost/api/personal-roadmap', {
    method: 'POST',
    body: 'x'.repeat(1501),
  });
  const response = await handleRoadmapRequest(request);
  assert.equal(response.status, 413);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(fetch.mock.callCount(), 0);
});

test('model receives categories only and can choose only from the allowed questions and priorities', async (t) => {
  const previous = process.env.AI_PROVIDER;
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;
  delete process.env.AI_PROVIDER;
  process.env.GEMINI_API_KEY = 'test-roadmap-key';
  process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
  t.after(() => {
    if (previous === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = previous;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
  });
  const requests = [];
  const outputs = [
    {
      python: 'py-null',
      sql: 'sql-left',
      stats: 'stat-median',
      ml: 'ml-split',
      reflection: 'Bạn sẽ làm sạch tập dữ liệu này bằng cách nào?',
    },
    { python: 'sql-left', reflection: 'Đây là lựa chọn sai nhóm kỹ năng.' },
    {
      priority: 'python',
      action: 'Viết một notebook để khám phá một tập dữ liệu mới.',
    },
    {
      priority: 'sql',
      action: 'Viết câu lệnh JOIN và kiểm tra số dòng đầu ra.',
    },
  ];
  t.mock.method(globalThis, 'fetch', (url, options) => {
    assert.equal(
      url,
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
    );
    assert.equal(options.headers['x-goog-api-key'], 'test-roadmap-key');
    requests.push(JSON.parse(options.body));
    return Response.json({
      candidates: [
        {
          finishReason: 'STOP',
          content: { parts: [{ text: JSON.stringify(outputs.shift()) }] },
        },
      ],
    });
  });

  assert.equal(
    (await generateRoadmap(form, 'no-provider')).json.source,
    'rules',
  );
  // A rejected fetch can fall back to rules before the mock records a body.
  assert.equal(fetch.mock.callCount(), 0);
  process.env.AI_PROVIDER = 'gemini';
  const privateFields = {
    name: 'private-name',
    age: 24,
    occupation: 'private-company',
    cv: 'private-cv-text',
  };
  const testPlan = await generateRoadmap(
    { ...form, ...privateFields },
    'assessment-test',
  );
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(testPlan.json.source, 'ai');
  assert.equal(testPlan.json.ids.length, 8);
  assert.ok(!testPlan.json.ids.includes('py-null'));
  assert.doesNotMatch(
    JSON.stringify(requests[0]),
    /private-(name|company|cv-text)/,
  );
  assert.equal(
    (await generateRoadmap(form, 'assessment-test')).json.source,
    'rules',
  );

  const recommendations = {
    ...form,
    phase: 'recommendations',
    priorities: ['sql'],
  };
  assert.equal(
    (await generateRoadmap(recommendations, 'recommendations-test')).json
      .source,
    'rules',
  );
  assert.equal(
    (await generateRoadmap(recommendations, 'recommendations-test')).json
      .priority,
    'sql',
  );
  assert.equal(fetch.mock.callCount(), 4);
  assert.equal(requests.length, 4);
});
