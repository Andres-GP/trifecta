import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: ["src/**"],
      thresholds: { lines: 95, functions: 95, branches: 85, statements: 95 },
    },
  },
});
