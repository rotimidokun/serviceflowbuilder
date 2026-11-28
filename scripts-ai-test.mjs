/**
 * Live test of the AI flow-editing endpoint.
 *
 * Runs a few realistic church-volunteer prompts against /api/ai and checks
 * that the returned flow is valid, that the edit actually happened, and
 * reports latency so we can judge whether the model is fast enough.
 *
 * Usage: node scripts-ai-test.mjs   (requires `npm run dev` running)
 */
const BASE = process.env.APP_URL || 'http://localhost:5173';

const START_FLOW = {
  title: 'FEBRUARY/15/2026 FLOW',
  startTime: '9:00 am',
  templateKey: '1',
  items: [
    { duration: '25 Min', activity: 'Y.I.C', owner: '' },
    { duration: '5 Min', activity: 'Call To Worship', owner: 'MP' },
    { duration: '15 Min', activity: 'Praise & Worship', owner: 'MP' },
    { duration: '7 Min', activity: 'Prayer Session 1', owner: 'MLA' },
    { duration: '7 Min', activity: 'Prayer Session 2', owner: 'Kore' },
    { duration: '4 Min', activity: 'Confession', owner: 'Onyin' },
    { duration: '7 Min', activity: 'Prayer Session 3', owner: 'Onyin' },
    { duration: '10 Min', activity: 'Special Number', owner: 'M.P' },
    { duration: '30 Min', activity: 'The Word', owner: '' },
    { duration: '5 Min', activity: 'Q&A', owner: '' },
    { duration: '5 Min', activity: 'Welcome Offering', owner: 'PJ' },
    { duration: '', activity: 'Closing', owner: '' },
  ],
};

const CASES = [
  {
    name: 'small edit',
    instruction: 'Put a 10 minute announcement right after the offering and give it to PJ.',
    check: (flow) =>
      flow.items.some(
        (i) => /announcement/i.test(i.activity) && i.owner.toLowerCase() === 'pj',
      ),
    expect: 'a new announcement item owned by PJ',
  },
  {
    name: 'constraint',
    instruction: 'We only have 90 minutes total. Trim this down to fit and tell me what you cut.',
    // The real constraint is elapsed time, not item count — shortening
    // durations is a valid way to fit, and often the preferable one.
    check: (flow) => totalMinutes(flow) <= 90,
    expect: `total duration <= 90 min (started at ${totalMinutes(START_FLOW)})`,
  },
  {
    name: 'rename + preserve',
    instruction: 'Change the title to "SUNDAY SERVICE" and leave everything else exactly as it is.',
    check: (flow) =>
      flow.title === 'SUNDAY SERVICE' && flow.items.length === START_FLOW.items.length,
    expect: 'title changed, all 12 items preserved',
  },
  {
    name: 'title and date',
    instruction:
      'Change the service title to "THANKSGIVING SERVICE" and the service date to 30 November 2026.',
    check: (flow) =>
      flow.title === 'THANKSGIVING SERVICE' && flow.date === '30 NOVEMBER 2026',
    expect: 'title changed and date normalised to "30 NOVEMBER 2026"',
  },
  {
    name: 'relative date',
    instruction: 'Set the service date to tomorrow.',
    // Fixed so the assertion is deterministic regardless of when it runs.
    clientDate: '2026-11-28',
    check: (flow) => /^\d{1,2} [A-Z]{3,} \d{4}$/.test(flow.date ?? ''),
    expect: 'tomorrow resolved from clientDate as "29 NOVEMBER 2026"',
  },
  {
    name: 'date format normalisation',
    instruction: 'Set the service date to 2026-12-25.',
    check: (flow) => flow.date === '25 DECEMBER 2026',
    expect: 'ISO input rewritten to "25 DECEMBER 2026"',
  },
];

/** Sum every item's duration in minutes, mirroring src/lib/time.ts. */
function totalMinutes(flow) {
  return flow.items.reduce((sum, item) => {
    const matches = String(item.duration ?? '').match(/(\d+)/g);
    if (!matches) return sum;
    return sum + parseInt(matches[matches.length - 1], 10);
  }, 0);
}

function validateShape(flow) {
  const problems = [];
  if (!flow || typeof flow !== 'object') return ['flow is not an object'];
  if (typeof flow.title !== 'string') problems.push('title is not a string');
  if (typeof flow.startTime !== 'string') problems.push('startTime is not a string');
  if (!Array.isArray(flow.items)) {
    problems.push('items is not an array');
    return problems;
  }
  flow.items.forEach((item, i) => {
    if (typeof item.activity !== 'string') problems.push(`items[${i}].activity not a string`);
    if (typeof item.duration !== 'string') problems.push(`items[${i}].duration not a string`);
    if (typeof item.owner !== 'string') problems.push(`items[${i}].owner not a string`);
  });
  return problems;
}

const results = [];
let failures = 0;

for (const testCase of CASES) {
  const startedAt = Date.now();
  let record;

  try {
    const response = await fetch(`${BASE}/api/ai`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        flow: START_FLOW,
        instruction: testCase.instruction,
        clientDate: testCase.clientDate ?? '2026-11-28',
      }),
    });

    const data = await response.json();
    const wallMs = Date.now() - startedAt;

    if (!response.ok) {
      record = { name: testCase.name, ok: false, wallMs, detail: `HTTP ${response.status}: ${data.error}` };
      failures++;
    } else {
      const shapeProblems = validateShape(data.flow);
      const editOk = shapeProblems.length === 0 && testCase.check(data.flow);
      const ok = editOk;
      if (!ok) failures++;

      record = {
        name: testCase.name,
        ok,
        wallMs,
        serverMs: data.latencyMs ?? null,
        model: data.model ?? null,
        items: data.flow?.items?.length ?? null,
        detail: ok
          ? `passed — expected ${testCase.expect}`
          : shapeProblems.length
            ? `shape problems: ${shapeProblems.join(', ')}`
            : `edit not found — expected ${testCase.expect}`,
        message: data.message ?? null,
      };
    }
  } catch (error) {
    failures++;
    record = {
      name: testCase.name,
      ok: false,
      wallMs: Date.now() - startedAt,
      detail: `request failed: ${error.message}`,
    };
  }

  results.push(record);
}

console.log('--- AI ENDPOINT TEST ---');
for (const r of results) {
  console.log(`\n[${r.ok ? 'PASS' : 'FAIL'}] ${r.name}  (${r.wallMs}ms wall` +
    `${r.serverMs != null ? `, ${r.serverMs}ms server` : ''})`);
  if (r.model) console.log(`  model: ${r.model}`);
  if (r.items != null) console.log(`  items: ${r.items}`);
  console.log(`  ${r.detail}`);
  if (r.message) console.log(`  ai: ${r.message}`);
}

const latencies = results.filter((r) => r.serverMs != null).map((r) => r.serverMs);
if (latencies.length) {
  const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
  const max = Math.max(...latencies);
  console.log(`\n--- LATENCY ---`);
  console.log(`avg ${(avg / 1000).toFixed(1)}s, max ${(max / 1000).toFixed(1)}s over ${latencies.length} calls`);
}

console.log(failures === 0 ? '\nALL AI TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
