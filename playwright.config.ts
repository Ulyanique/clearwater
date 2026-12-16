import { defineConfig } from "@playwright/test";
import chromium from "@sparticuz/chromium";
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90000,
  workers: 1,
  use: {
    viewport: { width: 360, height: 540 },
    launchOptions: {
      executablePath:
        process.env.CHROMIUM_PATH || (await chromium.executablePath()),
      args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    },
  },
});
