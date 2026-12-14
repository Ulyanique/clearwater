// Run with playwright-core installed and CHROMIUM_PATH pointing to Chromium.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 540 } });
    const url = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
    await page.goto(url + '?noglare');
    await page.click('summary');
    await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => density), 1.01);
    await page.click('button');
    assert.equal(await page.evaluate(() => density), 1);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('form').isVisible(), false);
    assert.equal(await page.locator('#err').textContent(), '');

    await page.goto(url + '?t=5&frames=1&noglare');
    await page.waitForFunction(() => window.__frames === 1);
    assert.deepEqual(await page.evaluate(() => [pendingFrame, scene.hidden, gl.getError()]), [null, true, 0]);
  } finally {
    await browser.close();
  }
})();
