import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/tests/setup.ts"],
    // vitest blanks .css imports; tests/buttons.test.tsx reads these two as ?raw text
    css: { include: [/src\/(index|theme\/theme)\.css/] },
    passWithNoTests: true,
    // room for a few 5 s waits (src/tests/setup.ts asyncUtilTimeout) in one test
    testTimeout: 20000,
  },
});
