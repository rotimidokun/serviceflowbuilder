import { chromium } from 'playwright';

const url = process.env.APP_URL || 'http://localhost:5173/';
const errors = [];
const failedRequests = [];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('requestfailed', (req) => failedRequests.push(`${req.url()} :: ${req.failure()?.errorText}`));

await page.goto(url, { waitUntil: 'networkidle' });

const checks = {};

checks.title = await page.title();
checks.templateOptions = await page.locator('#select-template option').count();
checks.itemCards = await page.locator('.item-form-card').count();
checks.previewRows = await page.locator('#preview-body tr').count();
checks.previewTitle = (await page.locator('.preview-main-title').innerText()).trim();
checks.calendarLoaded = (await page.locator('#calendar-reference h4').count()) > 0;
checks.historyEmpty = (await page.locator('#history-container .empty-state').count()) > 0;
checks.addItemsBtn = await page.locator('#add-item').count();
checks.exportBtn = await page.locator('#export-pdf').count();

// Interact: edit the service title and confirm the preview updates.
await page.fill('#input-title', 'TEST SERVICE FLOW');
await page.waitForTimeout(150);
checks.titleSyncedToPreview = (await page.locator('.preview-main-title').innerText()).trim();

// Interact: add an item.
const before = checks.itemCards;
await page.click('#add-item');
await page.waitForTimeout(150);
checks.itemCardsAfterAdd = await page.locator('.item-form-card').count();
checks.addWorked = checks.itemCardsAfterAdd === before + 1;

// Interact: remove the item we just added.
await page.locator('.item-form-card').last().locator('.remove-item').click();
await page.waitForTimeout(150);
checks.itemCardsAfterRemove = await page.locator('.item-form-card').count();
checks.removeWorked = checks.itemCardsAfterRemove === before;

// Persistence check: reload and confirm the edit survived.
await page.reload({ waitUntil: 'networkidle' });
checks.titleAfterReload = (await page.locator('#input-title').inputValue()).trim();
checks.persisted = checks.titleAfterReload === 'TEST SERVICE FLOW';

// --- AI mode round trip: ask, review the proposal, apply it ---
try {
  await page.locator('.mode-toggle button', { hasText: 'Ask AI' }).click();
  await page.waitForTimeout(250);
  checks.aiPanelVisible = await page.locator('.ai-panel').isVisible();
  checks.builderFormHidden = !(await page.locator('#builder-form').isVisible());
  checks.suggestionsVisible = (await page.locator('.ai-chip').count()) > 0;

  await page.fill(
    '.ai-input',
    'Add a 10 minute announcement after the offering and give it to PJ.',
  );
  await page.click('.ai-composer button[type="submit"]');

  // The proposal renders in the preview before anything is committed.
  await page.waitForSelector('.proposal-banner', { timeout: 60000 });
  checks.proposalBannerShown = true;
  checks.proposedPreviewHasNewRow =
    (await page.locator('#preview-body tr').count()) === before + 1;
  // The real flow must be untouched until Apply is pressed.
  checks.flowUntouchedBeforeApply =
    JSON.parse(await page.evaluate(() => localStorage.getItem('serviceFlowState'))).items
      .length === before;

  await page.locator('.proposal-banner button', { hasText: 'Apply' }).click();
  await page.waitForTimeout(400);
  checks.proposalBannerCleared = (await page.locator('.proposal-banner').count()) === 0;

  await page.locator('.mode-toggle button', { hasText: 'Edit' }).click();
  await page.waitForTimeout(250);
  checks.itemsAfterApply = await page.locator('.item-form-card').count();
  checks.applyWorked = checks.itemsAfterApply === before + 1;
} catch (error) {
  checks.aiRoundTrip = false;
  errors.push(`ai round trip: ${error.message}`);
}

// --- AI sidebar scrolls as a whole, with Send docked at the bottom ---
try {
  await page.evaluate(() => {
    const longChat = Array.from({ length: 30 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `Turn ${i}: Please adjust the offering slot and keep the service under 90 minutes.`,
    }));
    localStorage.setItem('serviceAiChatHistory', JSON.stringify(longChat));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.mode-toggle button', { hasText: 'Ask AI' }).click();
  await page.waitForTimeout(300);

  // The message list is the scroll container; header/toggle/composer are fixed.
  checks.aiMessagesScrollable = await page.evaluate(() => {
    const el = document.querySelector('.ai-messages');
    return (
      getComputedStyle(el).overflowY === 'auto' &&
      el.scrollHeight > el.clientHeight + 10
    );
  });

  const messagesBox = await page.locator('.ai-messages').boundingBox();
  await page.mouse.move(
    messagesBox.x + messagesBox.width / 2,
    messagesBox.y + messagesBox.height / 2,
  );
  await page.mouse.wheel(0, 800);
  await page.waitForTimeout(250);

  checks.aiMessagesScrolled = await page.evaluate(
    () => document.querySelector('.ai-messages').scrollTop > 0,
  );
  // Header and docked composer must remain on screen after scrolling.
  checks.aiChromeFixed = await page.evaluate(() => {
    const header = document.querySelector('.panel-header').getBoundingClientRect();
    const btn = document.querySelector('.ai-composer button[type="submit"]');
    const r = btn.getBoundingClientRect();
    const inView = (x) => x.top >= 0 && x.bottom <= window.innerHeight && x.height > 0;
    return inView(header) && inView(r);
  });
} catch (error) {
  checks.aiSidebarScroll = false;
  errors.push(`ai sidebar scroll: ${error.message}`);
}

await page.screenshot({ path: 'verify-desktop.png', fullPage: false });

// Mobile layout check.
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(300);
checks.mobileTabBarVisible = await page.locator('.mobile-tab-bar').isVisible();
await page.locator('.mobile-tab-bar button', { hasText: 'Preview' }).click();
await page.waitForTimeout(300);
checks.previewVisibleOnMobile = await page.locator('.preview-panel').isVisible();
checks.builderHiddenOnMobile = !(await page.locator('.builder-panel').isVisible());
await page.screenshot({ path: 'verify-mobile.png', fullPage: false });

// --- Tablet checks (Xiaomi Tab 7: 800x1333 portrait, 1333x800 landscape) ---
// Portrait is <=1024px, so it matches the first clause of MOBILE_QUERY.
async function visiblePanelCount(target) {
  return target.evaluate(() => {
    const visible = (sel) => {
      const el = document.querySelector(sel);
      return Boolean(el) && el.getBoundingClientRect().width > 0;
    };
    return [visible('.builder-panel'), visible('.preview-panel')].filter(Boolean).length;
  });
}

await page.setViewportSize({ width: 800, height: 1333 });
await page.waitForTimeout(300);
checks.tabletPortraitTabBar = await page.locator('.mobile-tab-bar').isVisible();
checks.tabletPortraitSinglePanel = (await visiblePanelCount(page)) === 1;
checks.tabletPortraitBodyScrolls = await page.evaluate(
  () => getComputedStyle(document.body).overflow === 'auto',
);

// The AI Send button must be reachable by scrolling (the original bug).
await page.locator('.mobile-tab-bar button', { hasText: 'Builder' }).click();
await page.waitForTimeout(200);
await page.locator('.mode-toggle button', { hasText: 'Ask AI' }).click();
await page.waitForTimeout(250);
checks.tabletPortraitSendReachable = await page.evaluate(async () => {
  const btn = document.querySelector('.ai-composer button[type="submit"]');
  if (!btn) return false;
  btn.scrollIntoView({ block: 'center' });
  await new Promise((r) => setTimeout(r, 150));
  const rect = btn.getBoundingClientRect();
  return rect.width > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight;
});
// The "Flow Builder" header must stay pinned while the chat scrolls —
// it used to scroll off the top of the page in portrait.
checks.tabletPortraitHeaderPinned = await page.evaluate(async () => {
  const msgs = document.querySelector('.ai-messages');
  msgs.scrollTop = msgs.scrollHeight;
  await new Promise((r) => setTimeout(r, 150));
  const header = document.querySelector('.panel-header').getBoundingClientRect();
  return header.top >= 0 && header.bottom <= window.innerHeight && header.height > 0;
});
await page.screenshot({ path: 'verify-tablet-portrait.png', fullPage: false });

// Landscape (1333px) must KEEP the desktop side-by-side layout, with the
// A4 document fully inside the preview panel (the original overlap bug).
const tabletCtx = await browser.newContext({
  viewport: { width: 1333, height: 800 },
  hasTouch: true,
  isMobile: true,
});
const tabletPage = await tabletCtx.newPage();
await tabletPage.goto(url, { waitUntil: 'networkidle' });
checks.tabletLandscapeTabBarHidden = !(await tabletPage.locator('.mobile-tab-bar').isVisible());
checks.tabletLandscapeBothPanels = (await visiblePanelCount(tabletPage)) === 2;
checks.tabletLandscapeNoOverlap = await tabletPage.evaluate(() => {
  const builder = document.querySelector('.builder-panel').getBoundingClientRect();
  const preview = document.querySelector('.preview-panel').getBoundingClientRect();
  return builder.right <= preview.left + 1;
});
checks.tabletLandscapeDocFits = await tabletPage.evaluate(() => {
  const doc = document.querySelector('.document-page').getBoundingClientRect();
  const preview = document.querySelector('.preview-panel').getBoundingClientRect();
  return doc.right <= preview.right + 1 && doc.left >= preview.left - 1;
});
await tabletPage.screenshot({ path: 'verify-tablet-landscape.png', fullPage: false });
await tabletCtx.close();

await browser.close();

console.log('--- CHECKS ---');
console.log(JSON.stringify(checks, null, 2));
console.log('--- CONSOLE ERRORS ---');
console.log(errors.length ? errors.join('\n') : '(none)');
console.log('--- FAILED REQUESTS ---');
console.log(failedRequests.length ? failedRequests.join('\n') : '(none)');

const failed = Object.entries(checks).filter(([key, value]) => {
  if (typeof value === 'boolean') return !value;
  if (key === 'title') return value !== 'Service Flow Builder';
  if (key === 'templateOptions') return value !== 5;
  if (key === 'itemCards') return value < 1;
  if (key === 'previewRows') return value < 1;
  if (key === 'titleSyncedToPreview') return value !== 'TEST SERVICE FLOW';
  if (key === 'titleAfterReload') return value !== 'TEST SERVICE FLOW';
  if (key === 'aiRoundTrip') return value === false;
  return false;
});

if (failed.length || errors.length) {
  console.log('--- FAILURES ---');
  console.log(failed.map(([k, v]) => `${k}: ${v}`).join('\n'));
  process.exit(1);
}

console.log('ALL CHECKS PASSED');
