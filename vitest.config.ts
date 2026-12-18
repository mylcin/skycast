import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: [
            'tests/unit/**/*.test.ts',
            'tests/integration/**/*.test.ts',
          ],
          setupFiles: ['tests/setup.ts'],
          // The integration tests run the whole CLI in memory, writing
          // settings and cache files to fresh temporary folders. On a busy
          // Windows runner that can take several times as long as usual,
          // past the 5 s default, so they get the same limit as e2e.
          testTimeout: 20_000,
        },
      },
      {
        // Runs the built CLI (dist/) as a child process. Needs `npm run build`.
        test: {
          name: 'e2e',
          include: ['tests/e2e/**/*.test.ts'],
          testTimeout: 20_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // The entry file only wires process globals into run(); run() is covered.
      exclude: ['src/cli.ts'],
      reporter: ['text', 'html', 'lcov'],
      // The brief asks for 80%+; the bar sits just under today's numbers so it only ratchets up.
      thresholds: { lines: 95, statements: 95, functions: 95, branches: 85 },
    },
  },
});
