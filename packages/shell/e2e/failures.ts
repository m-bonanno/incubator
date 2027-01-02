import { mkdir, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import type { ElectronApplication, Page } from 'playwright-core';
import { TestRunner } from 'vitest';

const ROOT = join(import.meta.dirname, '../../..');
/** What is left of a test that failed. In CI anybody can download it from the run. */
export const FAILURES = join(ROOT, 'test-failures');

const literally = (text: string) => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
const FOLDERS = 'home|Users|tmp|root|var|opt|usr|mnt|media|private|etc|proc|run|srv';
/** To the end of the line or of the quotes: a folder can have a space in its name. */
const PATH = [
  'file:',
  '\\b[A-Za-z]:[\\\\/]',
  '\\\\\\\\\\w',
  ...[homedir(), tmpdir(), ROOT].map(literally),
  `(?<![\\w:/.-])/(?:${FOLDERS})/`,
]
  .map((start) => `${start}[^"'<>\\n]*`)
  .join('|');

export const withoutPaths = (text: string): string =>
  text.replace(new RegExp(PATH, 'g'), '<a path>');

/** Some pages say where a file is, and a picture of them would say it too. */
const hidePaths = (page: Page) =>
  page.evaluate((path) => {
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const { currentNode: text } = texts;
      const said = text.nodeValue ?? '';
      const hidden = said.replace(new RegExp(path, 'g'), '<a path>');
      if (hidden !== said) text.nodeValue = hidden;
    }
  }, PATH);

interface Watched {
  readonly electron: ElectronApplication;
  /** What its pages logged. Not what the app itself did: that is about this computer. */
  readonly logged: string[];
  /** What it asked its stand-ins for, and when: where the time went when a test waited in vain. */
  readonly asked: () => Promise<readonly string[]>;
}
const watched: Watched[] = [];

/** Of an app with made-up data: what it shows can be seen by anybody. */
export function watch(
  electron: ElectronApplication,
  asked: Watched['asked'] = () => Promise.resolve([]),
): Watched {
  const logged: string[] = [];
  electron.context().on('console', (one) => logged.push(`${one.type()}: ${one.text()}`));
  electron.context().on('weberror', (one) => logged.push(`not caught: ${String(one.error())}`));
  const app = { electron, logged, asked };
  watched.push(app);
  return app;
}

async function pictureOf(page: Page | undefined): Promise<Buffer> {
  if (!page) throw new Error('No window');
  await hidePaths(page);
  return page.screenshot();
}

export async function keep({ electron, logged, asked }: Watched, to: string): Promise<void> {
  const lines = [...logged, ...(await asked()), `${new Date().toISOString()} the test failed`];
  // A page that is stuck never answers, and its processes have still to be ended.
  const picture = await Promise.race([
    pictureOf(electron.windows()[0]).catch(() => undefined),
    wait(10_000, undefined, { ref: false }),
  ]);
  if (picture) await writeFile(`${to}.png`, picture);
  else lines.push('There is no picture: the window was closed, or did not answer.');
  await writeFile(`${to}.log`, `${lines.map(withoutPaths).join('\n')}\n`);
}

/** The next test has apps of its own. */
export function forget(): void {
  watched.length = 0;
}

/** Before the apps of a test are ended: a picture of each window and what its page logged. */
export async function keepFailure(): Promise<void> {
  // None after a whole file, where there is no test any more.
  const test = TestRunner.getCurrentTest();
  if (test?.result?.state !== 'fail') return;
  const name = `${basename(test.file.name, '.e2e.test.ts')} ${test.name}`
    .replace(/\W+/g, '-')
    .slice(0, 100);
  await mkdir(FAILURES, { recursive: true });
  await Promise.all(
    watched.map((app, at) => keep(app, join(FAILURES, `${name}-${String(at + 1)}`))),
  );
}
