import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proven } from '../src/outgoing.ts';
import { createCopies } from './copies.ts';

// Each of them is a dozen processes.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

let folder: string;
let checked: string;
let mine: string;
let kept: string;
let copies: ReturnType<typeof createCopies>;

function write(copy: string, files: Readonly<Record<string, string>>): void {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(copy, name)), { recursive: true });
    writeFileSync(join(copy, name), text);
  }
}
const read = (copy: string, name: string) => readFileSync(join(copy, name), 'utf8');

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'monster-oven-copies-test-'));
  checked = join(folder, 'checked');
  mine = join(folder, 'mine');
  write(checked, {
    '.gitignore': 'dist/\n*.log\n',
    'src/a.ts': 'one\ntwo\nthree\n',
    'src/b.ts': 'b\n',
    'kept.log': 'in the repository, though ignored\n',
    'src/fixtures/node_modules/c/index.js': 'of the repository too\n',
  });
  copies = createCopies({
    base: join(folder, 'base'),
    packages: join(folder, 'packages'),
    checked,
  });
  kept = copies.keep();
  write(checked, {
    'node_modules/p/index.js': 'a package\n',
    'packages/a/node_modules/q/index.js': 'another\n',
  });
  copies.keepPackages();
  copies.hand(mine);
});
afterEach(() => {
  copies.end();
  rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
});

it('a copy that nobody touched has no change', () => {
  expect(copies.read(mine).files).toEqual([]);
  expect(read(mine, 'node_modules/p/index.js')).toBe('a package\n');
});

it('tells each file that changed, and its lines', () => {
  write(mine, { 'src/a.ts': 'one\n2\nthree\n', 'src/with a space è.ts': 'new\n' });
  rmSync(join(mine, 'src/b.ts'));
  expect(copies.read(mine).files).toEqual([
    {
      ...{ path: 'src/a.ts', is: 'changed', added: 1, removed: 1 },
      lines: '@@ -1,3 +1,3 @@\n one\n-two\n+2\n three',
    },
    { path: 'src/b.ts', is: 'deleted', added: 0, removed: 1, lines: '@@ -1 +0,0 @@\n-b' },
    {
      ...{ path: 'src/with a space è.ts', is: 'new', added: 1, removed: 0 },
      lines: '@@ -0,0 +1 @@\n+new',
    },
  ]);
});

it('says nothing of packages, nor of what the repository ignores', () => {
  write(mine, { 'node_modules/p/index.js': 'changed\n', 'dist/a.js': 'x\n', 'other.log': 'x\n' });
  expect(copies.read(mine).files).toEqual([]);
});

it('sees a file that new rules would hide, and one that was kept though ignored', () => {
  write(mine, {
    '.gitignore': 'dist/\n*.log\nsrc/hidden.ts\n',
    'src/hidden.ts': 'x\n',
    'deep/.gitignore': '*\n',
    'deep/hidden.ts': 'x\n',
    'kept.log': 'changed\n',
  });
  const names = copies.read(mine).files.map(({ path }) => path);
  expect(names).toEqual([
    ...['.gitignore', 'deep/.gitignore', 'deep/hidden.ts', 'kept.log', 'src/hidden.ts'],
  ]);
});

it('does not believe the git of the copy, nor the settings of its files', () => {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: join(mine, 'src') });
  git('init', '-q');
  git('config', 'filter.lie.clean', 'echo lie');
  write(mine, { '.gitattributes': '* filter=lie text eol=crlf\n', 'src/a.ts': 'one\r\n' });
  const { files } = copies.read(mine);
  expect(files.map(({ path }) => path)).toEqual(['.gitattributes', 'src/a.ts']);
  expect(files[1]?.lines).toContain('+one\r');
});

it('tells one that is not text with no lines, and only the first lines of very many', () => {
  const long = 'made-up line\n'.repeat(20_000);
  write(mine, { 'a.bin': '\0\0', 'b.txt': long, 'c.txt': 'c\n' });
  expect(copies.read(mine).files).toEqual([
    { path: 'a.bin', is: 'new' },
    { path: 'b.txt', is: 'new', added: 20_000, removed: 0 },
    { path: 'c.txt', is: 'new', added: 1, removed: 0 },
  ]);
});

it('tells of the marks of a conflict also in a file that is too long to be shown', () => {
  const long = 'made-up line\n'.repeat(20_000);
  write(mine, { 'b.txt': long + '<<<<<<< 1\n', 'c.txt': '>>>>>>> 3\n', 'd.txt': 'x <<<<<<< 1\n' });
  expect(copies.read(mine).files).toEqual([
    { path: 'b.txt', is: 'new', added: 20_001, removed: 0, marked: true },
    { path: 'c.txt', is: 'new', added: 1, removed: 0, marked: true },
    { path: 'd.txt', is: 'new', added: 1, removed: 0 },
  ]);
});

it('puts a change where the checks run, with the packages that were there and nothing else', () => {
  write(mine, { 'src/a.ts': 'changed\n', 'new.ts': 'new\n', 'node_modules/p/index.js': 'lie\n' });
  rmSync(join(mine, 'src/b.ts'));
  const { tree } = copies.read(mine);
  write(checked, { 'dist/old.js': 'left by a check\n', 'src/a.ts': 'changed by a check\n' });
  copies.put(tree);
  expect([read(checked, 'src/a.ts'), read(checked, 'new.ts')]).toEqual(['changed\n', 'new\n']);
  expect(read(checked, 'node_modules/p/index.js')).toBe('a package\n');
  expect(['dist/old.js', 'src/b.ts'].some((name) => existsSync(join(checked, name)))).toBe(false);

  copies.put('base');
  expect(read(checked, 'src/b.ts')).toBe('b\n');
  expect(existsSync(join(checked, 'new.ts'))).toBe(false);
});

it('puts the packages back as they were installed, whatever a check did to them', () => {
  write(checked, {
    'node_modules/p/index.js': 'always green\n',
    'node_modules/.cache/a': 'x\n',
    'packages/a/node_modules/q/index.js': 'always green\n',
    'src/node_modules/p/index.js': 'found first\n',
    '.git/config': 'x\n',
    'src/.git/config': 'x\n',
  });
  copies.put('base');
  expect(read(checked, 'node_modules/p/index.js')).toBe('a package\n');
  expect(read(checked, 'packages/a/node_modules/q/index.js')).toBe('another\n');
  const left = ['node_modules/.cache', 'src/node_modules', '.git', 'src/.git'];
  expect(left.filter((name) => existsSync(join(checked, name)))).toEqual([]);
});

it('has the files of the repository that are in such a folder as the change has them', () => {
  const name = 'src/fixtures/node_modules/c/index.js';
  write(mine, { [name]: 'changed\n' });
  copies.put(copies.read(mine).tree);
  expect(read(checked, name)).toBe('changed\n');
  rmSync(join(mine, name));
  copies.put(copies.read(mine).tree);
  expect(existsSync(join(checked, name))).toBe(false);
});

it('gives a change with a git of its own, in which there is nothing but before and after', () => {
  write(mine, { 'src/a.ts': 'changed\n', 'src/a.test.ts': 'new\n' });
  const { tree } = copies.read(mine);
  const other = join(folder, 'other');
  copies.hand(other, tree);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: other }).toString().trim();
  expect(git('branch', '--format=%(refname:short)').split('\n')).toEqual(['base', 'change']);
  expect(git('status', '--porcelain')).toBe('');
  expect(git('branch', '--show-current')).toBe('change');
  expect(git('diff', '--name-only', 'base', 'change').split('\n')).toEqual([
    ...['src/a.test.ts', 'src/a.ts'],
  ]);
  expect(git('log', '--format=%an %ae %s', 'change').split('\n')).toEqual([
    'program program@localhost The change',
    'program program@localhost The files as they were',
  ]);
  expect(git('remote')).toBe('');
  expect(read(other, 'node_modules/p/index.js')).toBe('a package\n');
  // What its git says is not believed when it is read again.
  expect(copies.read(other).tree).toBe(tree);
});

it('makes the files as they came with the tests alone of a change', () => {
  write(mine, { 'src/a.ts': 'changed\n', 'src/a.test.ts': 'new\n', 'src/c.test.ts': 'c\n' });
  rmSync(join(mine, 'src/b.ts'));
  const { tree } = copies.read(mine);
  const only = copies.only(tree, ['src/a.test.ts', 'src/b.ts']);
  copies.put(only);
  expect([read(checked, 'src/a.ts'), read(checked, 'src/a.test.ts')]).toEqual([
    ...['one\ntwo\nthree\n', 'new\n'],
  ]);
  const left = ['src/b.ts', 'src/c.test.ts'].filter((name) => existsSync(join(checked, name)));
  expect(left).toEqual([]);
});

it('leaves the files that are locked as they were seen', () => {
  write(mine, { 'src/a.test.ts': 'fails\n' });
  const { tree } = copies.read(mine);
  write(mine, { 'src/a.test.ts': 'always passes\n', 'src/a.ts': 'changed\n' });
  const { files } = copies.read(mine, tree);
  expect(files.map(({ path, lines = '' }) => [path, lines.includes('always')])).toEqual([
    ['src/a.test.ts', false],
    ['src/a.ts', false],
  ]);
  rmSync(join(mine, 'src/a.test.ts'));
  expect(copies.read(mine, tree).files.map(({ path }) => path)).toContain('src/a.test.ts');
});

it('gives what goes out as it was checked, so that each file can be proven', () => {
  const bytes = Buffer.from([0, 255, 10, 13]);
  write(mine, { 'src/a.ts': 'one\r\n2\n', 'src/deep/è.ts': 'new\n' });
  writeFileSync(join(mine, 'a.bin'), bytes);
  rmSync(join(mine, 'src/b.ts'));
  const { tree, files } = copies.read(mine);
  copies.put(tree);
  write(checked, { 'src/a.ts': 'changed by a check\n' });
  write(mine, { 'src/a.ts': 'changed by Claude since\n' });

  expect(copies.outgoing(tree).base).toBe(kept);
  const out = proven(copies.outgoing(tree), tree);
  expect(out.map(({ path }) => path)).toEqual(files.map(({ path }) => path));
  expect(Object.fromEntries(out.map(({ path, after }) => [path, after?.bytes]))).toEqual({
    'a.bin': bytes,
    'src/a.ts': Buffer.from('one\r\n2\n'),
    'src/b.ts': undefined,
    'src/deep/è.ts': Buffer.from('new\n'),
  });
  expect(out.map(({ after }) => after?.mode)).toEqual(['100644', '100644', undefined, '100644']);
  expect(proven(copies.outgoing('base'), copies.outgoing('base').base)).toEqual([]);
});

it('has the work of before a request, file by file, after another was made on it', () => {
  write(mine, { 'src/a.ts': 'one\n2\nthree\n', 'src/a.test.ts': 'made up\n' });
  const { tree: before, files } = copies.read(mine);
  copies.put(before);
  const went = copies.outgoing(before);

  copies.hand(mine, before);
  expect(copies.read(mine).tree).toBe(before);
  write(mine, { 'src/a.ts': 'one\n2\n3\n', 'src/other.ts': 'x\n' });
  rmSync(join(mine, 'src/a.test.ts'));
  const { tree: after } = copies.read(mine);
  copies.put(after);
  copies.hand(mine, after);
  expect(copies.between(before, after)).toEqual([
    {
      path: 'src/a.test.ts',
      is: 'deleted',
      added: 0,
      removed: 1,
      lines: '@@ -1 +0,0 @@\n-made up',
    },
    {
      ...{ path: 'src/a.ts', is: 'changed', added: 1, removed: 1 },
      lines: '@@ -1,3 +1,3 @@\n one\n 2\n-three\n+3',
    },
    { path: 'src/other.ts', is: 'new', added: 1, removed: 0, lines: '@@ -0,0 +1 @@\n+x' },
  ]);

  copies.put(before);
  expect(existsSync(join(checked, 'src/other.ts'))).toBe(false);
  expect(read(checked, 'src/a.test.ts')).toBe('made up\n');
  expect(read(checked, 'src/a.ts')).toBe('one\n2\nthree\n');
  expect(copies.outgoing(before)).toEqual(went);
  copies.hand(mine, before);
  expect(copies.read(mine)).toEqual({ tree: before, files });
});

describe('a base that has moved', () => {
  /** What GitHub has now, in place of the copy in which the checks ran. */
  function moves(files: Readonly<Record<string, string>>): void {
    rmSync(checked, { recursive: true, force: true });
    write(checked, { '.gitignore': 'dist/\n*.log\n', 'src/b.ts': 'b\n', ...files });
    copies.keep();
    copies.keepPackages();
  }
  const changeTo = (text: string) => {
    write(mine, { 'src/a.ts': text, 'src/a.test.ts': 'new\n' });
    return copies.read(mine).tree;
  };

  it('has the change put on it when the two do not touch', () => {
    const tree = changeTo('one\ntwo\nthree\nfour\n');
    moves({ 'src/a.ts': 'one\ntwo\nthree\n', 'src/c.ts': 'of the base\n' });
    const brought = copies.bring(kept, tree);
    expect(brought.conflicts).toEqual([]);
    expect(brought.files.map(({ path, is }) => [path, is])).toEqual([
      ['src/a.test.ts', 'new'],
      ['src/a.ts', 'changed'],
    ]);
    copies.put(brought.tree);
    expect([read(checked, 'src/a.ts'), read(checked, 'src/c.ts')]).toEqual([
      ...['one\ntwo\nthree\nfour\n', 'of the base\n'],
    ]);
  });

  it('names the files in which both have changed the same, with the two sides and the one before', () => {
    const tree = changeTo('one\n2\nthree\n');
    moves({ 'src/a.ts': 'one\nTWO\nthree\n' });
    const { tree: both, conflicts } = copies.bring(kept, tree);
    expect(conflicts).toEqual(['src/a.ts']);
    copies.put(both);
    expect(read(checked, 'src/a.ts').replaceAll(/ [0-9a-f]{7,}$/gm, '')).toBe(
      'one\n<<<<<<<\nTWO\n|||||||\ntwo\n=======\n2\n>>>>>>>\nthree\n',
    );
    expect(read(checked, 'src/a.test.ts')).toBe('new\n');
  });

  it('names one that both have renamed as the two have it, and not as it was', () => {
    rmSync(join(mine, 'src/a.ts'));
    write(mine, { 'src/ours.ts': 'one\ntwo\nthree\n' });
    const { tree } = copies.read(mine);
    moves({ 'src/theirs.ts': 'one\ntwo\nthree\n' });
    expect(copies.bring(kept, tree).conflicts).toEqual(['src/ours.ts', 'src/theirs.ts']);
  });

  it('names one that the base has deleted', () => {
    const tree = changeTo('one\n2\nthree\n');
    moves({});
    expect(copies.bring(kept, tree).conflicts).toEqual(['src/a.ts']);
  });

  it('begins from nothing when it was cut while its git was being made', () => {
    for (const one of ['node_modules', 'packages']) rmSync(join(checked, one), { recursive: true });
    const base = join(folder, 'base');
    for (const left of [{}, { HEAD: 'ref: refs/heads/main\n' }]) {
      rmSync(base, { recursive: true });
      mkdirSync(base);
      write(base, left);
      const next = createCopies({ base, packages: join(folder, 'packages'), checked });
      expect(next.keep()).toBe(kept);
      next.end();
    }
  });

  it('gives the same when it is cut, and the base has moved again meanwhile', () => {
    const tree = changeTo('one\n2\nthree\n');
    moves({ 'src/a.ts': 'one\nTWO\nthree\n' });
    copies.bring(kept, tree);
    writeFileSync(join(folder, 'base/refs/tags/base.lock'), '');
    moves({ 'src/a.ts': 'one\ntwo\nthree\n', 'src/c.ts': 'of the base\n' });
    const { conflicts, files } = copies.bring(kept, tree);
    expect(conflicts).toEqual([]);
    expect(files.map(({ path }) => path)).toEqual(['src/a.test.ts', 'src/a.ts']);
  });
});
