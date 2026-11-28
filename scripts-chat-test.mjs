/**
 * Regression tests for the AI chat panel behaviours reported in review:
 *
 *  1. Chat history must survive switching Edit <-> Ask AI.
 *  2. A staged proposal must survive switching to Edit mode.
 *  3. Enter must NOT send — only the Send button submits.
 *
 * Usage: node scripts-chat-test.mjs   (requires `npm run dev` running)
 */
import { chromium } from 'playwright';

const BASE = process.env.APP_URL || 'http://localhost:5173/';
const errors = [];
const checks = {};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

// Start from a clean slate so prior runs cannot mask a state bug.
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });

await page.locator('.mode-toggle button', { hasText: 'Ask AI' }).click();
await page.waitForTimeout(300);

// --- 1. Send a message and get a proposal ---
await page.fill('.ai-input', 'Change the title to CHAT TEST FLOW.');
await page.click('.ai-composer button[type="submit"]');
await page.waitForSelector('.proposal-banner', { timeout: 60000 });
await page.waitForTimeout(400);

checks.turnsAfterFirstMessage = await page.locator('.ai-turn').count();
checks.proposalShown = (await page.locator('.proposal-banner').count()) > 0;

// --- 2. Enter must not send ---
await page.fill('.ai-input', 'this should not send on enter');
await page.focus('.ai-input');
await page.press('.ai-input', 'Enter');
await page.waitForTimeout(1200);
checks.enterDidNotSend = (await page.locator('.ai-turn').count()) === checks.turnsAfterFirstMessage;
// Enter inserts a newline in the textarea, so compare trimmed.
checks.enterKeptText =
  (await page.locator('.ai-input').inputValue()).trim() === 'this should not send on enter';

// --- 3. Switch to Edit: proposal must survive ---
await page.locator('.mode-toggle button', { hasText: 'Edit' }).click();
await page.waitForTimeout(400);
checks.proposalSurvivesEditMode = (await page.locator('.proposal-banner').count()) > 0;
checks.previewStillShowsProposal =
  (await page.locator('.preview-main-title').innerText()).trim() === 'CHAT TEST FLOW';

// --- 4. Switch back: history must survive ---
await page.locator('.mode-toggle button', { hasText: 'Ask AI' }).click();
await page.waitForTimeout(400);
checks.historySurvivesModeSwitch =
  (await page.locator('.ai-turn').count()) === checks.turnsAfterFirstMessage;
checks.pendingTextSurvives =
  (await page.locator('.ai-input').inputValue()).trim() === 'this should not send on enter';

// --- 5. Send button still works ---
await page.click('.ai-composer button[type="submit"]');
await page.waitForFunction(
  (n) => document.querySelectorAll('.ai-turn').length > n,
  checks.turnsAfterFirstMessage,
  { timeout: 60000 },
);
checks.sendButtonWorks =
  (await page.locator('.ai-turn').count()) > checks.turnsAfterFirstMessage;

// --- 6. History survives a full page reload ---
await page.reload({ waitUntil: 'networkidle' });
await page.locator('.mode-toggle button', { hasText: 'Ask AI' }).click();
await page.waitForTimeout(400);
checks.historySurvivesReload = (await page.locator('.ai-turn').count()) >= checks.turnsAfterFirstMessage;

// --- 7. Message list is actually visible and scrollable ---
const metrics = await page.evaluate(() => {
  const el = document.querySelector('.ai-messages');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { height: Math.round(r.height), scrollHeight: el.scrollHeight, children: el.children.length };
});
checks.messageListHasHeight = !!metrics && metrics.height > 100;
checks.messageListHasContent = !!metrics && metrics.children > 0;

await browser.close();

console.log('--- CHAT PANEL TEST ---');
console.log(JSON.stringify(checks, null, 2));
if (metrics) console.log('message list:', JSON.stringify(metrics));
console.log('--- ERRORS ---');
console.log(errors.length ? errors.join('\n') : '(none)');

// Only boolean assertions can fail; numeric counts are informational.
const bad = Object.entries(checks).filter(([, v]) => typeof v === 'boolean' && !v);
if (bad.length || errors.length) {
  console.log('--- FAILED ---');
  console.log(bad.map(([k, v]) => `${k}: ${v}`).join('\n'));
  process.exit(1);
}
console.log('ALL CHAT TESTS PASSED');
