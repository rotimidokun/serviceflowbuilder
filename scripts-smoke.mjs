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
  return false;
});

if (failed.length || errors.length) {
  console.log('--- FAILURES ---');
  console.log(failed.map(([k, v]) => `${k}: ${v}`).join('\n'));
  process.exit(1);
}

console.log('ALL CHECKS PASSED');
