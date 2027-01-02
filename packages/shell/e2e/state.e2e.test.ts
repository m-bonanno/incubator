import { readdir } from 'node:fs/promises';
import type { Locator, Page } from 'playwright-core';
import { afterEach, describe, expect, it } from 'vitest';
import {
  answered,
  checksRule,
  mineOf,
  repository,
  type MadeUp,
} from '../../engine/src/fixtures/made-up-github.ts';
import { filesWith } from './files.ts';
import { cleanUp, NARROW, openApp, pageOf, type OpenedApp } from './open-app.ts';
import { pressWhereDrawn } from './press.ts';
import { leftAfter } from './processes.ts';
import type { Scenario } from './stand-in/make.ts';

afterEach(cleanUp);

const TITLES = ['Made-up title of an issue', 'Made-up title of a change'];
const passed = [answered('Tests'), answered('Build')];
const missing = { mergeState: 'BLOCKED', review: 'REVIEW_REQUIRED' } as const;

const SHOP: MadeUp = {
  id: 7,
  name: 'acme/made-up-shop',
  ways: ['squash'],
  branches: { main: { rules: [checksRule(['Tests', 'Build'])] } },
  open: {
    issues: ['Made-up title of an issue', 'Another <b>one</b>'],
    totalIssues: 118,
    pulls: [
      { title: 'Made-up title of a change', checks: passed },
      { title: 'It breaks', checks: [answered('Tests', 'FAILURE'), answered('Build')] },
      { title: 'Half way', checks: [answered('Tests', 'IN_PROGRESS')], draft: true },
      { title: 'Update a tool', author: 'dependabot', checks: [answered('Tests')] },
      { title: 'Not all told', checks: passed, totalChecks: 101 },
      { title: 'Still tried', checks: passed, mergeable: 'UNKNOWN' },
      { title: 'It clashes', checks: passed, mergeable: 'CONFLICTING' },
      { title: 'For later', base: 'next', checks: passed },
    ],
  },
};
const SITE: MadeUp = { id: 8, name: 'acme/made-up-site', ways: ['rebase'] };

const github = (...all: MadeUp[]): Scenario => ({
  mine: mineOf(...all),
  ...Object.fromEntries(all.flatMap((one) => Object.entries(repository(one)))),
});
const NO_NETWORK: Scenario = { '*': { exit: 1, stderr: 'made up' } };

const station = (page: Page, name: string) =>
  page
    .getByRole('list', { name: 'Stazioni' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name, exact: true }) });

const cardsOf = async (within: Locator) =>
  (await within.locator('ul > li').allInnerTexts()).map((text) => text.split(/\s*\n\s*/));

/** To the last step but one: what is left is "Conferma e aggiungi". */
async function openForm(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Aggiungi un repository' }).click();
  await page.getByRole('combobox', { name: 'Repository' }).fill(name);
  await page.getByRole('option', { name }).click();
  await page.getByRole('heading', { name: 'Da controllare' }).waitFor();
}
const confirm = (page: Page) => page.getByRole('button', { name: 'Conferma e aggiungi' }).click();

async function withShop(): Promise<{ readonly app: OpenedApp; readonly page: Page }> {
  const app = await openApp({ github: github(SHOP, SITE) });
  const page = await pageOf(app);
  await openForm(page, 'made-up-shop');
  await confirm(page);
  await page.getByRole('link', { name: 'Made-up title of an issue' }).waitFor();
  return { app, page };
}

async function close(app: OpenedApp): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree)).toEqual([]);
}

describe('what is open on GitHub', () => {
  it('is in its two stations, and a change is green only when it is', async () => {
    const { page } = await withShop();
    const issues = await station(page, 'Issue').innerText();
    expect(issues).toContain('Ancora nessuna.');
    expect(issues).toMatch(
      /#100\s+Leggi, poi inizia\s+Another <b>one<\/b>\s+#99\s+Leggi, poi inizia\s+Qui ci sono le 2 più nuove su 118$/,
    );
    const heading = await page.locator('header').innerText();
    expect(heading).toMatch(
      /118 issue aperte, 8 PR aperte\s+Aggiornato alle \d\d:\d\d\s+Nuova idea$/,
    );
    expect((await page.locator('body').innerText()).match(/Aggiornato alle/g)).toHaveLength(1);

    expect(await cardsOf(station(page, 'Controlli'))).toHaveLength(3);
    await page.getByRole('button', { name: 'Mostra le altre 4' }).click();

    const by = (number: number, author = 'made-up-person') => `PR ${String(number)}, di ${author}`;
    const some: unknown = expect.any(String);
    expect(await cardsOf(page.getByRole('dialog', { name: 'PR aperte' }))).toEqual([
      ['Tocca a te', 'Un controllo è fallito', 'It breaks', by(199), 'Tests (fallito)'],
      [
        ...['Tocca a te', 'In conflitto', 'It clashes', by(194)],
        'Così non si può unire. I controlli sono passati',
      ],
      ['Controlli in corso', 'Bozza', 'Half way', by(198), 'Non finiti: Tests. Non partiti: Build'],
      ['In attesa', 'Update a tool', by(197, 'dependabot'), 'Non partiti: Build'],
      ['Non si sa', 'Not all told', by(196), some],
      ['Non si sa ancora', 'Still tried', by(195), some],
      ['Altro ramo', 'For later', by(193), expect.stringMatching(/^Va nel ramo next/)],
    ]);
    await page.keyboard.press('Escape');
    expect(await cardsOf(station(page, 'Il tuo OK'))).toEqual([
      ['Tocca a te', 'Controlli passati', 'Made-up title of a change', by(200)],
    ]);
  });

  it('opens in the browser of the person, and nowhere else', async () => {
    const { app, page } = await withShop();
    await app.electron.evaluate(({ shell }) => {
      const opened: string[] = [];
      Object.assign(globalThis, { opened });
      shell.openExternal = (address) => {
        opened.push(address);
        return Promise.resolve();
      };
    });
    const opened = () =>
      app.electron.evaluate(() => (globalThis as unknown as { opened: string[] }).opened);
    const address = page.url();

    await page.getByRole('link', { name: 'Made-up title of an issue' }).click();
    const issue = 'https://github.com/acme/made-up-shop/issues/100';
    await expect.poll(opened).toEqual([issue]);
    await page.evaluate(() => {
      for (const other of ['http://github.com/', 'ms-settings:privacy', 'file:///C:/'])
        window.open(other);
    });
    await page.getByRole('link', { name: 'It breaks' }).press('Enter');
    const pull = 'https://github.com/acme/made-up-shop/pull';
    await expect.poll(opened).toEqual([issue, `${pull}/199`]);
    await page.getByRole('link', { name: 'Made-up title of a change' }).click();
    await expect.poll(opened).toEqual([issue, `${pull}/199`, `${pull}/200`]);
    expect(page.url()).toBe(address);
    expect(app.electron.windows()).toHaveLength(1);
  });

  it('is never written on the disk nor in the log', async () => {
    const { app } = await withShop();
    await close(app);
    expect(await filesWith(app.userData, 'made-up-shop')).toEqual(['profiles.json']);
    // The journal begins with the first act, and here nothing was asked for.
    expect((await readdir(app.userData)).filter((name) => name.startsWith('journal'))).toEqual([]);
    for (const title of TITLES) {
      expect(await filesWith(app.userData, title)).toEqual([]);
      expect(app.log()).not.toContain(title);
    }
    expect(app.log()).toContain('The engine listens');
  });
});

it('puts each pull request where it waits, in place of the issue that it closes', async () => {
  const shop: MadeUp = {
    ...{ ...SHOP, permission: 'WRITE' },
    open: {
      issues: ['Fix the door', 'Paint the wall'],
      pulls: [
        { title: 'Close the door', checks: passed, closes: [100] },
        { title: 'Not read by others', checks: passed, mine: true, ...missing },
        { title: 'To be read by you', checks: passed, ...missing },
        { title: 'Too old', checks: passed, mergeState: 'BEHIND' },
      ],
    },
  };
  const app = await openApp({ github: github(shop) });
  const page = await pageOf(app);
  await openForm(page, 'made-up-shop');
  await confirm(page);
  await page.getByRole('link', { name: 'Paint the wall' }).waitFor();
  const cards = async (name: string) =>
    (await cardsOf(station(page, name)))
      .map((card) => card.filter((line) => !['Tocca a te', 'Controlli passati'].includes(line)))
      .map(([title, , why]) => [title, why]);
  expect(await cards('Il tuo OK')).toEqual([
    ['Close the door', undefined],
    ['To be read by you', "Su GitHub manca un'approvazione: puoi darla tu. Poi la unisci da qui"],
  ]);
  const top = page.getByRole('region', { name: 'Tocca a te' });
  await top.getByRole('button', { name: 'Leggi, poi unisci: PR 200' }).waitFor();
  await top.getByRole('link', { name: 'Approvala su GitHub: PR 198' }).waitFor();
  expect(await top.getByRole('listitem').count()).toBe(2);
  expect(await cards('Controlli')).toEqual([
    ['Not read by others', "Aspetta l'approvazione di un'altra persona"],
    ['Too old', 'Prima va aggiornata con il ramo di base'],
  ]);
  const issues = await station(page, 'Issue').innerText();
  expect(issues).toMatch(/Paint the wall\s+#99\s+Leggi, poi inizia$/);
  expect(issues).not.toContain('Fix the door');
  expect(await station(page, 'Il tuo OK').innerText()).toContain('chiude #100');
});

describe('when GitHub cannot be read any more', () => {
  it('keeps what was read with its time, and calls nothing else empty', async () => {
    const { app, page } = await withShop();
    await openForm(page, 'made-up-site');
    await app.github.says(NO_NETWORK);
    await confirm(page);
    await page.getByText('GitHub non si raggiunge').waitFor();
    for (const name of ['Issue', 'Controlli'])
      expect(await station(page, name).innerText()).toMatch(/Non ancora letto$/);
    expect(await page.locator('main').innerText()).not.toMatch(/Nessuna|Aggiornato alle/);
    await page.getByRole('button', { name: /^Tutti/ }).click();
    expect(await page.locator('header').innerText()).toMatch(
      /Aggiornato alle \d\d:\d\d\s+Non ancora letto: made-up-site\s+Nuova idea$/,
    );
    expect(await page.locator('main').innerText()).not.toContain('Nessuna');
    await page.getByRole('link', { name: 'Made-up title of an issue' }).waitFor();
    await close(app);

    const again = await openApp({ github: NO_NETWORK, userData: app.userData });
    const opened = await pageOf(again);
    await opened.getByText('GitHub non si raggiunge').waitFor();
    for (const name of ['Issue', 'Controlli'])
      expect(await station(opened, name).innerText()).toMatch(/Non ancora letto$/);
    expect(await opened.locator('header').innerText()).toContain(
      'Non ancora letto: made-up-shop, made-up-site',
    );
    expect(await opened.locator('main').innerText()).not.toMatch(/Nessuna|Aggiornato alle/);
  });
});

const LONG = 'made-up/path/to/aVeryLongNameWithNoSpaceWhereALineCouldBreakAnywhereInIt.ts '.repeat(
  3,
);
const MANY: MadeUp = {
  ...SHOP,
  name: `acme/${'averylongname'.repeat(5)}`,
  open: { issues: Array.from({ length: 100 }, () => LONG), totalIssues: 1118, pulls: [] },
};

describe('the place of the stations', () => {
  it('is three above and three below, and one under the other where there is no room', async () => {
    const app = await openApp({ github: github(MANY) });
    const page = await pageOf(app);
    await openForm(page, 'averylongname');
    await confirm(page);
    await page.getByRole('link').first().waitFor();
    const placeOf = async (name: string) => {
      const box = await station(page, name).boundingBox();
      if (!box) throw new Error(`${name} is not there`);
      return box;
    };
    const places = async () => ({
      issue: await placeOf('Issue'),
      preparation: await placeOf('Preparazione'),
      work: await placeOf('Lavoro'),
      checks: await placeOf('Controlli'),
      gate: await placeOf('Il tuo OK'),
      merged: await placeOf('Unite e rilasciate'),
    });
    const wide = await places();
    expect(wide.issue.y).toBe(wide.work.y);
    expect(wide.issue.x).toBeLessThan(wide.preparation.x);
    expect(wide.preparation.x).toBeLessThan(wide.work.x);
    expect([wide.checks.x, wide.gate.x, wide.merged.x]).toEqual([
      wide.work.x,
      wide.preparation.x,
      wide.issue.x,
    ]);
    expect(wide.checks.y).toBeGreaterThan(wide.work.y + wide.work.height);
    // A hundred long titles, and what is under them is one short scroll away.
    expect(wide.checks.y - wide.issue.y).toBeLessThan(
      1.5 * (await page.evaluate(() => innerHeight)),
    );

    const fits = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= document.body.clientWidth);
    expect(await fits()).toBe(true);
    await page.setViewportSize(NARROW);
    await page.getByRole('combobox', { name: 'Repository' }).waitFor();
    const narrow = Object.values(await places());
    expect(new Set(narrow.map(({ x }) => x)).size).toBe(1);
    const tops = narrow.map(({ y }) => y);
    expect(tops).toEqual(tops.toSorted((a, b) => a - b));
    expect(await fits()).toBe(true);

    const list = await page.getByRole('combobox', { name: 'Repository' }).boundingBox();
    const add = await page.getByRole('button', { name: 'Aggiungi un repository' }).boundingBox();
    expect((list?.x ?? 0) + (list?.width ?? 0)).toBeLessThan(add?.x ?? 0);

    await page.getByRole('button', { name: 'Mostra le altre 98' }).click();
    const panel = page.getByRole('dialog', { name: 'Da valutare' });
    await expect.poll(() => panel.getByRole('link').count()).toBe(100);
    // It stays in sight at the end of the list, and gives the focus back.
    await panel.getByRole('link').last().scrollIntoViewIfNeeded();
    const close = panel.getByRole('button', { name: 'Chiudi', exact: true });
    const { y } = (await close.boundingBox({ timeout: 2_000 })) ?? { y: -1 };
    expect(y).toBeGreaterThan(0);
    await close.press('Enter');
    await panel.waitFor({ state: 'hidden' });
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.textContent))
      .toBe('Mostra le altre 98');
  });

  it('changes with the repository that is chosen, from the sidebar and from the list', async () => {
    const { page } = await withShop();
    await openForm(page, 'made-up-site');
    await confirm(page);
    const title = page.getByRole('heading', { level: 1 });
    await expect.poll(() => title.innerText()).toBe('made-up-site');
    await page.getByRole('button', { name: /^Tutti/ }).click();
    expect(await title.innerText()).toBe('Tutti i repository');
    expect(await station(page, 'Issue').innerText()).toContain('made-up-shop #100');
    await page.getByRole('button', { name: /^made-up-shop/ }).click();
    expect(await title.innerText()).toBe('made-up-shop');

    // Back from a profile the focus is on the menu, but not each time after that.
    const focused = () =>
      page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? 'none');
    await pressWhereDrawn(page, 'button', /^Azioni per/);
    await pressWhereDrawn(page, 'menuitem', 'Vedi il profilo');
    await page.getByRole('button', { name: 'Indietro' }).click();
    await expect.poll(focused).toBe('Azioni per acme/made-up-shop');
    await page.getByRole('button', { name: /^made-up-site/ }).press('Enter');
    await expect.poll(() => title.innerText()).toBe('made-up-site');
    await page.getByRole('button', { name: /^made-up-shop/ }).press('Enter');
    await expect.poll(() => title.innerText()).toBe('made-up-shop');
    expect(await focused()).toBe('none');

    await page.setViewportSize(NARROW);
    await pressWhereDrawn(page, 'combobox', 'Repository');
    await pressWhereDrawn(page, 'option', /made-up-site/);
    await expect.poll(() => title.innerText()).toBe('made-up-site');
  });
});
