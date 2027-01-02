import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, expect, it } from 'vitest';
import { cleanUp, NARROW, newFolder, runCommand } from './open-app.ts';

const DRIVE = join(import.meta.dirname, 'drive');
const env: Record<string, string> = {
  // A turn of its own: the tests have the one of the real app.
  APP_TURN: `made-up-${String(process.pid)}`,
};

async function act(...words: string[]): Promise<string> {
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [join(DRIVE, 'act.ts'), ...words],
    {
      env: { ...process.env, ...env },
    },
  );
  return stdout;
}

/** As a PNG says it, after its width. */
const heightOf = async (picture: string) => (await readFile(picture.trim())).readUInt32BE(20);

async function begin(engine: string): Promise<string> {
  const temporary = await newFolder();
  Object.assign(env, { TMPDIR: temporary, TEMP: temporary, TEST_ENGINE: engine });
  await expect(act('look')).rejects.toThrow('npm run drive');
  const drive = runCommand(process.execPath, [join(DRIVE, 'drive.ts')], { env });
  expect(await drive.exit, drive.log()).toBe(0);
  expect(drive.log()).toContain('Ready');
  return temporary;
}

afterEach(async () => {
  // It is no child of the test, which cannot end it in another way.
  await act('end').catch(() => undefined);
  await cleanUp();
});

it('keeps one app open, does one act at a time, and leaves nothing behind', async () => {
  // Ready is when a person sees the page, not when its window opens.
  const temporary = await begin('late-engine.ts');
  expect(await act('look')).toContain('heading "Add your first repository"');

  await act('press', 'button', 'Add a repository');
  await act('press', 'combobox', 'Repository');
  await act('type', 'seed');
  await act('press', 'option', 'part:seed-swap');
  await act('press', 'button', 'Confirm and add');
  await act('wait', 'New idea');
  // Not a name that is there: it says so, and the app is still open.
  await expect(act('press', 'button', 'Made-up name')).rejects.toThrow('Made-up name');
  await expect(act('made-up-act')).rejects.toThrow('press');

  await act('press', 'button', 'New idea');
  await act('press', 'textbox', 'Your idea');
  await act('type', 'Swap "seeds" & more');
  await act('paste', '\nA new line', '2');
  expect(await act('sent')).toBe('Nothing\n');
  expect(await act('look')).toContain('Swap "seeds" & more');
  const picture = (await act('picture')).trim();
  expect((await readFile(picture)).toString('latin1', 1, 4)).toBe('PNG');

  // Each idea has its questions from the first, also after one that was thrown away.
  for (const another of ['A second one', 'A third one']) {
    await act('press', 'button', 'Talk about it with Claude');
    await act('wait', 'Who can see the seeds?');
    await act('press', 'button', 'part:Throw the idea away');
    await act('press', 'button', 'Throw it away');
    await act('press', 'button', 'New idea');
    await act('press', 'textbox', 'Your idea');
    await act('type', another);
  }

  await act('kill');
  await expect(act('look')).rejects.toThrow('open');
  await act('open');
  expect(await act('look')).toContain('heading "seed-swap"');
  await act('github', 'away');
  await act('size', 'narrow');
  expect(await heightOf(await act('picture'))).toBe(NARROW.height);
  expect(await heightOf(await act('picture', 'whole'))).toBeGreaterThan(NARROW.height);

  await act('end');
  await expect(act('look')).rejects.toThrow('npm run drive');
  await expect(readFile(picture)).rejects.toThrow('ENOENT');
  expect((await readdir(temporary)).filter((one) => one.startsWith('monster-oven'))).toEqual([]);
}, 120_000);

it('is ready also when its engine does not start, on the page that says so', async () => {
  await begin('failing-engine.ts');
  expect(await act('look')).toContain('heading "The engine did not start"');
}, 120_000);
