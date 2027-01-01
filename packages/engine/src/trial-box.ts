import type { TrialStep } from '@monster-oven/core';
import { createPrinted } from './printed.ts';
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
  readonly limits?: typeof TRIAL_LIMITS;
}): TrialBox {
  const { wslc, image, prefix, limits = TRIAL_LIMITS } = options;
  const LABEL = 'monster-oven.trials';
  const start = `${prefix}-trial-`;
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
    left: async () => [...new Set([...(await containers()), ...(await volumes())])],
    async takeAway(trial) {
      const name = nameOf(trial);
      await wslc.takeAway(
        ['remove', '--force', name],
        async () => !(await containers()).includes(trial),
      );
      await wslc.takeAway(
        ['volume', 'remove', name],
        async () => !(await volumes()).includes(trial),
      );
    },
  };
}
