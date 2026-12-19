// Only classify documented billing failures. Never log or pass error bodies through.
async function quotaExhausted(response) {
  if (!response.body) return false;
  try {
    if (response.status !== 429) {
      await response.body.cancel();
      return false;
    }
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let text = '';
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.byteLength;
      // Exiting the stream iterator early cancels the unread remainder.
      if (bytes > 8192) return false;
      text += decoder.decode(chunk, { stream: true });
    }
    const { error } = JSON.parse(text + decoder.decode());
    return (
      error?.type === 'insufficient_quota' ||
      [
        'insufficient_quota',
        'credit_balance_exhausted',
        'organization_usage_limit_exceeded',
        'organization_spend_limit_exceeded',
        'project_spend_limit_exceeded',
        'api_key_spend_limit_exceeded',
      ].includes(error?.code)
    );
  } catch {
    // Malformed or interrupted errors still retain their HTTP status.
    return false;
  }
}

// No ambient credential or transport. The server must provide a single-attempt
// transport. The only call site is the post-reservation callback in overview.
export async function openAIPlan(
  { send, model },
  instructions,
  input,
  schema,
  signal,
) {
  const response = await send('https://api.openai.com/v1/responses', {
    method: 'POST',
    redirect: 'error',
    signal,
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      store: false,
      max_output_tokens: 512,
      instructions,
      input,
      text: {
        format: { type: 'json_schema', name: 'overview', strict: true, schema },
      },
    }),
  });
  if (!response.ok) {
    // Without a valid Date header, anchor the wall clock before reading the
    // error stream. Only monotonic time should elapse while classifying it.
    const received = Date.now();
    const tick = performance.now();
    const exhausted = await quotaExhausted(response);
    throw Object.assign(new Error('OpenAI unavailable'), {
      status: response.status,
      headers: response.headers,
      quotaExhausted: exhausted,
      retryReference: received + Math.floor(performance.now() - tick),
    });
  }

  const result = await response.json();
  // Reasoning can precede the message. A refusal or truncated plan is never a valid miss.
  const messages = result.output?.filter((item) => item.type !== 'reasoning');
  const message = messages?.[0];
  const part = message?.content?.[0];
  if (
    result.status !== 'completed' ||
    result.error ||
    result.incomplete_details ||
    messages?.length !== 1 ||
    message.type !== 'message' ||
    message.role !== 'assistant' ||
    message.status !== 'completed' ||
    !Array.isArray(message.content) ||
    message.content.length !== 1 ||
    part?.type !== 'output_text' ||
    typeof part.text !== 'string'
  )
    throw new Error('Invalid OpenAI response');
  const plan = JSON.parse(part.text);
  if (Object.keys(plan).length !== schema.required.length)
    throw new Error('Unexpected plan fields');
  return plan;
}
