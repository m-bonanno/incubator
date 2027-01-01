import { expect, it } from 'vitest';
import { isAllFromNpm, isToAsk } from './lockfile.ts';

const npm = 'https://registry.npmjs.org/made-up/-/made-up-1.0.0.tgz';
const locked = (...packages: object[]) => ({
  lockfileVersion: 3,
  packages: Object.fromEntries(packages.map((one, at) => [`node_modules/${String(at)}`, one])),
});

it('takes the packages of npm, and those that are in the repository', () => {
  expect(isAllFromNpm(locked())).toBe(true);
  expect(
    isAllFromNpm(
      locked(
        { version: '1.0.0', resolved: npm },
        { resolved: 'packages/made-up', link: true },
        { version: '1.0.0', resolved: 'file:made-up.tgz' },
        { version: '1.0.0' },
      ),
    ),
  ).toBe(true);
});

it.each([
  'https://packages.example/made-up-1.0.0.tgz',
  'http://registry.npmjs.org/made-up/-/made-up-1.0.0.tgz',
  'https://registry.npmjs.org.example/made-up-1.0.0.tgz',
  'git+ssh://git@github.com/made/up.git#0000000',
  'git@git.example:made/up.git',
  'made/up#0000000',
  ' https://packages.example/made-up-1.0.0.tgz',
  '../made-up',
  '',
])('refuses %j', (resolved) => {
  expect(isAllFromNpm(locked({ version: '1.0.0', resolved: npm }, { resolved }))).toBe(false);
  // npm takes it from there when nothing else says where.
  if (resolved) expect(isAllFromNpm(locked({ version: resolved }))).toBe(false);
  expect(
    isAllFromNpm({
      lockfileVersion: 1,
      dependencies: {
        outer: { version: '1.0.0', resolved: npm, dependencies: { in: { version: resolved } } },
      },
    }),
  ).toBe(false);
});

it('blames nothing that is not an address', () => {
  const names = { version: '^1.0.0', resolved: '~2.0.0' };
  const here = { version: 'made up', dependencies: names };
  expect(isAllFromNpm({ packages: { '': here, 'packages/made-up': here } })).toBe(true);
  for (const lock of [null, 'made up', {}, { packages: null, dependencies: [] }]) {
    expect(isAllFromNpm(lock)).toBe(true);
  }
});

it('reads the first shape of the file too, where a package is inside another', () => {
  const first = (one: object) => ({
    lockfileVersion: 1,
    dependencies: {
      outer: { version: '1.0.0', resolved: npm, dependencies: { inner: one } },
    },
  });
  expect(isAllFromNpm(first({ version: 'npm:made-up@1.0.0', resolved: npm }))).toBe(true);
  expect(isAllFromNpm(first({ version: 'git+https://github.com/made/up.git#0' }))).toBe(false);
});

it('leaves to npm a file that cannot be read, and blames no address for it', () => {
  expect(isToAsk('<<<<<<< made-up')).toBe(true);
  expect(isToAsk(JSON.stringify(locked({ resolved: npm })))).toBe(true);
  const other = JSON.stringify(locked({ resolved: 'https://packages.example/' }));
  expect(isToAsk(other)).toBe(false);
  expect(isToAsk(`\uFEFF${other}`)).toBe(false);
});
