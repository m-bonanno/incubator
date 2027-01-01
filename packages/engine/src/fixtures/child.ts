import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';

// For every test of a file that starts processes: on a computer that is busy each start takes seconds.
vi.setConfig({ testTimeout: 60_000 });

export interface Child {
  readonly pid: number;
  /** Every line said until now. */
  readonly lines: readonly string[];
  /** Resolves when it has said a line that fits, also one said before. */
  readonly said: (fits: (line: string) => boolean) => Promise<string>;
  readonly runs: () => boolean;
  readonly kill: () => Promise<void>;
}

const started = new Set<Child>();

/** One of the programs of this folder, as a real process. */
export function startChild(program: string, ...args: readonly string[]): Child {
  const file = fileURLToPath(new URL(program, import.meta.url));
  const child = spawn(process.execPath, [file, ...args], {
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  });
  const ended = once(child, 'exit');
  const lines: string[] = [];
  const waiting = new Set<() => void>();
  let rest = '';
  child.stdout.setEncoding('utf8').on('data', (part: string) => {
    const parts = (rest + part).split('\n');
    rest = parts.pop() ?? '';
    lines.push(...parts);
    for (const look of [...waiting]) look();
  });
  const runs = () => child.exitCode === null && child.signalCode === null;

  const one: Child = {
    pid: child.pid ?? 0,
    lines,
    runs,
    said: (fits) =>
      new Promise((resolve, reject) => {
        const look = () => {
          const line = lines.find(fits);
          if (line === undefined) return;
          waiting.delete(look);
          resolve(line);
        };
        waiting.add(look);
        look();
        void ended.then(() => {
          reject(new Error(`${program} ended after: ${lines.slice(-5).join(', ')}`));
        });
      }),
    kill: async () => {
      if (runs()) child.kill('SIGKILL');
      await ended;
      started.delete(one);
    },
  };
  started.add(one);
  return one;
}

export async function killChildren(): Promise<void> {
  await Promise.all([...started].map((child) => child.kill()));
}
