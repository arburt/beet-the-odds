import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Runs before each test file. See the file for what it does.
    setupFiles: ['./src/test-setup.ts'],
  },
});
