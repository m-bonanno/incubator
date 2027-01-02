import { spawn, type ChildProcess } from 'node:child_process';

export class BoxFailure extends Error {}

export interface Ran {
  readonly code: number | null;
  readonly out: string;
  readonly err: string;
}

export interface Wslc {
  start(args: readonly string[]): ChildProcess;
  /** It always answers, or throws. What `wslc` says can hold a path: it never reaches the log. */
  run(args: readonly string[], input?: Buffer, limitMs?: number): Promise<Ran>;
  /** What it says, or a failure when it did not do it. */
  must(args: readonly string[], input?: Buffer, limitMs?: number): Promise<string>;
  /** The labels of each container that has this one, also of those that have ended. */
  labels(label: string): Promise<readonly string[]>;
  /** Also the anonymous ones of other programs. */
  volumes(): Promise<readonly string[]>;
  /** Taking away what is not there is no failure: it is asked for what is there instead. */
  takeAway(args: readonly string[], isGone: () => Promise<boolean>): Promise<void>;
  /** Ends all that it started. `last` goes on by itself. */
  close(last?: readonly string[]): void;
}

/** `wslc` speaks UTF-16 when it is not in a window. */
export const words = (parts: readonly Buffer[]) =>
  Buffer.concat(parts).toString().replaceAll('\0', '');

export const jsonLines = <T>(out: string) =>
  out.split(/\r?\n/).flatMap((line) => (line.startsWith('{') ? [JSON.parse(line) as T] : []));

/** The one place that starts `wslc`, but for the window of the sign-in. */
export function createWslc(options: {
  readonly env: Readonly<Record<string, string>>;
  readonly cwd: string;
  readonly program: string;
  readonly timeoutMs: number;
}): Wslc {
  const { env, cwd, program, timeoutMs } = options;
  const running = new Set<ChildProcess>();
  let closed = false;

  function start(args: readonly string[]): ChildProcess {
    if (closed) throw new BoxFailure('closed');
    const child = spawn(program, args, { env, cwd, windowsHide: true });
    running.add(child);
    child.on('close', () => running.delete(child));
    child.on('error', () => running.delete(child));
    // It can end before it has read all: its exit says why.
    child.stdin.on('error', () => undefined);
    return child;
  }

  function run(args: readonly string[], input?: Buffer, limitMs = timeoutMs): Promise<Ran> {
    return new Promise((resolve, reject) => {
      const child = start(args);
      const out: Buffer[] = [];
      const err: Buffer[] = [];
      child.stdout?.on('data', (part: Buffer) => out.push(part));
      child.stderr?.on('data', (part: Buffer) => err.push(part));
      const late = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new BoxFailure('no answer'));
      }, limitMs);
      child.on('error', () => {
        clearTimeout(late);
        reject(new BoxFailure('not started'));
      });
      child.on('close', (code) => {
        clearTimeout(late);
        resolve({ code, out: words(out), err: words(err) });
      });
      child.stdin?.end(input);
    });
  }

  async function must(args: readonly string[], input?: Buffer, limitMs?: number): Promise<string> {
    const { code, out } = await run(args, input, limitMs);
    if (code !== 0) throw new BoxFailure('refused');
    return out;
  }

  return {
    start,
    run,
    must,
    async labels(label) {
      const out = await must([
        ...['list', '--all', '--no-trunc', '--format', 'json'],
        ...['--filter', `label=${label}`],
      ]);
      return jsonLines<{ Labels?: string }>(out).map(({ Labels = '' }) => Labels);
    },
    async volumes() {
      const out = await must(['volume', 'list', '--format', 'json']);
      return jsonLines<{ Name?: string }>(out).map(({ Name = '' }) => Name);
    },
    async takeAway(args, isGone) {
      const { code } = await run(args);
      if (code !== 0 && !(await isGone())) throw new BoxFailure('refused');
    },
    close(last) {
      closed = true;
      // With nobody at the other end each container ends by itself.
      for (const child of running) child.kill('SIGKILL');
      if (!last) return;
      spawn(program, last, { env, cwd, windowsHide: true, detached: true, stdio: 'ignore' })
        .on('error', () => undefined)
        .unref();
    },
  };
}
