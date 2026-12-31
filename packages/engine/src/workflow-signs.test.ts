import { describe, expect, it } from 'vitest';
import { letsThrough, readWorkflow } from './workflow-signs.ts';

const read = (text: string | null, name = 'ci.yml', base = 'main') =>
  readWorkflow({ name, object: { text, isTruncated: false } }, base);

describe('a workflow of the base branch', () => {
  it.each([
    [
      'another kind of file',
      { name: 'README.md', object: { text: 'release', isTruncated: false } },
    ],
    ['a folder', { name: 'made-up.yml', object: {} }],
    ['a thing with no content', { name: 'made-up.yml', object: null }],
  ])('is not %s', (_, entry) => {
    expect(readWorkflow(entry, 'main')).toBeUndefined();
  });

  it('has its path, and its own name or that of its file', () => {
    expect(read('name: Tests\non: push', 'a.yaml')).toEqual({
      path: '.github/workflows/a.yaml',
      name: 'Tests',
      sign: false,
      afterMerge: true,
    });
    expect(read('on: push')).toMatchObject({ name: 'ci.yml' });
  });
});

describe('the sign of a release', () => {
  it.each([
    ['its name', 'name: Prerelease\non: workflow_dispatch'],
    ['a key', 'on: push\njobs:\n  deploy-site:\n    runs-on: x'],
    ['what it runs', 'on: push\njobs:\n  a:\n    steps:\n      - run: npm publish'],
    [
      'a script of more lines',
      'on: push\njobs:\n  a:\n    steps:\n      - run: |\n          x\n          gh RELEASE create # y',
    ],
    ['what it uses', 'on: push\njobs:\n  a:\n    steps:\n      - uses: acme/made-up-release@v1'],
    ['a release that starts it', 'on:\n  release:\n    types: [created]'],
    ['a tag that starts it', 'on:\n  push:\n    tags: ["v*"]'],
  ])('is in %s', (_, text) => {
    expect(read(text)?.sign).toBe(true);
  });

  it('is in the name of the file, also when it is broken, cut or not text', () => {
    expect(read('on: push', 'publish.yml')?.sign).toBe(true);
    expect(read('on: [push\n\t: :', 'publish.yml')).toMatchObject({
      sign: true,
      afterMerge: false,
    });
    expect(read(null, 'publish.yml')?.sign).toBe(true);
    const cut = { name: 'ci.yml', object: { text: 'name: Release', isTruncated: true } };
    expect(readWorkflow(cut, 'main')).toMatchObject({ name: 'ci.yml', sign: false });
  });

  it.each([
    ['a comment', '# release\nname: Lint # publish\non: push'],
    [
      'a comment of a script',
      'on: push\njobs:\n  a:\n    steps:\n      - run: |\n          # deploy\n          npm test # release',
    ],
    ['what starts it', 'on:\n  push:\n    branches: [release]'],
    ['a broken file', 'name: Release\non: [push\n\t: :'],
    ['nothing', ''],
  ])('is not in %s', (_, text) => {
    expect(read(text)?.sign).toBe(false);
  });

  it('is not lost for an address with a # in a script', () => {
    const text =
      'on: push\njobs:\n  a:\n    steps:\n      - run: |\n          x\n          open a#release';
    expect(read(text)?.sign).toBe(true);
  });

  it('is not looked for in a file made to be endless', () => {
    expect(read('on: push\na: &a [*a, release]')).toMatchObject({ name: 'ci.yml' });
  });
});

describe('what a merge into the base starts', () => {
  it.each([
    ['on: push', true],
    ['on: [pull_request, push]', true],
    ['on:\n  push:', true],
    ['on:\n  push:\n    paths: [src/**]', true],
    ['on:\n  push:\n    branches: [main]', true],
    ['on:\n  push:\n    branches: main', true],
    ['on:\n  push:\n    branches: [main]\n    tags: [v1]', true],
    ['on:\n  push:\n    branches-ignore: [docs/**]', true],
    ['on:\n  workflow_run:\n    workflows: [Tests]', true],
    ['on:\n  workflow_run:\n    workflows: [Tests]\n    branches: [main]', true],
    ['on:\n  push:\n    tags: [v1]', false],
    ['on:\n  push:\n    tags-ignore: [v1]', false],
    ['on:\n  push:\n    branches: [next]', false],
    ['on:\n  push:\n    branches-ignore: ["m*"]', false],
    ['on:\n  workflow_run:\n    workflows: [Tests]\n    branches: [next]', false],
    ['on: workflow_dispatch', false],
    ['on: pull_request', false],
    ['name: nothing starts it', false],
  ])('%j: %s', (text, afterMerge) => {
    expect(read(text)?.afterMerge).toBe(afterMerge);
  });
});

describe("GitHub's patterns of a branch", () => {
  it.each<[string[], string, boolean]>([
    [['main'], 'main', true],
    [['main'], 'main2', false],
    [['release/*'], 'release/1', true],
    [['release/*'], 'release/1/a', false],
    [['release/**'], 'release/1/a', true],
    [['*'], 'a/b', false],
    [['**'], 'a/b', true],
    [['v[12].[0-9]+'], 'v2.10', true],
    [['v[12].[0-9]+'], 'v3.1', false],
    [['mains?'], 'main', true],
    [['a.b'], 'axb', false],
    [['a\\*'], 'a*', true],
    [['a\\*'], 'ab', false],
    [['a[b'], 'a[b', true],
    [['**', '!main'], 'main', false],
    [['**', '!main', 'm*'], 'main', true],
    [['!main'], 'next', false],
    [[], 'main', false],
  ])('%j and %s: %s', (patterns, name, through) => {
    expect(letsThrough(patterns, name)).toBe(through);
  });

  it('take no time, however they are made', () => {
    const started = performance.now();
    expect(letsThrough(['*a'.repeat(200)], 'a'.repeat(250) + 'b')).toBe(false);
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});
