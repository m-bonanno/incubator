import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { afterEach, expect, it } from 'vitest';
import {
  answered,
  mineOf,
  repository,
  type MadeUp,
} from '../../engine/src/fixtures/made-up-github.ts';
import { cleanUp, NARROW, openApp, pageOf, type OpenedApp } from './open-app.ts';
import { pressWhereDrawn } from './press.ts';
import { leftAfter } from './processes.ts';
import type { Scenario } from './stand-in/make.ts';

afterEach(cleanUp);

const SHOP: MadeUp = {
  id: 7,
  name: 'acme/made-up-shop',
  ways: ['squash'],
  open: {
    issues: ['Un titolo inventato'],
    pulls: [{ title: 'Una modifica inventata', checks: [answered('Tests')] }],
  },
};

const lang = (page: Page) => page.evaluate(() => document.documentElement.lang);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function choose(page: Page, now: string, next: string): Promise<void> {
  await pressWhereDrawn(page, 'button', now);
  await pressWhereDrawn(page, 'menuitemradio', next);
}

async function close(app: OpenedApp): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree, 10_000)).toEqual([]);
}

async function loseEngine(app: OpenedApp): Promise<void> {
  const engine = await app.enginePid();
  if (engine === undefined) throw new Error('No engine');
  process.kill(engine, 'SIGKILL');
}

it('starts in English, and is in the chosen language when it is opened again', async () => {
  const first = await openApp({ language: 'none' });
  const { userData } = first;
  let page = await pageOf(first);
  await page.getByRole('heading', { level: 1, name: 'Add your first repository' }).waitFor();
  expect(await lang(page)).toBe('en');
  expect(await page.getByRole('list', { name: 'Stations' }).count()).toBe(1);
  await expect(readFile(join(userData, 'settings.json'))).rejects.toThrow('ENOENT');

  await choose(page, 'Language: English', 'Italiano');
  await page.getByRole('heading', { level: 1, name: 'Aggiungi il primo repository' }).waitFor();
  expect(await lang(page)).toBe('it');
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.getAttribute('aria-label')))
    .toBe('Lingua: Italiano');
  await close(first);

  const second = await openApp({ userData });
  page = await pageOf(second, NARROW);
  await page.getByRole('heading', { level: 1, name: 'Aggiungi il primo repository' }).waitFor();
  expect(await lang(page)).toBe('it');
  await choose(page, 'Lingua: Italiano', 'English');
  await page.getByRole('heading', { level: 1, name: 'Add your first repository' }).waitFor();
  await close(second);

  const third = await openApp({ userData });
  await (await third.page()).getByText('Add your first repository').waitFor();
});

it('follows the language when the engine is not there', async () => {
  const app = await openApp({ language: 'none' });
  const page = await app.page();
  await page.getByText('Add your first repository').waitFor();
  await loseEngine(app);
  await page.getByRole('heading', { name: 'The engine has stopped' }).waitFor();
  expect(await lang(page)).toBe('en');
  await button(page, 'Start again').click();
  await choose(page, 'Language: English', 'Italiano');
  await page.getByText('Aggiungi il primo repository').waitFor();
  await loseEngine(app);
  await page.getByRole('heading', { name: 'Il motore si è fermato' }).waitFor();
  expect(await lang(page)).toBe('it');
});

it('adds, shows and takes off a repository in English, and leaves what GitHub wrote', async () => {
  const github: Scenario = { mine: mineOf(SHOP), ...repository(SHOP) };
  const app = await openApp({ language: 'none', github });
  const page = await pageOf(app);
  await button(page, 'Add a repository').click();
  await page.getByRole('combobox', { name: 'Repository' }).fill('shop');
  await pressWhereDrawn(page, 'option', /made-up-shop/);
  await page.getByRole('heading', { name: 'To check' }).waitFor();
  await button(page, 'Confirm and add').click();
  await page.getByRole('link', { name: 'Un titolo inventato' }).waitFor();
  const all = await page.locator('body').innerText();
  expect(all).toMatch(/Read at \d\d:\d\d/);
  expect(all).not.toMatch(/Letto|aperte|Controlli/);

  await pressWhereDrawn(page, 'button', /^Actions for/);
  await pressWhereDrawn(page, 'menuitem', 'Remove');
  await page.getByRole('dialog', { name: /^Remove .*made-up-shop\?$/ }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('heading', { level: 1, name: 'Add your first repository' }).waitFor();
});

it('says that the state cannot be read, and is not blank, where the window is not there', async () => {
  const app = await openApp();
  const page = await app.page();
  await page.getByText('Aggiungi il primo repository').waitFor();
  const outside = app.electron.waitForEvent('window');
  // As an ordinary browser: with no preload, and in a session that adds no secret.
  await app.electron.evaluate(({ BrowserWindow }, url) => {
    const window = new BrowserWindow({ webPreferences: { partition: 'outside' } });
    void window.loadURL(url);
  }, page.url());
  await (await outside).getByText('The state cannot be read').waitFor({ timeout: 10_000 });
});
