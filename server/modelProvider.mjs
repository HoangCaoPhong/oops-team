import Anthropic from '@anthropic-ai/sdk';

const GEMINI_DEFAULT = 'gemini-3.5-flash-lite';

export function configuredProvider() {
  const mode = process.env.AI_PROVIDER?.trim();
  const key = process.env.GEMINI_API_KEY?.trim();
  if ((!mode || mode === 'gemini') && key) {
    const model = process.env.GEMINI_MODEL?.trim() || GEMINI_DEFAULT;
    if (/^gemini-[a-z0-9][a-z0-9.-]*$/i.test(model))
      return { name: 'gemini', model, key };
  }
  if (
    mode === 'anthropic' &&
    process.env.ANTHROPIC_API_KEY &&
    process.env.AI_MODEL
  )
    return { name: 'anthropic', model: process.env.AI_MODEL };
  return null;
}

export async function generateStructured(
  provider,
  { system, input, schema },
  signal,
) {
  const timeout = AbortSignal.timeout(18_000);
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const text = JSON.stringify(input);
  if (provider.name === 'gemini') {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${provider.model}:generateContent`,
      {
        method: 'POST',
        redirect: 'error',
        signal: stop,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': provider.key,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text }] }],
          generationConfig: {
            maxOutputTokens: 1024,
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
          },
        }),
      },
    );
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      // Keep status and Retry-After for the caller's cooldown handling.
      throw Object.assign(new Error('Gemini request failed'), {
        status: response.status,
        headers: response.headers,
      });
    }
    const output = await response.json();
    const candidate = output.candidates?.[0];
    if (
      candidate?.finishReason !== 'STOP' ||
      !Array.isArray(candidate.content?.parts)
    )
      throw new Error('Incomplete model response');
    return JSON.parse(
      candidate.content.parts
        .filter((part) => !part.thought && typeof part.text === 'string')
        .map((part) => part.text)
        .join(''),
    );
  }

  const client = new Anthropic({ timeout: 18_000, maxRetries: 0 });
  const response = await client.messages.create(
    {
      model: provider.model,
      max_tokens: 512,
      output_config: { format: { type: 'json_schema', schema } },
      system,
      messages: [{ role: 'user', content: text }],
    },
    { signal: stop },
  );
  if (response.stop_reason !== 'end_turn')
    throw new Error('Incomplete model response');
  return JSON.parse(
    response.content
      .filter((part) => part.type === 'text')
      .map((part) => part.text)
      .join(''),
  );
}
