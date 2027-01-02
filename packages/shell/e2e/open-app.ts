import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { delimiter, join } from 'node:path';
import { _electron, type ElectronApplication, type Page } from 'playwright-core';
import { forget, keepFailure, watch } from './failures.ts';
import { endThem, processTree } from './processes.ts';
import { prepareStandIn, whenAsked, type Scenario, type StandIn } from './stand-in/make.ts';

export const SHELL = join(import.meta.dirname, '..');
const FIXTURES = join(import.meta.dirname, 'fixtures');

/** In Node, the package is the path of its program. */
export function electronPath(): string {
  return createRequire(import.meta.url)('electron') as string;
}

type Tree = Awaited<ReturnType<typeof processTree>>;

const cleanUps: (() => Promise<void>)[] = [];

/** Ends what a test left, by process id, once what shows its failure is kept. */
export async function cleanUp(): Promise<void> {
  await keepFailure().catch((error: unknown) => {
    console.error(error);
  });
  forget();
  for (const clean of cleanUps.splice(0).reverse()) await clean();
}

/** In the folder of the whole run, which global-setup.ts makes and removes. */
export function newFolder(): Promise<string> {
  return mkdtemp(join(process.env.APP_TESTS_FOLDER ?? '', 'test-'));
}

function collect(child: ChildProcess): () => string {
  let log = '';
  for (const output of [child.stdout, child.stderr]) {
    output?.on('data', (part: Buffer) => (log += part.toString()));
  }
  return () => log;
}

export interface Command {
  readonly pid: number;
  readonly log: () => string;
  readonly exit: Promise<number | null>;
}

/**
 * Starts a program as a person would, with nothing between it and the test. But for `gh` and `wslc`,
 * which are the stand-ins: no test may touch the person's own containers, and with the real `wslc`
 * GitHub's Windows stood still, with no log (issue 105).
 */
export function runCommand(
  program: string,
  args: readonly string[],
  options: {
    readonly env?: Record<string, string>;
    readonly cwd?: string;
    readonly shell?: boolean;
    /** What the program reads as its own name, and the rest as it is: for an installer of Windows. */
    readonly argv0?: string;
    readonly windowsVerbatimArguments?: boolean;
  } = {},
): Command {
  const path = [process.env.APP_TESTS_PATH_WITH_GH, process.env.PATH].join(delimiter);
  const child = spawn(program, args, {
    ...options,
    env: environment({ PATH: path, ...options.env }),
  });
  const exit = once(child, 'exit').then(([code]) => code as number | null);
  cleanUps.push(async () => {
    if (child.pid !== undefined && child.exitCode === null)
      await endThem(await processTree(child.pid));
  });
  return { pid: child.pid ?? 0, log: collect(child), exit };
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
  /** What was asked of the stand-in, and how to change what it says. */
  readonly github: StandIn;
}

/** As in the window's first size, with the sidebar, and in its narrowest one, without it. */
export const WIDE = { width: 1184, height: 760 };
export const NARROW = { width: 464, height: 560 };

/** The page at a size of its own: a window is never larger than its screen, which can be small. */
export async function pageOf(app: OpenedApp, size = WIDE): Promise<Page> {
  const page = await app.page();
  // On a menu that still moves Playwright scrolls to try again, and the scroll closes the menu.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(size);
  return page;
}

/** On Windows a variable has one value whatever its case, and `Path` would stay beside `PATH`. */
function environment(changes: Readonly<Record<string, string>>): Record<string, string> {
  const same = (name: string) => (process.platform === 'win32' ? name.toUpperCase() : name);
  const changed = new Set(Object.keys(changes).map(same));
  const kept = Object.entries(process.env).filter(([name]) => !changed.has(same(name)));
  return { ...(Object.fromEntries(kept) as Record<string, string>), ...changes };
}

/**
 * The real app, or the same app with an engine of `fixtures/`. Its `gh` is a stand-in that says
 * what `github` holds, or none at all: only `github: 'real'` uses the sign-in of who runs the tests.
 * It speaks Italian, whose words the owner approved, unless it is asked otherwise.
 */
export async function openApp(
  options: {
    readonly engine?: string;
    readonly env?: Record<string, string>;
    readonly github?: Scenario | 'real';
    readonly cwd?: string;
    /** What a new person has chosen: none is as the app starts. */
    readonly language?: 'it' | 'none';
    /** The data of an app that was open before. */
    readonly userData?: string;
    /** The program of an app that was installed, in place of the one of this checkout. */
    readonly installed?: string;
    /** The GitHub of an app that was open before, with the issues that were created on it. */
    readonly standIn?: string;
  } = {},
): Promise<OpenedApp> {
  const userData = options.userData ?? (await newFolder());
  if (options.userData === undefined && options.language !== 'none')
    await writeFile(join(userData, 'settings.json'), JSON.stringify({ language: 'it' }));
  const scenario = typeof options.github === 'object' ? options.github : undefined;
  const github = await prepareStandIn(
    options.standIn ?? (await newFolder()),
    userData,
    scenario ?? {},
  );
  const path = process.env[scenario ? 'APP_TESTS_PATH_WITH_GH' : 'APP_TESTS_PATH_WITHOUT_GH'] ?? '';
  const electron = await _electron.launch({
    args: [
      ...(options.installed === undefined ? [options.engine === undefined ? SHELL : FIXTURES] : []),
      `--user-data-dir=${userData}`,
    ],
    env: environment({
      ...(options.github === 'real' ? {} : { PATH: path }),
      ...options.env,
      ...(options.engine === undefined ? {} : { TEST_ENGINE: options.engine }),
    }),
    ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
    // Only for an installed app: with it Playwright does not hold the app until the log is followed.
    ...(options.installed === undefined ? {} : { executablePath: options.installed }),
    // Without this Playwright turns the sandbox off on Linux.
    chromiumSandbox: true,
    // Without this Playwright forces the light theme.
    colorScheme: null,
  });
  const log = collect(electron.process());
  if (options.github !== 'real') watch(electron, () => whenAsked(userData));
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
    github,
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
