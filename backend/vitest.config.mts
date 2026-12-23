import { defineConfig } from "vitest/config";

// Tests run against the database in backend/.env (a local dev database).
// They create uniquely-named rows and clean up after themselves.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
