import type { Page } from 'playwright-core';
import { afterEach, describe, expect, it } from 'vitest';
import {
  answered,
  checksRule,
  mineOf,
  repository,
  type MadeUp,
} from '../../engine/src/fixtures/made-up-github.ts';
import { filesWith } from './files.ts';
import { cleanUp, openApp, type OpenedApp } from './open-app.ts';
import { leftAfter } from './processes.ts';
import type { Scenario } from './stand-in/make.ts';

afterEach(cleanUp);

const TITLES = ['Made-up title of an issue', 'Made-up title of a change'];
const passed = [answered('Tests'), answered('Build')];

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
    .locator('ol[aria-label="Stazioni"] > li')
    .filter({ has: page.getByRole('heading', { name, exact: true }) });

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
  const page = await app.page();
  await openForm(page, 'made-up-shop');
  await confirm(page);
  await page.getByRole('link', { name: 'Made-up title of an issue' }).waitFor();
  return { app, page };
}

async function close(app: OpenedApp): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree, 10_000)).toEqual([]);
}

describe('what is open on GitHub', () => {
  it('is in its two stations, and a change is green only when it is', async () => {
    const { page } = await withShop();
    const issues = await station(page, 'Issue').innerText();
    expect(issues).toMatch(
      /#100\s+Another <b>one<\/b>\s+#99\s+Le più nuove: 2 di 118\s+Letto alle/,
    );

    const lines = station(page, 'Controlli').getByRole('listitem');
    const texts = (await lines.allInnerTexts()).map((text) => text.split(/\s*\n\s*/));
    expect(texts).toEqual([
      ['Made-up title of a change', 'PR 200, di made-up-person', 'Verde'],
      ['It breaks', 'PR 199, di made-up-person', 'Rossa: Tests (fallito)'],
      ['Half way', 'PR 198, di made-up-person', 'Bozza', 'In attesa: Tests. Non partiti: Build'],
      ['Update a tool', 'PR 197, di dependabot', 'In attesa. Non partiti: Build'],
      ['Not all told', 'PR 196, di made-up-person', expect.stringMatching(/^Non si sa: /)],
      [
        'Still tried',
        'PR 195, di made-up-person',
        'Conflitto: non si sa ancora',
        expect.stringMatching(/^Non si sa ancora: /),
      ],
      ['It clashes', 'PR 194, di made-up-person', 'In conflitto', 'Verde'],
      ['For later', 'PR 193, di made-up-person', expect.stringMatching(/^Va nel ramo next/)],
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
      for (const other of ['https://github.com.example.com/', 'http://github.com/', 'file:///C:/'])
        window.open(other);
    });
    await page.getByRole('link', { name: 'It breaks' }).press('Enter');
    await expect.poll(opened).toEqual([issue, 'https://github.com/acme/made-up-shop/pull/199']);
    expect(page.url()).toBe(address);
    expect(app.electron.windows()).toHaveLength(1);
  });

  it('is never written on the disk nor in the log', async () => {
    const { app } = await withShop();
    await close(app);
    expect(await filesWith(app.userData, 'made-up-shop')).toEqual(['profiles.json']);
    for (const title of TITLES) {
      expect(await filesWith(app.userData, title)).toEqual([]);
      expect(app.log()).not.toContain(title);
    }
    expect(app.log()).toContain('The engine listens');
  });
});

describe('when GitHub cannot be read any more', () => {
  it('keeps what was read with its time, and calls nothing else empty', async () => {
    const { app, page } = await withShop();
    await openForm(page, 'made-up-site');
    await app.github.says(NO_NETWORK);
    await confirm(page);
    await page.getByText('GitHub non si raggiunge').waitFor();
    for (const name of ['Issue', 'Controlli']) {
      const text = await station(page, name).innerText();
      expect(text).toMatch(/Letto alle \d\d:\d\d\s+acme\/made-up-site\s+Non ancora letto$/);
      expect(text).not.toContain('Vuota');
    }
    await page.getByRole('link', { name: 'Made-up title of a change' }).waitFor();
    await close(app);

    const again = await openApp({ github: NO_NETWORK, userData: app.userData });
    const opened = await again.page();
    await opened.getByText('GitHub non si raggiunge').waitFor();
    for (const name of ['Issue', 'Controlli']) {
      const text = await station(opened, name).innerText();
      expect(text.match(/Non ancora letto/g)).toHaveLength(2);
      expect(text).not.toMatch(/Vuota|Letto alle/);
    }
  });
});
