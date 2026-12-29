import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  build: { sourcemap: false },
  test: {
    environment: "node",
    pool: "threads",
    maxWorkers: process.env.LOW_MEMORY === "1" ? 1 : process.env.CI ? 4 : 2,
    include: ["tests/**/*.test.ts"],
  },
});
