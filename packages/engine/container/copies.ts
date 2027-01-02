import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ChangedFile, ReadChange } from '@monster-oven/core';
import type { Told } from '../src/outgoing.ts';

/** More than what a small change has: of what goes beyond there is no need to see each line. */
const MOST_SHOWN = 200_000;
const PACKAGES = 'node_modules';
/** With what was there before, git puts seven of each. */
const MARKS = /^\+(?:<{7} |\|{7} |>{7} )/m;
/** Without files: git reads from it how to treat each one, and not from the repository. */
const EMPTY = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/** Of the two commits that the program makes for a review: nobody else is named. */
const AUTHOR = Object.fromEntries(
  ['AUTHOR', 'COMMITTER'].flatMap((who) => [
    [`GIT_${who}_NAME`, 'program'],
    [`GIT_${who}_EMAIL`, 'program@localhost'],
  ]),
);

const split = (out: string) => out.split('\0').filter((part) => part !== '');
const joined = (names: readonly string[]) => names.map((name) => `${name}\0`).join('');

/** A change on a base that has moved. Where there is a conflict its file has both, with marks. */
export interface Brought extends ReadChange {
  /** The files in which the two have touched the same. */
  readonly conflicts: readonly string[];
}

/** What a session of an issue finds in its copy. */
export interface Given {
  /** Its planning home, beside the repository. */
  readonly plan: readonly { readonly name: string; readonly text: string }[];
  /** The change to look at. Without it the files are as they came. */
  readonly tree?: string;
}

/**
 * The files as GitHub gave them, kept with git in a folder that only the program reaches, and what
 * was changed from there. Nothing that is read here is believed: no setting of the repository, no
 * hook, no git of its own.
 */
export function createCopies({
  base,
  packages,
  checked,
}: {
  /** Where the files as they came are kept. */
  readonly base: string;
  /** Where the packages as they were installed are kept. */
  readonly packages: string;
  /** The copy in which the checks run. Claude never reaches it. */
  readonly checked: string;
}) {
  const temp = mkdtempSync(join(tmpdir(), 'monster-oven-copies-'));

  const git = (...asked: Parameters<typeof bytesOf>): string => bytesOf(...asked).toString();
  function bytesOf(
    args: readonly string[],
    { tree = checked, index = join(temp, 'index'), dir = base, input = '', alsoOne = false } = {},
  ): Buffer {
    try {
      return execFileSync('git', args, {
        cwd: tree,
        input,
        maxBuffer: 512 * 1024 * 1024,
        stdio: ['pipe', 'pipe', 'ignore'],
        env: {
          PATH: process.env.PATH ?? '',
          ...(process.env.SystemRoot === undefined ? {} : { SystemRoot: process.env.SystemRoot }),
          ...{ GIT_DIR: dir, GIT_WORK_TREE: tree, GIT_INDEX_FILE: index, GIT_ATTR_SOURCE: EMPTY },
          ...{ GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(temp, 'none'), HOME: temp },
          ...AUTHOR,
        },
      });
    } catch (error) {
      const { status, stdout } = error as { status?: number; stdout?: Buffer };
      if (alsoOne && status === 1) return stdout ?? Buffer.alloc(0);
    }
    // What git says can hold a name of the repository.
    throw new Error(`git ${args[0] ?? ''} failed`);
  }

  /** The files of a copy, but its packages and any git of its own. */
  function namesIn(folder: string, under = ''): string[] {
    return readdirSync(join(folder, under), { withFileTypes: true }).flatMap((one) => {
      const name = under === '' ? one.name : `${under}/${one.name}`;
      if (one.name === '.git' || one.name === PACKAGES) return [];
      if (one.isDirectory()) return namesIn(folder, name);
      return one.isFile() || one.isSymbolicLink() ? [name] : [];
    });
  }

  /** By the rules of the files as they came: who changes the rules hides nothing. */
  function ignored(names: readonly string[]): ReadonlySet<string> {
    const rules = join(temp, 'rules');
    mkdirSync(rules, { recursive: true });
    const files = split(git(['ls-tree', '-r', '-z', '--name-only', 'base'])).filter((name) =>
      /(?:^|\/)\.gitignore$/.test(name),
    );
    git(['checkout-index', '-z', '--stdin', '-f', `--prefix=${rules}/`], { input: joined(files) });
    // With `./` no name can be read as one of git's own patterns.
    const input = joined(names.map((name) => `./${name}`));
    const args = ['check-ignore', '--no-index', '-z', '--stdin'];
    if (names.length === 0) return new Set();
    return new Set(
      split(git(args, { tree: rules, input, alsoOne: true })).map((name) => name.slice(2)),
    );
  }

  function filesOf(from: string, to: string): ChangedFile[] {
    const both = ['-r', '-z', '--no-renames', from, to];
    const counts = new Map(
      split(git(['diff-tree', '--numstat', ...both])).map((line) => {
        const [added = '', removed = '', ...name] = line.split('\t');
        return [name.join('\t'), { added, removed }] as const;
      }),
    );
    const raw = split(git(['diff-tree', '--raw', ...both]));
    let shown = 0;
    return raw.flatMap((line, at): ChangedFile[] => {
      if (at % 2 === 1) return [];
      const path = raw[at + 1] ?? '';
      const [before = '', after = '', , , status = ''] = line.slice(1).split(' ');
      const { added = '-', removed = '-' } = counts.get(path) ?? {};
      const isOdd = ![before, after].every((mode) => ['000000', '100644'].includes(mode));
      const file = {
        path,
        is: status === 'A' ? 'new' : status === 'D' ? 'deleted' : 'changed',
        // One that was a program already, and still is, is as the others.
        ...(isOdd && (before !== after || after === '120000') ? { odd: true as const } : {}),
      } as const;
      if (added === '-') return [file];
      const options = ['-p', '-r', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv'];
      const patch = git(['--literal-pathspecs', 'diff-tree', ...options, from, to, '--', path]);
      const begins = patch.indexOf('\n@@');
      const lines = begins === -1 ? '' : patch.slice(begins + 1).replace(/\n$/, '');
      const counted = {
        ...{ ...file, added: Number(added), removed: Number(removed) },
        ...(MARKS.test(lines) && { marked: true as const }),
      };
      if (shown > MOST_SHOWN) return [counted];
      shown += lines.length;
      return [shown > MOST_SHOWN ? counted : { ...counted, lines }];
    });
  }

  /** The folders of packages, without those that are in another. */
  function packagesIn(folder: string, under = ''): string[] {
    return readdirSync(join(folder, under), { withFileTypes: true }).flatMap((one) => {
      const name = join(under, one.name);
      if (!one.isDirectory()) return [];
      return one.name === PACKAGES ? [name] : packagesIn(folder, name);
    });
  }
  const copied = (from: string, to: string) => {
    cpSync(from, to, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
  };

  function put(tree: string): void {
    // All of it: git would leave a git of theirs, and packages that a check has changed.
    for (const name of readdirSync(checked)) {
      rmSync(join(checked, name), { recursive: true, force: true });
    }
    copied(packages, checked);
    git(['read-tree', tree]);
    git(['checkout-index', '-a', '-f']);
  }

  /** Before and after in a git of their own, which is the session's to do with as it likes. */
  function commits(mine: string, tree: string): void {
    const commit = (of: string, subject: string, ...after: string[]) =>
      git(['commit-tree', `${of}^{tree}`, '-m', subject, ...after]).trim();
    const before = commit('base', 'The files as they were');
    const after = commit(tree, 'The change', '-p', before);
    git(['update-ref', 'refs/given/base', before]);
    git(['update-ref', 'refs/given/change', after]);
    const own = { tree: mine, dir: join(mine, '.git'), index: join(mine, '.git/index') };
    git(['init', '-q', '--template=', '-b', 'change'], own);
    const both = ['base', 'change'].map((name) => `refs/given/${name}:refs/heads/${name}`);
    git(
      ['fetch', '-q', '--no-tags', '--no-write-fetch-head', '--update-head-ok', base, ...both],
      own,
    );
    git(['read-tree', 'change'], own);
    git(['update-index', '-q', '--refresh'], { ...own, alsoOne: true });
    mkdirSync(join(mine, '.git/info'), { recursive: true });
    writeFileSync(join(mine, '.git/info/exclude'), `${PACKAGES}\n`);
  }

  return {
    /**
     * Keeps the files as they came, and gives git's name for all of them. Before the packages, and
     * before any code of theirs runs. Those of before, of a base that has moved, stay by their name.
     */
    keep(): string {
      // It is written last: without it the one before was cut, or there is none.
      if (!existsSync(join(base, 'refs/tags/base'))) {
        rmSync(base, { recursive: true, force: true });
        mkdirSync(base, { mode: 0o700 });
        git(['init', '-q', '--template=']);
      }
      // Of one that was killed while it wrote.
      rmSync(join(base, 'refs/tags/base.lock'), { force: true });
      git(['add', '-A', '-f']);
      const tree = git(['write-tree']).trim();
      git(['update-ref', 'refs/tags/base', tree]);
      return tree;
    },

    /** Puts `tree`, which was made on the files of `from`, on those that are kept now. */
    bring(from: string, tree: string): Brought {
      const commit = (of: string, ...after: string[]) =>
        git(['commit-tree', `${of}^{tree}`, '-m', 'x', ...after]).trim();
      const before = commit(from);
      const sides = ['base', tree].map((one) => commit(one, '-p', before));
      // With what was there before between the two sides.
      const merge = ['-c', 'merge.conflictStyle=diff3', 'merge-tree', '--write-tree'];
      const out = git([...merge, '-z', '--name-only', '--no-messages', ...sides], {
        alsoOne: true,
      });
      const [both = '', ...names] = split(out);
      // Git names too what a file was called before both have renamed it, which is nowhere now.
      const there = new Set(split(git(['ls-tree', '-r', '-z', '--name-only', both])));
      const conflicts = names.filter((name) => there.has(name));
      return { tree: both, files: filesOf('base', both), conflicts };
    },

    /** Keeps the packages, once they are there and before any code of theirs runs. */
    keepPackages(): void {
      rmSync(packages, { recursive: true, force: true });
      mkdirSync(packages, { mode: 0o700 });
      for (const name of packagesIn(checked)) copied(join(checked, name), join(packages, name));
      // What the repository itself has in such a folder is a file as the others.
      for (const name of split(git(['ls-tree', '-r', '-z', '--name-only', 'base']))) {
        if (name.split('/').includes(PACKAGES)) rmSync(join(packages, name), { force: true });
      }
    },

    /** What is different from one change to another. */
    between: filesOf,

    /** Makes the copy of the checks as `tree` is, with the packages as they were installed. */
    put,

    /** Gives the files as they came, or a change and its git, to a copy of Claude's own. */
    hand(mine: string, tree?: string): void {
      put(tree ?? 'base');
      rmSync(mine, { recursive: true, force: true });
      copied(checked, mine);
      if (tree !== undefined) commits(mine, tree);
    },

    /** The files as they came, and of a change these alone. */
    only(tree: string, names: readonly string[]): string {
      const wanted = new Set(names);
      git(['read-tree', 'base']);
      git(['update-index', '-z', '--force-remove', '--stdin'], { input: joined(names) });
      const entries = split(git(['ls-tree', '-r', '-z', tree])).filter((line) =>
        wanted.has(line.slice(line.indexOf('\t') + 1)),
      );
      git(['update-index', '-z', '--index-info'], { input: joined(entries) });
      return git(['write-tree']).trim();
    },

    /** What changed in Claude's copy. The files of `locked` are as they were there. */
    read(mine: string, locked?: string): ReadChange {
      git(['read-tree', 'base']);
      const known = split(git(['ls-files', '-z']));
      const isKnown = new Set(known);
      const news = namesIn(mine).filter((name) => !isKnown.has(name));
      const hidden = ignored(news);
      const add = ['update-index', '-z', '--add', '--remove', '--stdin'];
      const input = joined([...known, ...news.filter((name) => !hidden.has(name))]);
      git(add, { tree: mine, input });
      if (locked !== undefined) {
        const names = new Set(
          split(git(['diff-tree', '-r', '-z', '--no-renames', '--name-only', 'base', locked])),
        );
        const entries = split(git(['ls-tree', '-r', '-z', locked])).filter((line) =>
          names.has(line.slice(line.indexOf('\t') + 1)),
        );
        git(['update-index', '-z', '--index-info'], { input: joined(entries) });
      }
      const tree = git(['write-tree']).trim();
      return { tree, files: filesOf('base', tree) };
    },

    /**
     * Every object of git that is in one of the two and not in the other, as they are kept. Whoever
     * gets them can prove each by its own name, down from that of `tree`.
     */
    outgoing(tree: string): Told {
      const base = git(['rev-parse', 'base']).trim();
      const raw = ['diff-tree', '--raw', '-r', '-t', '-z', '--no-renames', '--no-abbrev'];
      const names = split(git([...raw, base, tree])).flatMap((line, at) =>
        at % 2 === 1 ? [] : line.split(' ').slice(2, 4),
      );
      const wanted = [...new Set([base, tree, ...names])].filter((name) => !/^0+$/.test(name));
      const input = wanted.map((name) => `${name}\n`).join('');
      const out = bytesOf(['cat-file', '--batch'], { input });
      const objects: Record<string, string> = {};
      for (let at = 0; at < out.length;) {
        const end = out.indexOf('\n', at);
        const [name = '', , size = ''] = out.toString('latin1', at, end).split(' ');
        const bytes = out.subarray(end + 1, end + 1 + Number(size));
        objects[name] = bytes.toString('base64');
        at = end + 1 + bytes.length + 1;
      }
      return { base, objects };
    },

    end(): void {
      rmSync(temp, { recursive: true, force: true });
    },
  };
}

/* v8 ignore start -- in the container: `container/issue.real.ts` proves it. */
if (import.meta.main) {
  const [, , what = '', one, two = ''] = process.argv;
  const copies = createCopies({
    ...{ base: '/work/base', packages: '/work/packages', checked: '/work/repository' },
  });
  const own = (...names: string[]) => execFileSync('chown', ['-Rh', 'node:node', ...names]);
  const mine = '/mine/repository';
  if (what === 'keep' && one === 'files') process.stdout.write(copies.keep());
  if (what === 'keep' && one === 'packages') copies.keepPackages();
  if (what === 'put') {
    copies.put(one ?? '');
    own('/work/repository');
  }
  if (what === 'read') process.stdout.write(JSON.stringify(copies.read(mine, one)));
  if (what === 'bring') process.stdout.write(JSON.stringify(copies.bring(one ?? '', two)));
  if (what === 'between') {
    process.stdout.write(JSON.stringify({ tree: two, files: copies.between(one ?? '', two) }));
  }
  if (what === 'outgoing') process.stdout.write(JSON.stringify(copies.outgoing(one ?? '')));
  if (what === 'only') {
    const names = JSON.parse(readFileSync(0, 'utf8')) as string[];
    process.stdout.write(copies.only(one ?? '', names));
  }
  if (what === 'hand') {
    for (const name of ['said', 'plan']) rmSync(`/mine/${name}`, { recursive: true, force: true });
    if (!existsSync('/mine')) throw new Error('No copy to fill');
    const given = JSON.parse(readFileSync(0, 'utf8')) as Given;
    copies.hand(mine, given.tree);
    mkdirSync('/mine/plan');
    for (const { name, text } of given.plan) writeFileSync(`/mine/plan/${name}`, text);
    own(mine, '/mine/plan', '/work/repository');
  }
  copies.end();
}
/* v8 ignore stop */
