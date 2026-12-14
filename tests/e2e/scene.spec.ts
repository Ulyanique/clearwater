import { test, expect } from "@playwright/test";
const url = new URL("../../index.html", import.meta.url).href;
test("scene keyboard controls and reset", async ({ page }) => {
  await page.goto(url + "?noglare");
  await page.locator("summary").click();
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("output").first()).toHaveText("101%");
  expect(await page.evaluate("density")).toBe(1.01);
  await page.getByRole("button").click();
  expect(await page.evaluate("density")).toBe(1);
  await page.keyboard.press("Escape");
  await expect(page.locator("form")).toBeHidden();
  await expect(page.locator("#err")).toBeEmpty();
});
test("reference: fixed water frame", async ({ page }) => {
  await page.goto(url + "?t=5&frames=1&noglare");
  await page.waitForFunction(
    'window.__frames === 1 || !document.querySelector("#err").hidden',
  );
  await expect(page.locator("#err")).toBeEmpty();
  expect(
    await page.evaluate("[pendingFrame,scene.hidden,gl.getError()]"),
  ).toEqual([null, true, 0]);
  await expect(page.locator("canvas")).toHaveScreenshot("water.png", {
    maxDiffPixelRatio: 0.005,
    timeout: 30000,
  });
});
