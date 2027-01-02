import type { Page } from 'playwright-core';
import { afterEach, describe, expect, it } from 'vitest';
import {
  answered,
  checksRule,
  mineOf,
  NOT_FOUND,
  repository,
  type Branch,
  type MadeUp,
} from '../../engine/src/fixtures/made-up-github.ts';
import { cleanUp, NARROW, openApp, pageOf, type OpenedApp } from './open-app.ts';
import { pressWhereDrawn } from './press.ts';
import { leftAfter } from './processes.ts';
import type { Scenario } from './stand-in/make.ts';

afterEach(cleanUp);

const MAIN: Branch = { rules: [checksRule(['Tests'])] };
const shop = (main: Branch = {}, more: Partial<MadeUp> = {}): MadeUp => ({
  id: 7,
  name: 'acme/made-up-shop',
  ways: ['squash'],
  branches: { main: { ...MAIN, ...main }, next: {} },
  open: { pulls: [{ title: 'Made-up title of a change', checks: [answered('Tests')] }] },
  ...more,
});
const SITE: MadeUp = { id: 8, name: 'acme/made-up-site', ways: ['rebase'] };
const SCAN: Branch = { rules: [checksRule(['Tests', 'Scan'])] };

const github = (...all: MadeUp[]): Scenario => ({
  mine: mineOf(...all),
  ...Object.fromEntries(all.flatMap((one) => Object.entries(repository(one)))),
});
const NO_NETWORK: Scenario = { '*': { exit: 1, stderr: 'made up' } };

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const held = (page: Page) =>
  page
    .getByRole('region', { name: 'Tocca a te' })
    .getByRole('listitem')
    .filter({ hasText: 'Regole da riconfermare' });
const title = (page: Page) => page.getByRole('heading', { level: 1 }).innerText();
const station = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Stazioni' }).getByRole('listitem', { name, exact: true });
const checks = (page: Page) => station(page, 'Controlli');
const yours = (page: Page) => station(page, 'Il tuo OK');

async function pick(page: Page, field: string, option: string): Promise<void> {
  await pressWhereDrawn(page, 'combobox', field);
  await pressWhereDrawn(page, 'option', new RegExp(option));
}

async function add(page: Page, name: string): Promise<void> {
  await button(page, 'Aggiungi un repository').click();
  await page.getByRole('combobox', { name: 'Repository' }).fill(name);
  await pressWhereDrawn(page, 'option', new RegExp(name));
  await button(page, 'Conferma e aggiungi').click();
  await expect.poll(() => title(page)).toBe(name);
}

async function close(app: OpenedApp): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree)).toEqual([]);
}

/** The data of an app where the repositories were confirmed. */
async function confirmed(...all: MadeUp[]): Promise<string> {
  const app = await openApp({ github: github(...all) });
  const page = await pageOf(app);
  for (const { name = '' } of all) await add(page, name.replace('acme/', ''));
  await yours(page)
    .getByText(/Controlli passati|Nessuna PR aspetta te/)
    .waitFor();
  expect(await page.locator('body').innerText()).not.toMatch(/riconfermare/i);
  await close(app);
  return app.userData;
}

async function openAgain(userData: string, says: Scenario, size?: typeof NARROW) {
  const app = await openApp({ userData, github: says });
  return { app, page: await pageOf(app, size) };
}

/** Once the rules were read since the start: then a mark would be there. */
async function afterTheRules(app: OpenedApp, page: Page): Promise<string> {
  const isOfRules = ({ args }: { args: readonly string[] }) => args.at(-1)?.includes('/workflows');
  await expect.poll(async () => (await app.github.calls()).some(isOfRules)).toBe(true);
  // The page asks for the state every two seconds.
  await page.waitForTimeout(3_000);
  return page.locator('body').innerText();
}

describe('a repository whose rules changed on GitHub', () => {
  it('is marked at the next start, says before and after, and is confirmed again', async () => {
    const userData = await confirmed(shop());
    const first = await openAgain(userData, github(shop(SCAN)));
    let { page } = first;
    await held(page).waitFor();
    expect(await held(page).innerText()).toContain('Su GitHub è cambiata 1 regola.');
    const list = page.getByRole('list', { name: 'Repository' });
    expect(await list.innerText()).toMatch(/made-up-shop\s*, regole da riconfermare/);
    // Before the person confirms: a green one would not be true any more.
    await checks(page).getByText('Non partiti: Scan').waitFor();
    expect(await page.getByText('Controlli passati', { exact: true }).count()).toBe(0);

    await button(page, 'Leggi cosa è cambiato: made-up-shop').click();
    await page.getByText('1 regola cambiata').waitFor();
    expect(await title(page)).toBe('Le regole di acme/made-up-shop sono cambiate');
    expect(await page.locator('main').innerText()).toMatch(
      /Controlli richiesti\s+Prima\s+1\s+Adesso\s+2\. Nuovi: Scan/,
    );
    await button(page, 'Conferma le regole nuove').click();
    await expect.poll(() => title(page)).toBe('made-up-shop');
    expect(await held(page).count()).toBe(0);
    await close(first.app);

    const second = await openAgain(userData, github(shop(SCAN)));
    ({ page } = second);
    expect(await afterTheRules(second.app, page)).not.toMatch(/riconfermare/i);
  });

  it('keeps the mark with no network, and loses it when GitHub goes back', async () => {
    const userData = await confirmed(shop());
    const first = await openAgain(userData, github(shop(SCAN)));
    await held(first.page).waitFor();
    await close(first.app);

    const second = await openAgain(userData, NO_NETWORK);
    await second.page.getByText('GitHub non si raggiunge').waitFor();
    expect(await held(second.page).count()).toBe(1);
    await close(second.app);

    const { page } = await openAgain(userData, github(shop()));
    await yours(page).getByText('Controlli passati').waitFor();
    await expect.poll(() => held(page).count(), { timeout: 5_000 }).toBe(0);
  });

  it('goes back also while its profile is open, and then there is nothing to confirm', async () => {
    const userData = await confirmed(shop());
    const { app, page } = await openAgain(userData, github(shop(SCAN)));
    await held(page).waitFor();
    await app.github.says(github(shop()));
    await button(page, 'Leggi cosa è cambiato: made-up-shop').click();
    await page.getByText('Su GitHub è tornato tutto come lo avevi confermato').waitFor();
    await button(page, 'Indietro').click();
    await expect.poll(() => held(page).count(), { timeout: 5_000 }).toBe(0);
  });

  it('asks again when a version comes out, once something can release', async () => {
    const userData = await confirmed(shop());
    const workflows = { 'release.yml': 'on: {push: {branches: [main]}}' };
    const { page } = await openAgain(userData, github(shop({ workflows })));
    await button(page, 'Leggi cosa è cambiato: made-up-shop').click();
    await page.getByText("C'è qualcosa di nuovo che può rilasciare: release.yml").waitFor();
    const confirm = button(page, 'Conferma le regole nuove');
    expect(await confirm.getAttribute('aria-disabled')).toBe('true');
    await page.getByText('Prima scegli quando esce una versione').waitFor();
    await pick(page, 'Quando esce una versione', 'A mano');
    await confirm.click();
    await expect.poll(() => title(page)).toBe('made-up-shop');
    expect(await held(page).count()).toBe(0);
  });

  it.each([
    ['is renamed', { renamed: { main: 'trunk' } }, 'Ora si chiama «trunk»'],
    ['is gone', {}, 'Non è più su GitHub: scegli un altro ramo'],
  ])('says that its base %s, and goes on with another', async (_, more, words) => {
    const userData = await confirmed(shop());
    const moved = shop({}, { defaultBranch: 'trunk', branches: { trunk: MAIN }, ...more });
    const { page } = await openAgain(userData, github(moved));
    await button(page, 'Leggi cosa è cambiato: made-up-shop').click();
    await page.getByText(words, { exact: true }).waitFor();
    expect(await page.locator('main').innerText()).not.toContain('Il ramo non ha protezioni');
    if (words.startsWith('Non')) {
      const confirm = button(page, 'Conferma le regole nuove');
      expect(await confirm.getAttribute('aria-disabled')).toBe('true');
      await pick(page, 'Ramo di base', 'trunk');
      await page.getByText('Dette da GitHub').waitFor();
      expect(await page.getByText(words).count()).toBe(1);
    }
    await button(page, 'Conferma le regole nuove').click();
    await expect.poll(() => title(page)).toBe('made-up-shop');
    expect(await held(page).count()).toBe(0);
    await yours(page).getByText('Controlli passati').waitFor();
  });

  it('is marked in a narrow page too, by its name among others, with nothing out of sight', async () => {
    const userData = await confirmed(shop(), SITE);
    const { page } = await openAgain(userData, github(shop(SCAN), SITE), NARROW);
    const fits = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= document.body.clientWidth);
    const notice = held(page).filter({ hasText: 'made-up-shop' });

    await notice.waitFor();
    expect(await fits()).toBe(true);
    await page.getByRole('combobox', { name: 'Repository' }).click();
    expect(await page.getByRole('option').allInnerTexts()).toEqual([
      expect.stringMatching(/^Tutti/),
      'made-up-shop, regole da riconfermare, Tocca a te: 1 cosa',
      expect.stringMatching(/^made-up-site(, Tocca a te: 1 cosa)?$/),
    ]);
    await page.keyboard.press('Escape');
    await notice.getByRole('button', { name: 'Leggi cosa è cambiato: made-up-shop' }).click();
    await page.getByText('1 regola cambiata').waitFor();
    expect(await fits()).toBe(true);
  });
});

describe('a repository that is not marked', () => {
  const refused = { status: 403, body: { message: 'made up' } };
  const mine = { mine: mineOf(shop()) };

  it.each<[string, Scenario, string]>([
    ['there is no network', NO_NETWORK, 'GitHub non si raggiunge'],
    ['the sign-in is refused', { '*': { exit: 4 } }, 'gh non è collegato'],
    ['it is not found', { ...mine, 'open R_7': NOT_FOUND }, 'GitHub non trova più'],
    ['its rules alone are refused', { ...github(shop({ rules: refused })) }, 'Non si sa'],
  ])('when %s', async (_, says, words) => {
    const userData = await confirmed(shop());
    const { page } = await openAgain(userData, says);
    await page.getByText(words, { exact: false }).first().waitFor();
    await page.waitForTimeout(3_000);
    expect(await page.locator('body').innerText()).not.toMatch(/riconfermare/i);
  });
});
