import { configDefaults, defineConfig } from 'vitest/config';

/** A second is its own limit: the real app on a slow computer takes longer to write on the disk. */
const patient = { poll: { timeout: 10_000 } };

/** A work whose program is killed at each of its steps. */
const KILLED = 'packages/engine/src/runs-killed*.test.ts';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['packages/*/{src,container}/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
          exclude: [...configDefaults.exclude, KILLED],
          // Its components import their CSS, which Node alone cannot load.
          server: { deps: { inline: [/@viraui/] } },
        },
      },
      {
        // Apart from the others, which they would slow down: they take minutes, and many processes.
        test: { name: 'killed', include: [KILLED] },
      },
      {
        test: {
          name: 'app',
          include: ['packages/shell/e2e/**/*.e2e.test.ts'],
          globalSetup: 'packages/shell/e2e/global-setup.ts',
          expect: patient,
          fileParallelism: false,
          testTimeout: 60_000,
          hookTimeout: 60_000,
        },
      },
      {
        // Outside the gates, and in CI at each PR: it makes two installers, which takes minutes.
        test: {
          name: 'installer',
          include: ['packages/shell/e2e/**/*.installer.test.ts'],
          globalSetup: 'packages/shell/e2e/global-setup.ts',
          expect: patient,
          fileParallelism: false,
          testTimeout: 5 * 60_000,
          hookTimeout: 10 * 60_000,
        },
      },
      {
        // Outside the gates: it needs a sign-in, and rests on settings that change on GitHub.
        test: {
          name: 'github',
          include: ['packages/shell/e2e/**/*.real.test.ts'],
          globalSetup: 'packages/shell/e2e/global-setup.ts',
          expect: patient,
          fileParallelism: false,
          testTimeout: 60_000,
          hookTimeout: 60_000,
        },
      },
      {
        // Outside the gates: it needs Windows with WSL's containers, and the network to build the image.
        test: {
          name: 'container',
          include: ['packages/engine/container/**/*.real.ts'],
          fileParallelism: false,
          testTimeout: 60_000,
          hookTimeout: 20 * 60_000,
        },
      },
    ],
    coverage: {
      include: ['packages/*/{src,container}/**/*.{ts,tsx}'],
      exclude: [
        '**/*.test.{ts,tsx}',
        '**/*.real.ts',
        '**/index.ts',
        // Programs that the tests start: they run in processes of their own.
        '**/fixtures/**',
        // These run only in a browser or in Electron: the tests of the real app prove them.
        'packages/page/src/add-repository.tsx',
        'packages/page/src/app.tsx',
        'packages/page/src/bootstrap.ts',
        'packages/page/src/lay-out-worker.ts',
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
