import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { afterEach, expect, it } from 'vitest';
import { mineOf, repository, SHA, type MadeUp } from '../../engine/src/fixtures/made-up-github.ts';
import { filesWith } from './files.ts';
import { cleanUp, NARROW, newFolder, openApp, pageOf, type OpenedApp } from './open-app.ts';
import { killAtOnce, leftAfter } from './processes.ts';
import { prepareClaude, type Closed, type Scenario } from './stand-in/make.ts';

afterEach(cleanUp);

const scripts = { dev: 'made-up-dev', lint: 'made-up-lint', test: 'made-up-test' };
const shop = (change: Partial<MadeUp> = {}): Scenario => {
  const one: MadeUp = {
    ...{ id: 7, name: 'acme/made-up-shop', ways: ['squash'] },
    ...{ branches: { main: { scripts } }, ...change },
  };
  return {
    mine: mineOf(one),
    ...repository(one),
    [`repositories/7/tarball/${SHA}`]: { body: { made: 'up' } },
  };
};
const MISTAKE = 'made-up mistake in <b>seeds</b>';
const MANY = Array.from({ length: 150 }, (_, at) => `line ${String(at)}`).join('\n');
const RED: Closed = { trial: { test: { code: 1, prints: `${MANY}\n${MISTAKE}\n` } } };

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const heading = (page: Page, name: string) =>
  page.getByRole('heading', { name, exact: true }).waitFor({ timeout: 40_000 });
const steps = (page: Page) =>
  page
    .locator('main li')
    .evaluateAll((all) =>
      all.map((one) => (one as HTMLElement).innerText.replaceAll(/\s+/g, ' ').trim()),
    );

/** An app with one repository, whose containers do this. */
async function open(says: Closed = {}, github = shop()) {
  const userData = await newFolder();
  await writeFile(join(userData, 'settings.json'), JSON.stringify({ language: 'it' }));
  const folder = await newFolder();
  const closed = await prepareClaude(folder, userData, [], says);
  const app = await openApp({ github, userData });
  const page = await pageOf(app);
  await button(page, 'Aggiungi un repository').click();
  await page.getByRole('combobox', { name: 'Repository' }).fill('made-up-shop');
  await page.getByRole('option', { name: 'made-up-shop' }).click();
  await button(page, 'Conferma e aggiungi').click();
  await button(page, 'Nuova idea').waitFor();
  const left = async () =>
    (await Promise.all(['containers', 'volumes'].map((one) => readdir(join(folder, one))))).flat();
  return { app, page, userData, closed, left };
}
async function toChecks(page: Page): Promise<void> {
  await button(page, 'Azioni per acme/made-up-shop').press('Enter');
  await page.getByRole('menuitem', { name: 'Prova i suoi controlli' }).press('Enter');
}
async function confirmed(page: Page): Promise<void> {
  await toChecks(page);
  await button(page, 'Conferma').press('Enter');
  await begin(page);
}
async function begin(page: Page): Promise<void> {
  const first = button(page, 'Prova i controlli');
  await expect.poll(() => first.isEnabled(), { timeout: 15_000 }).toBe(true);
  await first.press('Enter');
}
async function close(app: OpenedApp): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree)).toEqual([]);
}

it('confirms the checks of a repository once, and shows which one is red and why', async () => {
  const { app, page, userData, closed, left } = await open(RED);
  await toChecks(page);
  await page.getByRole('checkbox', { name: 'lint' }).waitFor();
  const ticked = async (name: string) => page.getByRole('checkbox', { name }).isChecked();
  expect([await ticked('dev'), await ticked('lint'), await ticked('test')]).toEqual([
    false,
    true,
    true,
  ]);
  await button(page, 'Conferma').click();
  await begin(page);

  await heading(page, "C'è del rosso");
  const told = await steps(page);
  expect(told.slice(0, 3)).toEqual([
    expect.stringMatching(/^Copia dei file .* Fatto$/),
    expect.stringMatching(/^Pacchetti da npm .* Fatto$/),
    expect.stringMatching(/^lint .* Verde$/),
  ]);
  expect(told[3]).toMatch(/^test .* Rosso Può essere rosso .* La fine di quello che ha stampato /);
  expect(told[3]).toContain(MISTAKE);
  await page.getByText(/^Provati oggi alle \d\d:\d\d sul commit aaaaaaa di main\.$/).waitFor();
  // It opens where the reason is, and goes back with the wheel.
  const printed = page.getByRole('group', { name: 'La fine di quello che ha stampato' });
  const fromTheEnd = () =>
    printed.evaluate((one) => one.scrollHeight - one.clientHeight - one.scrollTop);
  expect(await fromTheEnd()).toBeLessThan(2);
  expect(await printed.evaluate((one) => one.clientHeight)).toBeLessThan(400);
  await printed.hover();
  await page.mouse.wheel(0, -400);
  await expect.poll(fromTheEnd).toBeGreaterThan(100);
  await expect.poll(left, { timeout: 20_000 }).toEqual([]);

  // Green once it is mended, with one press.
  await closed.says({});
  await button(page, 'Prova di nuovo').click();
  await heading(page, 'Tutti verdi');

  // The choice is there also at the next start, and in the profile.
  await close(app);
  expect(await filesWith(userData, 'made-up mistake')).toEqual([]);
  expect(app.log()).not.toContain('made-up mistake');
  const again = await pageOf(await openApp({ github: shop(), userData }));
  await button(again, 'Azioni per acme/made-up-shop').click();
  await again.getByRole('menuitem', { name: 'Vedi il profilo' }).click();
  await again.getByText('Qui girano: lint, test').waitFor();
  await button(again, 'Vedili e provali').click();
  await heading(again, 'Da provare');
  await button(again, 'Indietro').click();
  await heading(again, 'Il profilo di acme/made-up-shop');
});

it('shows what runs now, and stops it when it is asked to', async () => {
  const { page, left } = await open({ trial: { lint: { waits: true } } });
  await confirmed(page);
  await page.getByText('Adesso: lint').waitFor({ timeout: 40_000 });
  const now = async () => (await steps(page)).slice(2);
  expect(await now()).toEqual([expect.stringMatching(/^lint .* In corso$/), 'test Aspetta']);
  const [before] = await now();
  await expect.poll(async () => (await now())[0], { timeout: 15_000 }).not.toBe(before);

  await page.getByText('Sul commit aaaaaaa di main.').waitFor();

  // It goes on while the person is elsewhere, and the stations say so.
  await button(page, 'Indietro').click();
  await page.getByText('I controlli di made-up-shop. Adesso: lint').waitFor();
  await button(page, 'Vedili: I controlli di made-up-shop').click();
  await button(page, 'Ferma').click();
  await heading(page, 'Fermati');
  expect(await now()).toEqual([expect.stringMatching(/^lint .* Fermato$/), 'test Non partito']);
  expect(await left()).toEqual([]);
  // What the person has seen is told no more.
  await button(page, 'Indietro').click();
  await button(page, 'Nuova idea').waitFor();
  expect(await page.getByText('I controlli di').count()).toBe(0);
});

it('leaves nothing when it is closed or killed while a check runs, and can try again', async () => {
  const waits: Closed = { trial: { lint: { waits: true } } };
  const { app, page, userData, closed, left } = await open(waits);
  await confirmed(page);
  await page.getByText('Adesso: lint').waitFor({ timeout: 40_000 });
  await killAtOnce([app.pid, (await app.enginePid()) ?? 0]);

  const second = await openApp({ github: shop(), userData });
  const again = await pageOf(second);
  await button(again, 'Azioni per acme/made-up-shop').waitFor();
  await expect.poll(left, { timeout: 20_000 }).toEqual([]);
  await toChecks(again);
  await again.getByText('i controlli si sono interrotti').waitFor();
  await begin(again);
  await again.getByText('Adesso: lint').waitFor({ timeout: 40_000 });
  expect(await left()).not.toEqual([]);
  await close(second);
  // At once, and not at the next start.
  expect(await left()).toEqual([]);

  await closed.says({});
  const third = await pageOf(await openApp({ github: shop(), userData }));
  await toChecks(third);
  await third.getByText('i controlli si sono interrotti').waitFor();
  await begin(third);
  await heading(third, 'Tutti verdi');
});

it('makes the closed environment first, with no word of Claude', async () => {
  const { page } = await open({ prepared: false });
  await toChecks(page);
  await button(page, 'Conferma').click();
  await button(page, "Prepara l'ambiente").click();
  expect(await page.locator('main').innerText()).not.toContain('Claude');
  await begin(page);
  await heading(page, 'Tutti verdi');
});

it('says so when the repository is not of Node, or has no list of its packages', async () => {
  const { app, page } = await open({}, shop({ branches: { main: { root: ['Cargo.toml'] } } }));
  await toChecks(page);
  await page.getByText('Non devi fare niente').waitFor();
  await button(page, 'Indietro').click();
  await app.github.says(shop({ branches: { main: { root: ['package.json'] } } }));
  await toChecks(page);
  await page.getByText('Qui manca il file package-lock.json').waitFor();
});

it('is whole by keyboard in a narrow window, with long words', async () => {
  const long = 'x'.repeat(95);
  const branches = { main: { scripts: { test: long.repeat(3), [long]: long } } };
  const prints = `${long.repeat(5)}\n`;
  const says = { trial: { test: { code: 1, prints }, [long]: { code: 1, prints } } };
  const { page } = await open(says, shop({ branches }));
  const fits = () =>
    page.evaluate(() => document.documentElement.scrollWidth <= document.body.clientWidth);
  await toChecks(page);
  // A window that changes its size closes a menu.
  await page.setViewportSize(NARROW);
  const other = page.getByRole('checkbox').nth(1);
  await other.press('Space');
  expect(await other.isChecked()).toBe(true);
  expect(await fits()).toBe(true);
  await button(page, 'Conferma').press('Enter');
  await heading(page, 'Da provare');
  // The button that was pressed is gone: the keyboard goes on from the new title.
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Da provare');
  expect(await fits()).toBe(true);
  await begin(page);
  await heading(page, "C'è del rosso");
  expect(await fits()).toBe(true);
});
