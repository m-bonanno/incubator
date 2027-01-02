import { describe, expect, it } from 'vitest';
import {
  isHidden,
  isProtected,
  isTestCheck,
  isTestFile,
  isTooLarge,
  extentOf,
  type ChangedFile,
} from './change.ts';

const file = (more: Partial<ChangedFile> = {}): ChangedFile => ({
  ...{ path: 'src/a.ts', is: 'changed', added: 1, removed: 0 },
  ...more,
});

describe('a change that is too large', () => {
  it('is counted with the lines taken away, and a file that is not text has none', () => {
    const files = [file({ added: 2, removed: 3 }), { path: 'a.png', is: 'deleted' } as const];
    expect(extentOf(files)).toEqual({ files: 2, lines: 5 });
  });

  it('has more than ten files', () => {
    expect(isTooLarge(Array.from({ length: 10 }, () => file()))).toBe(false);
    expect(isTooLarge(Array.from({ length: 11 }, () => file()))).toBe(true);
  });

  it('has more than four hundred lines, those taken away too', () => {
    expect(isTooLarge([file({ added: 200, removed: 200 })])).toBe(false);
    expect(isTooLarge([file({ added: 200, removed: 200 }), file()])).toBe(true);
  });

  it('is not told by a file that is not text', () => {
    expect(isTooLarge([{ path: 'a.png', is: 'new' }])).toBe(false);
  });
});

it('a file whose lines cannot be told is hidden, unless it is taken away', () => {
  expect(isHidden({ path: 'src/a.ts', is: 'changed' })).toBe(true);
  expect(isHidden({ path: 'a.png', is: 'new' })).toBe(true);
  expect(isHidden({ path: 'a.png', is: 'deleted' })).toBe(false);
  expect(isHidden(file())).toBe(false);
});

it.each([
  ...['.github/workflows/ci.yml', '.claude/settings.json', 'CLAUDE.md', 'packages/a/CLAUDE.md'],
  ...['.husky/pre-commit', '.githooks/pre-push', 'package.json', 'packages/a/package.json'],
  ...['package-lock.json', 'yarn.lock', '.npmrc', 'AGENTS.md', '.Claude/a', 'Package.json'],
  ...['lefthook.yml', '.lefthook.yaml', 'lefthook-local.toml', '.config/lefthook.json'],
  ...[
    '.pre-commit-config.yaml',
    '.lintstagedrc',
    '.lintstagedrc.mjs',
    'packages/a/.lintstagedrc.json',
  ],
  ...['lint-staged.config.js', 'CODEOWNERS', 'docs/CODEOWNERS'],
])('%s is not to be touched', (path) => {
  expect(isProtected({ path })).toBe(true);
});

it.each([
  'src/a.ts',
  'src/lefthook.ts',
  'docs/lefthook.md',
  'docs/github.md',
  'src/package.json.ts',
  'github/a.ts',
  'README.md',
])('%s can be changed', (path) => {
  expect(isProtected({ path })).toBe(false);
});

it('a link is not to be touched, whatever its name', () => {
  expect(isProtected({ path: 'src/a.ts', odd: true })).toBe(true);
});

it.each([
  ['src/a.test.ts', true],
  ['src/a.spec.js', true],
  ['tests/a.py', true],
  ['packages/a/__tests__/b.js', true],
  ['src/fixtures/made-up.json', true],
  ['src/a.ts', false],
  ['src/contest.ts', false],
  ['src/testing.ts', false],
  ['test.ts', false],
])('%s is a file of tests: %s', (path, is) => {
  expect(isTestFile(path)).toBe(is);
});

it.each([
  ['test', true],
  ['test:unit', true],
  ['tests', true],
  ['typecheck', false],
  ['latest', false],
  ['testament', false],
])('%s runs the tests: %s', (name, is) => {
  expect(isTestCheck(name)).toBe(is);
});
