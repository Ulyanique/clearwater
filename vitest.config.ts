import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    coverage: {
      include: ["src/**/*.ts"],
      thresholds: { branches: 99, functions: 99, lines: 99, statements: 99 },
    },
  },
});
