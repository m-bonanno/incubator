import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanUp, newFolder, openApp, pageOf, runCommand, SHELL } from './open-app.ts';
import { leftAfter } from './processes.ts';

const ROOT = join(SHELL, '../..');
/** Never the real name: with it the tests would replace the app of who runs them. */
const NAME = 'Monster Oven Try';
const FIRST = '1.0.0-beta.1';
const SECOND = '1.0.0-beta.2';

const env = (name: string) => process.env[name] ?? '';
const SHORTCUT = join(env('APPDATA'), `Microsoft/Windows/Start Menu/Programs/${NAME}.lnk`);
const LEFT_BY_THE_INSTALLER = join(env('LOCALAPPDATA'), 'monster-oven-try-updater');

/** What Windows lists among its installed apps. */
async function isListed(): Promise<boolean> {
  const key = String.raw`HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall`;
  return promisify(execFile)('reg', ['query', key, '/s', '/d', '/f', NAME]).then(
    () => true,
    () => false,
  );
}

let installers: string;
const toClean: string[] = [];

/** `/D=` is the last, and without quotes whatever it holds: so NSIS wants it. */
const run = (program: string, ...args: string[]) =>
  runCommand(program, args, { argv0: `"${program}"`, windowsVerbatimArguments: true }).exit;
const install = (version: string, folder: string) =>
  run(join(installers, `monster-oven-try-${version}.exe`), '/S', `/D=${folder}`);
const programOf = (folder: string) => join(folder, `${NAME}.exe`);

/**
 * It goes on by itself, from a copy, after the program that was started has ended. That copy gives up
 * when Windows still holds the app: so it is asked again, until nothing is left.
 */
async function takeOff(folder: string): Promise<void> {
  const uninstaller = join(folder, `Uninstall ${NAME}.exe`);
  const isGone = async () => !existsSync(folder) && !(await isListed());
  await expect
    .poll(
      async () => {
        if (existsSync(uninstaller)) await run(uninstaller, '/S');
        return isGone();
      },
      { timeout: 120_000, interval: 8_000 },
    )
    .toBe(true);
}

/** Another sum of these files is another environment, which the person has to prepare again. */
async function expectTheFilesOfTheContainer(folder: string): Promise<void> {
  const here = join(ROOT, 'packages/engine/container');
  const there = join(folder, 'resources/app/shell/container');
  const names = (await readdir(here)).filter((name) => !/\.(?:test|real)\.ts$/.test(name));
  expect(names).toContain('Containerfile');
  expect((await readdir(there)).sort()).toEqual(names.sort());
  for (const name of names) {
    const same = (await readFile(join(there, name))).equals(await readFile(join(here, name)));
    expect(same, name).toBe(true);
  }
}

const open = (folder: string, userData?: string) =>
  openApp({ installed: programOf(folder), ...(userData === undefined ? {} : { userData }) });
type Opened = Awaited<ReturnType<typeof open>>;

async function close(app: Opened): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree)).toEqual([]);
}

async function expectVersion(app: Opened, version: string): Promise<void> {
  const page = await pageOf(app);
  await page.getByRole('heading', { level: 1, name: 'Aggiungi il primo repository' }).waitFor();
  await page.getByText(`Versione ${version}`, { exact: true }).waitFor();
}

/** A name that a person could have, in the folder of their programs. */
async function newPlace(): Promise<string> {
  const folder = join(await newFolder(), "Anna D'Arco è qui");
  toClean.push(folder);
  return folder;
}

describe.runIf(process.platform === 'win32')('the installed app', () => {
  beforeAll(async () => {
    installers = await newFolder();
    const script = join(ROOT, 'scripts/make-installer.mjs');
    const make = (version: string) =>
      runCommand(process.execPath, [
        ...[script, '--name', NAME, '--version', version, '--out', installers, '--quick'],
      ]);
    const all = [FIRST, SECOND].map(make);
    for (const made of all) expect(await made.exit, made.log()).toBe(0);
  });

  afterEach(async () => {
    await cleanUp();
    for (const folder of toClean.splice(0)) if (existsSync(folder)) await takeOff(folder);
  });

  it('opens, goes to another version, and goes away without the data of the person', async () => {
    const place = await newPlace();
    expect(await install(FIRST, place)).toBe(0);
    expect(existsSync(SHORTCUT)).toBe(true);
    expect(await isListed()).toBe(true);
    expect(existsSync(LEFT_BY_THE_INSTALLER)).toBe(false);

    await expectTheFilesOfTheContainer(place);

    const first = await open(place);
    await expectVersion(first, FIRST);
    expect(await first.electron.evaluate(({ app }) => app.getName())).toBe(NAME);
    const { userData } = first;
    const kept = join(userData, 'made-up-work.json');
    await writeFile(kept, 'made up');
    await close(first);

    // As a person who presses Retry: Windows can hold a program for some time after its end.
    await expect.poll(() => install(SECOND, place), { timeout: 120_000 }).toBe(0);
    const second = await open(place, userData);
    await expectVersion(second, SECOND);
    await close(second);
    expect(await readFile(kept, 'utf8')).toBe('made up');

    await takeOff(place);
    expect(existsSync(SHORTCUT)).toBe(false);
    expect(existsSync(LEFT_BY_THE_INSTALLER)).toBe(false);
    expect(await readFile(kept, 'utf8')).toBe('made up');
  });

  it('is never closed by an installer, nor by its own removal', async () => {
    const place = await newPlace();
    expect(await install(FIRST, place)).toBe(0);
    const app = await open(place);
    await expectVersion(app, FIRST);

    expect(await install(SECOND, place)).toBe(2);
    // In its own place, and not from a copy, so that it is seen to give up.
    expect(await run(join(place, `Uninstall ${NAME}.exe`), '/S', `_?=${place}`)).toBe(2);
    await expectVersion(app, FIRST);
    expect(app.log()).not.toContain('The engine stopped');

    await close(app);
    const installed = await readFile(join(place, 'resources/app/package.json'), 'utf8');
    expect(JSON.parse(installed)).toMatchObject({ version: FIRST });
  });
});
