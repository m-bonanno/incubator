import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['packages/*/src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
          // Its components import their CSS, which Node alone cannot load.
          server: { deps: { inline: [/@viraui/] } },
        },
      },
      {
        test: {
          name: 'app',
          include: ['packages/shell/e2e/**/*.e2e.test.ts'],
          globalSetup: 'packages/shell/e2e/global-setup.ts',
          fileParallelism: false,
          testTimeout: 60_000,
          hookTimeout: 60_000,
        },
      },
      {
        // Outside the gates: it needs a sign-in, and rests on settings that change on GitHub.
        test: {
          name: 'github',
          include: ['packages/shell/e2e/**/*.real.test.ts'],
          globalSetup: 'packages/shell/e2e/global-setup.ts',
          fileParallelism: false,
          testTimeout: 60_000,
          hookTimeout: 60_000,
        },
      },
    ],
    coverage: {
      include: ['packages/*/src/**/*.{ts,tsx}'],
      exclude: [
        '**/*.test.{ts,tsx}',
        '**/index.ts',
        // Programs that the tests start: they run in processes of their own.
        '**/fixtures/**',
        // These run only in a browser or in Electron: the tests of the real app prove them.
        'packages/page/src/add-repository.tsx',
        'packages/page/src/app.tsx',
        'packages/page/src/bootstrap.ts',
        'packages/page/src/main.tsx',
        'packages/page/src/stopped-main.tsx',
        'packages/shell/src/app.ts',
        'packages/shell/src/engine-entry.ts',
        'packages/shell/src/main.ts',
      ],
      thresholds: { lines: 90, functions: 90, statements: 90, branches: 90 },
    },
  },
});
