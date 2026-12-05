import { chromium } from 'playwright';

const url = process.env.APP_URL || 'http://localhost:5173/';
const browser = await chromium.launch();

// Long chat history so the message list definitely has overflow.
const longChat = Array.from({ length: 30 }, (_, i) => ({
  role: i % 2 === 0 ? 'user' : 'assistant',
  content: `Turn ${i}: Please adjust the offering slot and keep the service under 90 minutes total, thanks.`,
}));

async function measure(page, label) {
  await page.evaluate((chat) => {
    localStorage.setItem('serviceAiChatHistory', JSON.stringify(chat));
  }, longChat);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.mode-toggle button', { hasText: 'Ask AI' }).click();
  await page.waitForTimeout(300);

  const result = await page.evaluate(() => {
    const msgs = document.querySelector('.ai-messages');
    const fixed = document.querySelector('.scroll-area-fixed');
    const panel = document.querySelector('.ai-panel');
    if (!msgs) return { error: 'no .ai-messages' };
    const cs = getComputedStyle(msgs);
    msgs.scrollTop = 500;
    return {
      messagesClientH: msgs.clientHeight,
      messagesScrollH: msgs.scrollHeight,
      messagesOverflowY: cs.overflowY,
      messagesCanScroll: msgs.scrollHeight > msgs.clientHeight,
      programmaticScroll: msgs.scrollTop,
      fixedOverflow: fixed ? getComputedStyle(fixed).overflow : null,
      fixedClientH: fixed ? fixed.clientHeight : null,
      fixedScrollH: fixed ? fixed.scrollHeight : null,
      panelH: panel ? Math.round(panel.getBoundingClientRect().height) : null,
      panelMinH: panel ? getComputedStyle(panel).minHeight : null,
      bodyOverflow: getComputedStyle(document.body).overflow,
      pageCanScroll: document.documentElement.scrollHeight > window.innerHeight,
    };
  });

  // Wheel scroll over the message list (reset first so the reading is clean).
  await page.evaluate(() => {
    document.querySelector('.ai-messages').scrollTop = 0;
  });
  const box = await page.locator('.ai-messages').boundingBox();
  if (box && box.height > 0) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(150);
  }
  result.wheelScroll = await page.evaluate(() => {
    const msgs = document.querySelector('.ai-messages');
    const before = msgs.scrollTop;
    msgs.scrollTop = 0;
    return before;
  });

  console.log(`--- ${label} ---`);
  console.log(JSON.stringify(result, null, 2));
  await page.screenshot({ path: `diag-scroll-${label}.png`, fullPage: false });
}

for (const [label, viewport] of [
  ['desktop-1440', { width: 1440, height: 900 }],
  ['landscape-1333', { width: 1333, height: 800 }],
  ['portrait-800', { width: 800, height: 1333 }],
]) {
  const page = await browser.newPage({ viewport });
  await page.goto(url, { waitUntil: 'networkidle' });
  await measure(page, label);
  await page.close();
}

await browser.close();
