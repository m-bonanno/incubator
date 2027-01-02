import type { Brought, Given } from '../container/copies.ts';
import type { ChangedFile, ReadChange, TrialStep } from '@monster-oven/core';
import { isTold, type Told } from './outgoing.ts';
import { createPrinted } from './printed.ts';
import { fields, flag, list, oneOf, text, type Shape } from './shapes.ts';
import { BoxFailure, type Wslc } from './wslc.ts';

/** How a command in a container ended. Without its own word for it nothing is supposed. */
export interface Held {
  readonly is: Extract<TrialStep['is'], 'green' | 'red' | 'too long' | 'stopped' | 'unclear'>;
  /** The end of what it printed. */
  readonly printed: string;
}

/**
 * The containers in which a repository's own checks run. Each of them sees one volume, that of its
 * trial, and ends with the signal or with the engine.
 */
export interface TrialBox {
  /** Puts the files of a repository in a new volume, with no network. */
  copy(
    trial: string,
    archive: Buffer,
    signal: AbortSignal,
  ): Promise<'copied' | 'no lockfile' | 'other packages' | 'not copied' | 'stopped'>;
  /** Downloads its packages. Only npm's own address is open, and no script of theirs runs. */
  packages(trial: string, signal: AbortSignal): Promise<Held>;
  /** Runs one of its scripts, with no network but the addresses of the container itself. */
  check(trial: string, name: string, signal: AbortSignal): Promise<Held>;
  /** The trials of which something is still there. */
  left(): Promise<readonly string[]>;
  /** Ends all that is of a trial, and deletes its files for good. */
  takeAway(trial: string): Promise<void>;
}

/**
 * The same, for an issue that Claude does: here the checks run, and here the files as GitHub gave
 * them are kept, where Claude does not come. Claude has another copy, in the volume of its session.
 */
export interface IssueBox extends TrialBox {
  /** Ends what runs of it. Its files stay. */
  end(issue: string): Promise<void>;
  /** Keeps the files as they came. Before any code of the repository runs. Gives their name. */
  keep(issue: string): Promise<string>;
  /** The same of the packages. */
  keepPackages(issue: string): Promise<void>;
  /**
   * Puts a change, made on the files that were kept with the name `from`, on those that are kept
   * now. Nothing that is there is lost: asked again it does the same.
   */
  bring(issue: string, from: string, tree: string): Promise<Brought>;
  /** Gives the files, the packages and the plan to the volume of a session. */
  hand(issue: string, session: string, given: Given): Promise<boolean>;
  /** The files as they came, and of a change these alone. */
  only(issue: string, tree: string, names: readonly string[]): Promise<string>;
  /** What is different in Claude's copy. The files that `locked` has changed are as they were there. */
  read(issue: string, session: string, locked?: string): Promise<ReadChange>;
  /** What is different from one change to another, both of them on the same files. */
  between(issue: string, from: string, to: string): Promise<readonly ChangedFile[]>;
  /** Makes the files of the checks as a change has them, and the packages as they were installed. */
  put(issue: string, tree: string): Promise<void>;
  /** What is in `tree`, which was checked, and not in the files as they came. It is to be proven. */
  outgoing(issue: string, tree: string): Promise<Told>;
}

const count = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0;
export const isTree = (value: unknown): value is string =>
  text(value) && /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(value);
const readChange = {
  tree: isTree,
  files: list(
    fields(
      { path: text, is: oneOf('new', 'changed', 'deleted') },
      { odd: flag, added: count, removed: count, lines: text, marked: flag },
    ),
  ),
};
export const isReadChange = fields(readChange) as Shape<ReadChange>;
const isBrought = fields({ ...readChange, conflicts: list(text) }) as Shape<Brought>;

const MINUTE = 60_000;
export const TRIAL_LIMITS = {
  copyMs: 5 * MINUTE,
  packagesMs: 10 * MINUTE,
  checkMs: 15 * MINUTE,
  /** From the end of its input to the end of a container. */
  endMs: 10_000,
};

const COPIED: Readonly<Record<number, 'copied' | 'no lockfile' | 'other packages'>> = {
  0: 'copied',
  3: 'no lockfile',
  4: 'other packages',
};

export function createTrialBox(options: {
  readonly wslc: Wslc;
  readonly image: string;
  readonly prefix: string;
  /** Each kind sees and takes away its own alone. */
  readonly kind?: 'trial' | 'issue';
  readonly limits?: typeof TRIAL_LIMITS;
}): IssueBox {
  const { wslc, image, prefix, kind = 'trial', limits = TRIAL_LIMITS } = options;
  const LABEL = `monster-oven.${kind}s`;
  const start = `${prefix}-${kind}-`;
  const nameOf = (trial: string) => `${start}${trial}`;
  const common = (trial: string) => [
    ...['run', '--pull', 'never', '--rm', '-i', '--name', nameOf(trial)],
    ...['-l', `${LABEL}=${prefix}`, '-l', `monster-oven.trial=${trial}`],
    ...['--memory', '4G', '--cpus', '2', '-v', `${nameOf(trial)}:/work`],
  ];
  const alone = ['--network', 'none', '--entrypoint', '/bin/sh', image];

  /** Its input stays open: with the end of it the container ends. */
  function held(
    args: readonly string[],
    { ms, signal, input }: { ms: number; signal: AbortSignal; input?: Buffer },
  ): Promise<Held & { readonly code: number | null }> {
    return new Promise((resolve, reject) => {
      const child = wslc.start(args);
      const printed = createPrinted();
      const said = createPrinted();
      let cut: 'too long' | 'stopped' | undefined;
      let force: NodeJS.Timeout | undefined;
      child.stdout?.on('data', printed.add);
      child.stderr?.on('data', said.add);

      const end = (why: typeof cut) => {
        cut ??= why;
        child.stdin?.destroy();
        force ??= setTimeout(() => child.kill('SIGKILL'), limits.endMs);
      };
      const onStop = () => {
        end('stopped');
      };
      const late = setTimeout(end, ms, 'too long');
      const over = () => {
        clearTimeout(late);
        clearTimeout(force);
        signal.removeEventListener('abort', onStop);
      };
      signal.addEventListener('abort', onStop);
      if (signal.aborted) onStop();

      child.on('error', () => {
        over();
        reject(new BoxFailure('not started'));
      });
      child.on('close', (code) => {
        over();
        const [, word] = /^ended (\d+)$/m.exec(said.end()) ?? [];
        const own = word === undefined ? 'unclear' : word === '0' ? 'green' : 'red';
        resolve({ is: cut ?? own, printed: printed.end(), code });
      });
      if (input) child.stdin?.end(input);
    });
  }

  async function command(args: readonly string[], ms: number, signal: AbortSignal): Promise<Held> {
    const { is, printed } = await held(args, { ms, signal });
    return { is, printed };
  }

  async function containers(): Promise<readonly string[]> {
    const all = await wslc.labels(`${LABEL}=${prefix}`);
    return all.flatMap((labels) => {
      const [, trial] = /(?:^|,)monster-oven\.trial=([0-9a-f-]+)(?:,|$)/.exec(labels) ?? [];
      return trial === undefined ? [] : [trial];
    });
  }
  const volumes = async () =>
    (await wslc.volumes())
      .filter((name) => name.startsWith(start))
      .map((name) => name.slice(start.length));

  const end = (trial: string) =>
    wslc.takeAway(
      ['remove', '--force', nameOf(trial)],
      async () => !(await containers()).includes(trial),
    );
  /** What the program itself does on the copies, as the one user who reaches all of them. */
  const asked = (issue: string, mounts: readonly string[], ...what: readonly string[]) => [
    ...[...common(issue), ...mounts, '--network', 'none', '--entrypoint', 'node', image],
    ...['/opt/monster-oven/copies.ts', ...what],
  ];
  const copies = (...what: Parameters<typeof asked>) =>
    wslc.must(asked(...what), undefined, limits.copyMs);

  return {
    async copy(trial, archive, signal) {
      const args = [...common(trial), ...alone, '/opt/monster-oven/copy.sh'];
      const { is, code } = await held(args, { ms: limits.copyMs, signal, input: archive });
      if (is === 'stopped') return 'stopped';
      return (is === 'too long' ? undefined : COPIED[code ?? -1]) ?? 'not copied';
    },
    packages: (trial, signal) =>
      command(
        [...common(trial), '--cap-add', 'NET_ADMIN', image, 'packages'],
        limits.packagesMs,
        signal,
      ),
    check: (trial, name, signal) =>
      command(
        [...common(trial), ...alone, '/opt/monster-oven/check.sh', name],
        limits.checkMs,
        signal,
      ),
    end,
    left: async () => [...new Set([...(await containers()), ...(await volumes())])],
    async takeAway(trial) {
      await end(trial);
      await wslc.takeAway(
        ['volume', 'remove', nameOf(trial)],
        async () => !(await volumes()).includes(trial),
      );
    },
    async keep(issue) {
      const said = await copies(issue, [], 'keep', 'files');
      if (!isTree(said)) throw new BoxFailure('unexpected');
      return said;
    },
    async keepPackages(issue) {
      await copies(issue, [], 'keep', 'packages');
    },
    async bring(issue, from, tree) {
      const said: unknown = JSON.parse(await copies(issue, [], 'bring', from, tree));
      if (!isBrought(said)) throw new BoxFailure('unexpected');
      return said;
    },
    async hand(issue, session, given) {
      const args = asked(issue, ['-v', `${prefix}-${session}:/mine`], 'hand');
      const input = Buffer.from(JSON.stringify(given));
      return (await wslc.run(args, input, limits.copyMs)).code === 0;
    },
    async only(issue, tree, names) {
      const input = Buffer.from(JSON.stringify(names));
      const said = await wslc.must(asked(issue, [], 'only', tree), input, limits.copyMs);
      if (!isTree(said)) throw new BoxFailure('unexpected');
      return said;
    },
    async read(issue, session, locked) {
      const mounts = ['-v', `${prefix}-${session}:/mine:ro`];
      const said: unknown = JSON.parse(
        await copies(issue, mounts, 'read', ...(locked === undefined ? [] : [locked])),
      );
      if (!isReadChange(said)) throw new BoxFailure('unexpected');
      return said;
    },
    async between(issue, from, to) {
      const said: unknown = JSON.parse(await copies(issue, [], 'between', from, to));
      if (!isReadChange(said)) throw new BoxFailure('unexpected');
      return said.files;
    },
    async put(issue, tree) {
      await copies(issue, [], 'put', tree);
    },
    async outgoing(issue, tree) {
      const told: unknown = JSON.parse(await copies(issue, [], 'outgoing', tree));
      if (!isTold(told)) throw new BoxFailure('unexpected');
      return told;
    },
  };
}
