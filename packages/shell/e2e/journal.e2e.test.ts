import { execFile } from 'node:child_process';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import type { Said } from '@monster-oven/core';
import type { Page } from 'playwright-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { at, begin, id, yes } from '../../engine/src/fixtures/entries.ts';
import type { Acting } from '../../engine/src/fixtures/made-up-act.ts';
import { openWorld, type World } from '../../engine/src/fixtures/world.ts';
import { seal } from '../../engine/src/journal-file.ts';
import { takeLead } from '../../engine/src/lead.ts';
import { filesWith } from './files.ts';
import { cleanUp, newFolder, openApp, pageOf, type OpenedApp } from './open-app.ts';
import { killAtOnce, leftAfter } from './processes.ts';

const FIRST = 'Aggiungi il primo repository';
const QUIET = 400;
const DECISION = id(1);
/** The owner said yes before: one act is owed. */
const YES = `${seal(at(yes(1)))}\n`;

let userData: string;
let world: World;

beforeEach(async () => {
  userData = await dataWith(YES);
  world = await openWorld();
});
afterEach(async () => {
  await cleanUp();
  await world.close();
});

const journalIn = (folder: string) => join(folder, 'journal.jsonl');
const poll = <T>(value: () => T) => expect.poll(value, { timeout: 15_000 });
const notice = (page: Page) => page.getByRole('alert');
const press = (page: Page, name: string) =>
  notice(page).getByRole('button', { name, exact: true }).press('Enter');
const journalFiles = async (folder: string) =>
  (await readdir(folder)).filter((name) => name.startsWith('journal'));

async function dataWith(journal: string): Promise<string> {
  const folder = await newFolder();
  await writeFile(join(folder, 'settings.json'), '{"language":"it"}');
  await writeFile(journalIn(folder), journal);
  return folder;
}

async function entriesIn(folder: string): Promise<string[]> {
  const lines = (await readFile(journalIn(folder), 'latin1')).trimEnd().split('\n');
  return lines.map((line) => (JSON.parse(line) as Said).entry);
}

/** Its variables are a closed list, so a program is written for each. */
async function actingEngine(options: Partial<Acting> = {}): Promise<string> {
  const program = join(await newFolder(), 'engine.mjs');
  const fixture = pathToFileURL(join(import.meta.dirname, 'fixtures/acting-engine.ts')).href;
  const given = JSON.stringify({ url: world.url, quietMs: QUIET, ...options });
  await writeFile(
    program,
    `import { startActingEngine } from ${JSON.stringify(fixture)};\nawait startActingEngine(${given});\n`,
  );
  return program;
}

/** A repository with a change that is not saved, a new file, and a branch that was not pushed. */
async function unsavedWork() {
  const folder = await newFolder();
  const git = async (...args: string[]) => {
    const who = ['-c', 'user.name=made-up', '-c', 'user.email=made-up@example.com'];
    return (await promisify(execFile)('git', [...who, ...args], { cwd: folder })).stdout;
  };
  await git('init', '--quiet', '--initial-branch=main');
  await writeFile(join(folder, 'work.txt'), 'saved\n');
  await git('add', '.');
  await git('commit', '--quiet', '--no-gpg-sign', '--message=made up');
  await git('switch', '--quiet', '--create', 'not-pushed');
  await git('commit', '--quiet', '--no-gpg-sign', '--allow-empty', '--message=made up');
  await writeFile(join(folder, 'work.txt'), 'not saved\n');
  await writeFile(join(folder, 'new.txt'), 'new\n');
  const now = async () => [
    await git('status', '--porcelain', '--branch'),
    await git('for-each-ref'),
    await git('diff'),
    await readFile(join(folder, 'new.txt'), 'utf8'),
  ];
  return { folder, now };
}

describe('the real app, killed and started again', () => {
  /** Kills it all once the step is reached, and says what the journal holds then. */
  async function killedAt(
    stop: Acting['stop'],
    reached: (app: OpenedApp) => Promise<void>,
    options: { readonly folder?: string; readonly cwd?: string } = {},
  ): Promise<string[]> {
    const { folder = userData, cwd } = options;
    const engine = await actingEngine(stop === undefined ? {} : { stop });
    const app = await openApp({ engine, userData: folder, ...(cwd === undefined ? {} : { cwd }) });
    await reached(app);
    const enginePid = await app.enginePid();
    if (enginePid === undefined) throw new Error('No engine');
    await killAtOnce([app.pid, enginePid]);
    return entriesIn(folder);
  }
  const stopped = (app: OpenedApp) => poll(app.log).toContain('The engine said: stopped');
  const nothingLeft = async (app: OpenedApp) => {
    await poll(app.log).toContain('The engine said: usable');
    await wait(QUIET + 300);
  };

  it('at each step of an act, does it once, and leaves work not saved as it was', async () => {
    const work = await unsavedWork();
    const before = await work.now();
    expect(before[0]).toContain('?? new.txt');
    const cwd = work.folder;

    // Before the beginning is written.
    expect(await killedAt('begin', stopped, { cwd })).toEqual(['decision']);
    // After it, before the act.
    expect(await killedAt('do', stopped, { cwd })).toEqual(['decision', 'begin']);
    expect(world.count(DECISION)).toBe(0);
    // During the act: it happens, and the engine never hears of it.
    world.answers = 'never';
    const during = await killedAt(undefined, () => poll(() => world.count(DECISION)).toBe(1), {
      cwd,
    });
    expect(during).toEqual(['decision', 'begin', 'end', 'begin']);
    const journal = await readFile(journalIn(userData), 'latin1');
    world.answers = 'at once';
    // After the act, before its end is written.
    expect(await killedAt('end', stopped, { cwd })).toEqual(during);
    // After its end.
    const ended = await killedAt(undefined, (app) => poll(app.log).toContain('said: end'), { cwd });
    expect(ended).toEqual([...during, 'end']);
    expect(await killedAt(undefined, nothingLeft, { cwd })).toEqual(ended);

    expect(world.count(DECISION)).toBe(1);
    expect(await journalFiles(userData)).toEqual(['journal.jsonl']);
    expect(await work.now()).toEqual(before);

    // The control, from the third kill: with a world that tells a lie the act is done again.
    world.lies = true;
    const folder = await dataWith(journal);
    const twice = await killedAt(
      undefined,
      (app) => poll(() => app.log().match(/said: end/g)?.length).toBe(2),
      { folder },
    );
    expect(twice).toEqual([...during, 'end', 'begin', 'end']);
    expect(world.count(DECISION)).toBe(2);
  });
});

describe('a journal that cannot be used', () => {
  it('is said by the page already open, above what it shows, until it can be used', async () => {
    await rm(journalIn(userData));
    await mkdir(journalIn(userData));
    const lead = await takeLead(userData);
    const app = await openApp({ userData });
    const page = await pageOf(app);
    const says = (words: string) => notice(page).getByText(words).waitFor({ timeout: 10_000 });

    await says('Un altro motore di Monster Oven sta ancora usando il diario.');
    expect(await notice(page).getByRole('button').count()).toBe(0);
    await page.getByRole('heading', { name: FIRST }).waitFor();

    await lead?.release();
    await says('Il diario non si può aprire o scrivere.');

    await rm(journalIn(userData), { recursive: true });
    await writeFile(journalIn(userData), 'made up\n');
    await press(page, 'Riprova');
    await says('Il diario è rovinato e non si legge.');

    await press(page, 'Metti da parte');
    await notice(page).waitFor({ state: 'detached' });
    await page.getByRole('heading', { name: FIRST }).waitFor();
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe(
      'Aggiungi un repository',
    );
    const [kept = '', ...others] = await journalFiles(userData);
    expect([kept, others]).toEqual([expect.stringMatching(/^journal-damaged-/), []]);
    expect(await readFile(join(userData, kept), 'utf8')).toBe('made up\n');
  });

  it('is of a newer version when it holds a made-up act: the app that opens has none', async () => {
    const journal = `${seal(at(begin(1)))}\n`;
    await writeFile(journalIn(userData), journal);
    const page = await pageOf(await openApp({ userData }));
    await notice(page).getByText('una versione più nuova di Monster Oven').waitFor();
    expect(await notice(page).getByRole('button').count()).toBe(0);
    expect(await readFile(journalIn(userData), 'utf8')).toBe(journal);
  });

  it('is said when the disk fills up during an act, and no word of an error is kept', async () => {
    const words = 'Made-up words of an error';
    const full = join(await newFolder(), 'full');
    world.answers = 'late';
    const engine = await actingEngine({ broken: { words, while: full } });
    const app = await openApp({ engine, userData });
    const page = await pageOf(app);
    await page.getByRole('heading', { name: FIRST }).waitFor();
    await poll(world.owes).toBe(1);
    expect(await notice(page).count()).toBe(0);

    await writeFile(full, '');
    world.answers = 'at once';
    world.doLate();
    await notice(page).getByText('Controlla che il disco non sia pieno').waitFor();
    expect(await entriesIn(userData)).toEqual(['decision', 'begin']);
    await rm(full);
    await press(page, 'Riprova');
    await notice(page).waitFor({ state: 'detached' });
    await poll(() => app.log()).toContain('said: end');
    expect(await entriesIn(userData)).toEqual(['decision', 'begin', 'end']);
    expect(world.count(DECISION)).toBe(1);

    const act = /"act":"([^"]+)"/.exec(await readFile(journalIn(userData), 'latin1'))?.[1] ?? '';
    const state = await page.evaluate(async () => (await fetch('/api/state')).text());
    expect(JSON.parse(state)).toEqual({
      ...{
        repositories: [],
        next: [],
        changedIssues: [],
        runs: [],
        merges: [],
        toSolve: [],
        journal: 'usable',
        ideas: [],
        environment: 'not known',
      },
    });
    const tree = await app.processTree();
    await app.closeWindow();
    expect(await leftAfter(tree)).toEqual([]);
    // Two errors: that of the act, and that of the disk.
    expect(app.log().match(/failed with 25 characters/g)?.length).toBeGreaterThanOrEqual(2);
    expect(await filesWith(userData, act)).toEqual(['journal.jsonl']);
    expect(app.log()).not.toContain(act);
    for (const text of [words, 'made-up', full])
      expect([await filesWith(userData, text), app.log().includes(text)]).toEqual([[], false]);
    expect(app.log()).not.toContain(userData);
  });
});
