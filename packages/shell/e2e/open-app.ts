import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron, type ElectronApplication, type Page } from 'playwright-core';
import { endThem, processTree } from './processes.ts';

export const SHELL = join(import.meta.dirname, '..');
const FIXTURES = join(import.meta.dirname, 'fixtures');

/** In Node, the package is the path of its program. */
export function electronPath(): string {
  return createRequire(import.meta.url)('electron') as string;
}

type Tree = Awaited<ReturnType<typeof processTree>>;

const cleanUps: (() => Promise<void>)[] = [];

/** Ends what a test left, by process id, and removes its folders. */
export async function cleanUp(): Promise<void> {
  for (const clean of cleanUps.splice(0).reverse()) await clean();
}

export async function newFolder(): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'monster-oven-app-'));
  cleanUps.push(() =>
    rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }),
  );
  return folder;
}

function collect(child: ChildProcess): () => string {
  let log = '';
  for (const output of [child.stdout, child.stderr]) {
    output?.on('data', (part: Buffer) => (log += part.toString()));
  }
  return () => log;
}

export interface Command {
  readonly log: () => string;
  readonly exit: Promise<number | null>;
}

/** Starts a program as a person would, with nothing between it and the test. */
export function runCommand(
  program: string,
  args: readonly string[],
  options: {
    readonly env?: Record<string, string>;
    readonly cwd?: string;
    readonly shell?: boolean;
  } = {},
): Command {
  const child = spawn(program, args, { ...options, env: { ...process.env, ...options.env } });
  const exit = once(child, 'exit').then(([code]) => code as number | null);
  cleanUps.push(async () => {
    if (child.pid !== undefined && child.exitCode === null)
      await endThem(await processTree(child.pid));
  });
  return { log: collect(child), exit };
}

export interface OpenedApp {
  readonly electron: ElectronApplication;
  readonly userData: string;
  readonly log: () => string;
  readonly pid: number;
  readonly page: () => Promise<Page>;
  readonly enginePid: () => Promise<number | undefined>;
  readonly processTree: () => Promise<Tree>;
  readonly closeWindow: () => Promise<void>;
}

/** The real app, or the same app with an engine of `fixtures/`. */
export async function openApp(
  options: { readonly engine?: string; readonly env?: Record<string, string> } = {},
): Promise<OpenedApp> {
  const userData = await newFolder();
  const electron = await _electron.launch({
    args: [options.engine === undefined ? SHELL : FIXTURES, `--user-data-dir=${userData}`],
    env: {
      ...(process.env as Record<string, string>),
      ...options.env,
      ...(options.engine === undefined ? {} : { TEST_ENGINE: options.engine }),
    },
    // No `executablePath`: with it Playwright does not hold the app until the log is followed.
    // Without this Playwright turns the sandbox off on Linux.
    chromiumSandbox: true,
    // Without this Playwright forces the light theme.
    colorScheme: null,
  });
  const log = collect(electron.process());
  // Not electron.process().pid, which on Windows is that of a shell.
  const pid = await electron.evaluate(() => process.pid);
  const known: Tree = [];
  const tree = async () => {
    const now = await processTree(pid);
    known.push(...now);
    return now;
  };
  cleanUps.push(async () => {
    await tree();
    await endThem(known);
  });

  return {
    electron,
    userData,
    log,
    pid,
    page: () => electron.firstWindow(),
    enginePid: () =>
      electron.evaluate(
        ({ app }) => app.getAppMetrics().find(({ name }) => name === 'Monster Oven engine')?.pid,
      ),
    processTree: tree,
    closeWindow: async () => {
      // The answer can be lost: the app may end before it is sent.
      await electron
        .evaluate(({ BrowserWindow }) => {
          BrowserWindow.getAllWindows()[0]?.close();
        })
        .catch(() => undefined);
    },
  };
}
