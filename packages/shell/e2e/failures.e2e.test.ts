import { readFile, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { keep, watch, withoutPaths } from './failures.ts';
import { cleanUp, newFolder, openApp, pageOf } from './open-app.ts';
import { whenAsked } from './stand-in/make.ts';

afterEach(cleanUp);

it.each([
  ['The file is C:\\Users\\Made Up\\profiles.json', 'The file is <a path>'],
  ['{"file":"C:\\\\Users\\\\Made Up\\\\a.json"}', '{"file":"<a path>"}'],
  ['at file:///C:/Users/made%20up/app.ts:3', 'at <a path>'],
  ['\\\\made-up\\share', '<a path>'],
  ['It is in /home/made up/.config', 'It is in <a path>'],
  [`In ${homedir()}`, 'In <a path>'],
  [`In ${join(tmpdir(), 'made-up')}`, 'In <a path>'],
  ['GET http://127.0.0.1:5000/home/state 409', 'GET http://127.0.0.1:5000/home/state 409'],
  ['Issue 3/4: and/or, 10:30', 'Issue 3/4: and/or, 10:30'],
])('takes the paths out of %s', (said, kept) => {
  expect(withoutPaths(said)).toBe(kept);
});

it('keeps a picture and what the page logged, with nothing of this computer', async () => {
  const userData = await newFolder();
  const file = join(userData, 'profiles.json');
  await writeFile(file, '{ "made up');
  const { electron, ...app } = await openApp({ github: {}, userData });
  const watched = watch(electron);
  const page = await pageOf({ electron, ...app });
  await page.getByText(file).waitFor();
  await page.evaluate((path) => {
    console.warn(`Made-up words of ${path}`);
  }, file);
  await expect.poll(() => watched.logged.length).toBeGreaterThan(0);

  const to = join(await newFolder(), 'made-up');
  await keep(watched, to);
  const log = await readFile(`${to}.log`, 'utf8');
  expect(log).toContain('warning: Made-up words of <a path>');
  // The picture is of the page as it is now.
  const shown = await page.locator('body').innerText();
  expect(shown).toContain('<a path>');
  expect((await readFile(`${to}.png`)).toString('latin1', 1, 4)).toBe('PNG');
  // A short value, as "1", is in any text.
  const values = Object.values(process.env).filter((one = '') => one.length > 7);
  for (const value of [file, ...values]) expect(log + shown).not.toContain(value);
});

it('keeps when each thing was asked of a stand-in, and so what never ended', async () => {
  const app = await openApp({ github: { mine: { never: true } } });
  const page = await pageOf(app);
  await page.getByRole('button', { name: 'Aggiungi un repository' }).click();
  const watched = watch(app.electron, () => whenAsked(app.userData));
  await expect.poll(() => watched.asked()).toHaveLength(1);
  const to = join(await newFolder(), 'made-up');
  await keep(watched, to);
  expect(await readFile(`${to}.log`, 'utf8')).toMatch(/Z gh mine began\n.*Z the test failed\n$/);
});

it('says so when there is no window to take a picture of', async () => {
  const app = await openApp();
  const watched = watch(app.electron);
  await app.page();
  const closed = app.electron.waitForEvent('close');
  await app.closeWindow();
  await closed;
  const to = join(await newFolder(), 'made-up');
  await keep(watched, to);
  expect(await readFile(`${to}.log`, 'utf8')).toContain('There is no picture');
});
