import type { FlowItem, ServiceFlow } from '../src/types';

/**
 * Vercel serverless function — AI flow editing via OpenRouter.
 *
 * The API key lives only here, in a server environment variable. It is
 * never sent to the browser.
 *
 * Endpoint: POST /api/ai
 * Body:     { flow, instruction, history? }
 * Returns:  { flow, message, model, latencyMs } on success,
 *           { error } on failure.
 */

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

interface AiRequestBody {
  flow: ServiceFlow;
  instruction: string;
  history?: ChatTurn[];
  /**
   * The user's local calendar date as YYYY-MM-DD, sent by the browser.
   * Relative dates like "tomorrow" must resolve against the volunteer's
   * day, not the server's — Vercel runs UTC.
   */
  clientDate?: string;
}

interface AiResponseBody {
  flow?: ServiceFlow;
  message?: string;
  model?: string;
  latencyMs?: number;
  error?: string;
}

/** Minimal response surface we use — avoids a dependency on @vercel/node. */
interface AiResponse {
  status(code: number): AiResponse;
  json(body: AiResponseBody): void;
  setHeader(name: string, value: string): void;
}

interface AiRequest {
  method?: string;
  body?: AiRequestBody;
}

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MAX_INSTRUCTION_LENGTH = 2000;
const MAX_HISTORY_TURNS = 10;

/**
 * Vercel function duration budget. Observed latency runs 2-5s normally but
 * has spiked to 25s on heavier instructions, so we need real headroom —
 * otherwise the platform kills the function mid-response.
 */
export const maxDuration = 60;

/** Client-side abort, kept below maxDuration so we fail with our own message. */
const REQUEST_TIMEOUT_MS = 50_000;

function buildSystemPrompt(todayLabel: string): string {
  return `You are the AI assistant inside "The Brooks Service Flow Builder", a tool a church team uses to plan order-of-service documents.

Today's date is ${todayLabel}. Use it to resolve relative dates such as "tomorrow", "next Sunday" or "this week". You have no other clock, so never guess at today's date.

You receive the current service flow as JSON plus a natural-language instruction from a volunteer.

Respond with ONLY a JSON object, no markdown fences, no commentary outside it:

{
  "message": "2-4 sentences: what you changed, why, and any assumptions you made",
  "flow": { ...the COMPLETE updated flow... }
}

Flow schema:
{
  "title": string,
  "date": string,            // optional
  "startTime": string,       // e.g. "9:00 am"
  "templateKey": string,     // optional
  "items": [
    { "duration": string, "activity": string, "owner": string }
  ]
}

Rules:
- Always return the COMPLETE flow, never a partial diff or a list of changes.
- Preserve title, date, startTime and templateKey unless the instruction says to change them.
- Do NOT add, remove or rename any field the instruction did not mention — not even a helpful one. Setting a field that is currently absent is fine when the instruction asks for it.
- "duration" is a human-readable string such as "25 Min". Use an empty string for an item with no duration.
- NEVER compute clock times. The app derives them from startTime and each duration.
- The "date" field is printed on a church document. ALWAYS write it as DAY MONTH YEAR in uppercase words, e.g. "16 FEBRUARY 2026". Never ISO form such as "2026-02-16", never slashes, never a comma. Normalise it to this format even if the instruction or the existing flow uses a different style.
- Keep "owner" as a short name or initials, or an empty string.
- In "message": state what changed, flag assumptions (especially who owns which item), and offer a reversal if you removed something.
- If the instruction is ambiguous, make a reasonable choice and explain it in "message" rather than refusing.
- Keep "message" under 90 words. Write in plain, friendly English.`;
}

/**
 * Resolve "today" for the prompt, preferring the browser's local date.
 * Falls back to the server clock if the client sends nothing usable.
 */
function formatToday(clientDate: string | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clientDate ?? '');
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();

  if (Number.isNaN(date.getTime())) return formatToday(undefined);

  const human = date.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const iso = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

  return `${human} (${iso})`;
}

function isFlowLike(value: unknown): value is ServiceFlow {
  if (typeof value !== 'object' || value === null) return false;
  const flow = value as Partial<ServiceFlow>;
  if (!Array.isArray(flow.items)) return false;
  if (typeof flow.startTime !== 'string') return false;
  return flow.items.every(
    (item) =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as FlowItem).activity === 'string' &&
      typeof (item as FlowItem).duration === 'string' &&
      typeof (item as FlowItem).owner === 'string',
  );
}

/** Coerce a model-produced flow into a safe, fully-populated shape. */
function sanitizeFlow(value: ServiceFlow): ServiceFlow {
  return {
    title: typeof value.title === 'string' ? value.title : '',
    date: typeof value.date === 'string' ? value.date : undefined,
    startTime: typeof value.startTime === 'string' ? value.startTime : '',
    templateKey: typeof value.templateKey === 'string' ? value.templateKey : undefined,
    items: value.items.map((item) => ({
      duration: String(item.duration ?? ''),
      activity: String(item.activity ?? ''),
      owner: String(item.owner ?? ''),
    })),
  };
}

/**
 * Models sometimes wrap JSON in markdown fences or add a sentence around
 * it despite instructions. Pull the outermost object out defensively.
 */
function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;

  try {
    return JSON.parse(candidate.trim());
  } catch {
    // fall through to brace matching
  }

  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(candidate.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  return null;
}

function buildUserPrompt(flow: ServiceFlow, instruction: string): string {
  return [
    'Current service flow:',
    JSON.stringify(flow, null, 2),
    '',
    'Instruction:',
    instruction,
  ].join('\n');
}

async function callOpenRouter(
  apiKey: string,
  model: string,
  messages: { role: string; content: string }[],
): Promise<{ content: string; model: string }> {
  const base = {
    model,
    messages,
    temperature: 0.2,
    max_tokens: 4000,
  };

  // Reasoning models can burn the whole timeout thinking. Ask for low
  // effort; if this model rejects the field, retry once without it.
  const attempts = [
    { ...base, reasoning: { effort: 'low' } },
    base,
  ];

  let lastError = 'Unknown error';

  for (const payload of attempts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(OPENROUTER_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'X-Title': 'Service Flow Builder',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        lastError = `OpenRouter ${response.status}: ${detail.slice(0, 300)}`;
        // Unsupported parameter — try the simpler payload.
        if (response.status === 400) continue;
        throw new Error(lastError);
      }

      const data = (await response.json()) as {
        choices?: { message?: { content?: string } }[];
        model?: string;
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error('OpenRouter returned an empty response.');

      return { content, model: data.model ?? model };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        lastError = `The AI took too long to respond (over ${REQUEST_TIMEOUT_MS / 1000}s). Try a shorter instruction.`;
      } else {
        lastError = error instanceof Error ? error.message : String(error);
      }
      // Only worth retrying once, and only for the reasoning field.
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(lastError);
}

export default async function handler(req: AiRequest, res: AiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error:
        'AI is not configured. Add OPENROUTER_API_KEY to the environment variables, then redeploy.',
    });
    return;
  }

  const model = process.env.OPENROUTER_MODEL || 'xiaomi/mimo-v2.6-flash';
  const body = req.body;

  if (!body || !isFlowLike(body.flow)) {
    res.status(400).json({ error: 'A valid flow is required.' });
    return;
  }

  const instruction = typeof body.instruction === 'string' ? body.instruction.trim() : '';
  if (!instruction) {
    res.status(400).json({ error: 'An instruction is required.' });
    return;
  }
  if (instruction.length > MAX_INSTRUCTION_LENGTH) {
    res.status(400).json({
      error: `Instruction is too long (max ${MAX_INSTRUCTION_LENGTH} characters).`,
    });
    return;
  }

  const history = Array.isArray(body.history)
    ? body.history
        .filter(
          (turn) =>
            turn &&
            (turn.role === 'user' || turn.role === 'assistant') &&
            typeof turn.content === 'string',
        )
        .slice(-MAX_HISTORY_TURNS)
    : [];

  const messages = [
    { role: 'system', content: buildSystemPrompt(formatToday(body.clientDate)) },
    ...history,
    { role: 'user', content: buildUserPrompt(sanitizeFlow(body.flow), instruction) },
  ];

  const startedAt = Date.now();

  try {
    const { content, model: usedModel } = await callOpenRouter(apiKey, model, messages);
    const latencyMs = Date.now() - startedAt;

    const parsed = extractJson(content) as { message?: unknown; flow?: unknown } | null;

    if (!parsed || !isFlowLike(parsed.flow)) {
      res.status(502).json({
        error: 'The AI returned an unreadable response. Please try again.',
        latencyMs,
        model: usedModel,
      });
      return;
    }

    res.status(200).json({
      flow: sanitizeFlow(parsed.flow),
      message:
        typeof parsed.message === 'string' && parsed.message.trim()
          ? parsed.message.trim()
          : 'Here is the updated flow.',
      model: usedModel,
      latencyMs,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The AI request failed.';
    console.error('AI request failed:', message);
    res.status(502).json({ error: message, latencyMs: Date.now() - startedAt, model });
  }
}
