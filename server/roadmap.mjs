import Anthropic from '@anthropic-ai/sdk';
import questions from '../src/features/roadmap/questions.json' with { type: 'json' };

const skills = ['python', 'sql', 'stats', 'ml'];
const levels = ['Intern', 'Fresher', 'Junior', 'Senior'];
const styles = ['guided', 'explore', 'collaborate'];
const roles = ['student', 'data', 'engineering', 'other'];
const stamps = new Map();
let active = 0;

function allowRequest(ip) {
  const now = Date.now();
  for (const [key, record] of stamps) {
    if (now >= record.until) stamps.delete(key);
  }
  const existing = stamps.get(ip);
  if (existing) {
    if (existing.count >= 8) return false;
    existing.count++;
    return true;
  }
  if (stamps.size >= 1000) return false;
  stamps.set(ip, { count: 1, until: now + 60_000 });
  return true;
}

const questionGroups = Object.fromEntries(
  skills.map((skill) => [
    skill,
    questions.filter((question) => question.skill === skill),
  ]),
);
const assessmentSchema = {
  type: 'object',
  additionalProperties: false,
  required: [...skills, 'reflection'],
  properties: {
    ...Object.fromEntries(
      skills.map((skill) => [
        skill,
        { type: 'string', enum: questionGroups[skill].map(({ id }) => id) },
      ]),
    ),
    reflection: { type: 'string' },
  },
};

async function callModel(provider, system, payload, schema) {
  const content = JSON.stringify(payload);
  if (provider === 'ollama') {
    const response = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.ROADMAP_AI_MODEL || 'qwen3:4b',
        stream: false,
        think: false,
        format: schema,
        options: { temperature: 0, num_predict: 280, num_ctx: 4096 },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content },
        ],
      }),
    });
    if (!response.ok) throw new Error('Model unavailable');
    const output = await response.json();
    if (!output.done) throw new Error('Incomplete model output');
    return JSON.parse(output.message.content);
  }
  const client = new Anthropic({ timeout: 18_000, maxRetries: 0 });
  const response = await client.messages.create({
    model: process.env.AI_MODEL,
    max_tokens: 500,
    output_config: { format: { type: 'json_schema', schema } },
    system,
    messages: [{ role: 'user', content }],
  });
  if (response.stop_reason !== 'end_turn')
    throw new Error('Incomplete model output');
  return JSON.parse(
    response.content
      .filter(({ type }) => type === 'text')
      .map(({ text }) => text)
      .join(''),
  );
}

function validList(value, allowed, min = 0) {
  return (
    Array.isArray(value) &&
    value.length >= min &&
    value.length <= allowed.length &&
    new Set(value).size === value.length &&
    value.every((item) => allowed.includes(item))
  );
}

function safeText(value) {
  return (
    typeof value === 'string' &&
    value.trim().length >= 12 &&
    value.length <= 350 &&
    !/https?:|www\.|<|>/i.test(value)
  );
}

export async function generateRoadmap(body, ip = 'local') {
  const { phase, lang, level, style, role, signals, priorities } = body ?? {};
  const assessment = phase === 'assessment';
  if (
    (!assessment && phase !== 'recommendations') ||
    !['vi', 'en'].includes(lang) ||
    !levels.includes(level) ||
    !styles.includes(style) ||
    !roles.includes(role) ||
    !validList(signals, skills) ||
    (!assessment && !validList(priorities, skills, 1))
  )
    return { status: 400, json: { error: 'Invalid roadmap request' } };

  const fallback = { status: 200, json: { source: 'rules' } };
  const provider = process.env.AI_PROVIDER;
  if (
    !(
      provider === 'ollama' ||
      (provider === 'anthropic' &&
        process.env.ANTHROPIC_API_KEY &&
        process.env.AI_MODEL)
    ) ||
    active >= 3 ||
    !allowRequest(ip)
  )
    return fallback;

  const contexts = {
    lang,
    targetLevel: level,
    baseline: 'Data Science Intern',
    workStyle: style,
    occupationGroup: role,
    cvSkillMentions: signals,
  };
  const language = lang === 'vi' ? 'Vietnamese' : 'English';
  active++;
  try {
    if (assessment) {
      const result = await callModel(
        provider,
        `Customize a Data Science Intern quiz. For each skill key, return the ID of one question to skip, leaving the two most relevant variants. Write one short practical reflection question in ${language}. Omit answers and links.`,
        {
          ...contexts,
          pool: Object.fromEntries(
            skills.map((skill) => [
              skill,
              questionGroups[skill].map(({ id, topic }) => [id, topic.en]),
            ]),
          ),
        },
        assessmentSchema,
      );
      if (
        !skills.every((skill) =>
          questionGroups[skill].some(({ id }) => id === result?.[skill]),
        ) ||
        !safeText(result.reflection)
      )
        return fallback;
      const ids = questions
        .filter(({ id, skill }) => id !== result[skill])
        .map(({ id }) => id);
      return {
        status: 200,
        json: { source: 'ai', ids, reflection: result.reflection.trim() },
      };
    }

    const result = await callModel(
      provider,
      `Choose which skill gap the learner should address first, using only the supplied priority skills. Then give one short, concrete study or competition practice task for that skill in ${language}, suited to their work style. Do not infer competence from CV mentions, include links, invent courses, or estimate job readiness.`,
      { ...contexts, priorities },
      {
        type: 'object',
        additionalProperties: false,
        required: ['priority', 'action'],
        properties: {
          priority: { type: 'string', enum: priorities },
          action: { type: 'string' },
        },
      },
    );
    if (!priorities.includes(result?.priority) || !safeText(result.action))
      return fallback;
    return {
      status: 200,
      json: {
        source: 'ai',
        priority: result.priority,
        action: result.action.trim(),
      },
    };
  } catch {
    return fallback;
  } finally {
    active--;
  }
}

async function readRoadmap(method, stream, ip) {
  if (method !== 'POST') return { status: 405, json: { error: 'POST only' } };
  let body;
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let raw = '';
    let bytes = 0;
    for await (const chunk of stream ?? []) {
      bytes += chunk.byteLength;
      if (bytes > 1500)
        return { status: 413, json: { error: 'Body too large' } };
      raw += decoder.decode(chunk, { stream: true });
    }
    body = JSON.parse(raw + decoder.decode());
  } catch {
    return { status: 400, json: { error: 'Invalid JSON' } };
  }
  return generateRoadmap(body, ip);
}

export async function handleRoadmapRequest(request) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const { status, json } = await readRoadmap(request.method, request.body, ip);
  return Response.json(json, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function serveRoadmap(req, res) {
  const forward =
    process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for'];
  const ip = String(forward || req.socket.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();
  const { status, json } = await readRoadmap(
    req.method,
    req.iterator({ destroyOnReturn: false }),
    ip,
  );
  req.resume();
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(json));
}
