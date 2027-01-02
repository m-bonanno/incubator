import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkRun,
  checksRule,
  mineOf,
  pullRequestRule,
  repository,
  type MadeUp,
} from '../../engine/src/fixtures/made-up-github.ts';
import { filesWith } from './files.ts';
import { cleanUp, NARROW, openApp, pageOf, type OpenedApp } from './open-app.ts';
import { pressWhereDrawn } from './press.ts';
import { leftAfter } from './processes.ts';
import type { Reply, Scenario } from './stand-in/make.ts';

afterEach(cleanUp);

const SHOP: MadeUp = {
  id: 7,
  name: 'acme/made-up-shop',
  branches: {
    main: {
      rules: [
        checksRule(['Tests', 'Build']),
        pullRequestRule({ required_approving_review_count: 1 }),
      ],
      seen: [[checkRun('Tests'), checkRun('Coverage')]],
    },
    dev: { seen: [[checkRun('Coverage')]] },
  },
};
const SITE: MadeUp = {
  id: 8,
  name: 'acme/made-up-site',
  ways: ['rebase'],
  branches: { main: { seen: [[checkRun('Links')]] } },
};
const github = (...all: MadeUp[]): Scenario => ({
  mine: mineOf(...all),
  ...Object.fromEntries(all.flatMap((one) => Object.entries(repository(one)))),
});

const ADD = 'Aggiungi un repository';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const line = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Repository' }).getByRole('listitem').filter({ hasText: name });
/** The value beside a name in "Dette da GitHub". */
const told = (page: Page, name: string) =>
  page
    .locator('dl > div')
    .filter({ has: page.getByText(name, { exact: true }) })
    .locator('dd');

/** In the menu beside the name of the repository. */
async function act(page: Page, name: string): Promise<void> {
  await pressWhereDrawn(page, 'button', /^Azioni per/);
  await pressWhereDrawn(page, 'menuitem', name);
}

async function stations(app: OpenedApp, size?: typeof NARROW): Promise<Page> {
  const page = await pageOf(app, size);
  await page.getByRole('list', { name: 'Stazioni' }).waitFor();
  return page;
}

async function openForm(page: Page, name: string): Promise<void> {
  await button(page, ADD).click();
  await page.getByRole('combobox', { name: 'Repository' }).fill(name);
  await pressWhereDrawn(page, 'option', new RegExp(name));
  await page.getByRole('heading', { name: 'Da controllare' }).waitFor();
}

async function pick(page: Page, field: string, option: string): Promise<void> {
  await pressWhereDrawn(page, 'combobox', field);
  await pressWhereDrawn(page, 'option', new RegExp(option));
}

async function add(page: Page, name: string, way?: string): Promise<void> {
  await openForm(page, name);
  if (way !== undefined) await pick(page, 'Come si unisce', way);
  await button(page, 'Conferma e aggiungi').click();
  await line(page, name).waitFor();
}

async function close(app: OpenedApp): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree)).toEqual([]);
}

describe('adding a repository', () => {
  it('shows each one that cannot be chosen, with the reason', async () => {
    const reasons: [string, Partial<MadeUp>, string][] = [
      ['old', { listed: { isArchived: true } }, 'archiviato'],
      ['quiet', { listed: { hasIssuesEnabled: false } }, 'le issue sono spente'],
      ['closed', { listed: { hasPullRequestsEnabled: false } }, 'le pull request sono spente'],
      ['new', { listed: { isEmpty: true, defaultBranchRef: null } }, 'vuoto'],
      ['theirs', { permission: 'TRIAGE' }, 'il tuo account non può scriverci'],
    ];
    const all = reasons.map(([name, change], at) => ({
      id: at + 20,
      name: `acme/${name}`,
      ...change,
    }));
    const app = await openApp({ github: github(SITE, ...all) });
    const page = await stations(app);
    await add(page, 'made-up-site');

    await button(page, ADD).click();
    await page.getByRole('combobox', { name: 'Repository' }).fill('acme');
    const options = page.getByRole('option');
    expect(await options.allInnerTexts()).toEqual([
      'acme/made-up-site — già aggiunto',
      ...reasons.map(([name, , words]) => `acme/${name} — ${words}`),
    ]);
    for (const option of await options.all()) {
      expect(await option.getAttribute('aria-disabled')).toBe('true');
    }
    await options.first().click({ force: true });
    expect(await page.locator('h1').innerText()).toBe(ADD);
    expect(await options.count()).toBe(6);
  });

  it('adds nothing before it is confirmed, and keeps what was confirmed', async () => {
    const first = await openApp({ github: github(SHOP) });
    const { userData } = first;
    let page = await stations(first);
    await openForm(page, 'up-sh');
    await pick(page, 'Come si unisce', 'Un commit per PR');
    await close(first);

    const second = await openApp({ github: github(SHOP), userData });
    page = await stations(second);
    await page.getByText('Aggiungi il primo repository').waitFor();
    await openForm(page, 'made-up-shop');
    await pick(page, 'Come si unisce', 'Commit di unione');
    await pick(page, 'Quando esce una versione', 'A mano');
    await button(page, 'Aggiungi un controllo').click();
    await page.getByRole('checkbox', { name: 'Coverage' }).click();
    await button(page, 'Conferma e aggiungi').click();
    await line(page, 'made-up-shop').waitFor();
    await page.getByText('Aggiornato alle').waitFor();
    expect(await page.getByRole('heading', { level: 1 }).innerText()).toBe('made-up-shop');
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('H1');
    const boxes = page.getByRole('list', { name: 'Stazioni' }).getByRole('listitem');
    // What was merged is read after what is open.
    await expect
      .poll(() => boxes.allInnerTexts())
      .toEqual([
        expect.stringMatching(/^Issue\s.*\sNessuna issue aperta$/s),
        expect.stringMatching(/^Preparazione\s.*\sQuesta parte non c'è ancora\.$/s),
        expect.stringMatching(/^Lavoro\s.*\sNiente qui$/s),
        expect.stringMatching(/^Controlli\s.*\sNessuna PR aperta$/s),
        expect.stringMatching(/^Il tuo OK\s.*\sNessuna PR aspetta te$/s),
        expect.stringMatching(
          /^Unite e rilasciate\s+La versione la fai uscire tu\s+Nessuna PR unita$/s,
        ),
      ]);
    await close(second);

    const third = await openApp({ github: github(SHOP), userData });
    page = await stations(third);
    await act(page, 'Vedi il profilo');
    await page.getByRole('heading', { name: 'Il profilo di acme/made-up-shop' }).waitFor();
    await page.getByRole('heading', { name: 'Le tue scelte' }).waitFor();
    expect(await page.getByText('Confermato', { exact: true }).count()).toBe(5);
    const chosen = (name: string) => page.getByRole('combobox', { name });
    expect(await chosen('Come si unisce').innerText()).toBe('Commit di unione');
    expect(await chosen('Quando esce una versione').innerText()).toBe('A mano');
    expect(await chosen('Ramo di base').inputValue()).toBe('main');
    await button(page, 'Aggiungi un controllo').click();
    expect(await page.getByRole('checkbox', { name: 'Coverage' }).isChecked()).toBe(true);
  });

  it('gives each of two its own profile, and reads another base again', async () => {
    const app = await openApp({ github: github(SHOP, SITE) });
    const page = await stations(app);
    await openForm(page, 'made-up-shop');
    expect(await told(page, 'Approvazioni richieste').innerText()).toBe('1');
    expect(await told(page, 'Controlli richiesti').innerText()).toMatch(/^2\s/);
    await pick(page, 'Come si unisce', 'Un commit per PR');

    await page.getByRole('combobox', { name: 'Ramo di base' }).fill('dev');
    await page.getByRole('option', { name: 'dev' }).click();
    await page.getByText('Il ramo non ha protezioni.').waitFor();
    expect(await told(page, 'Approvazioni richieste').innerText()).toBe('Nessuna');
    expect(await told(page, 'Controlli richiesti').innerText()).toBe('Nessuno');
    // The way chosen holds there too.
    await button(page, 'Conferma e aggiungi').click();
    await line(page, 'made-up-shop').waitFor();

    await openForm(page, 'made-up-site');
    expect(await told(page, 'Come si unisce').innerText()).toBe('Tutti i commit, in fila');
    await button(page, 'Conferma e aggiungi').click();
    await line(page, 'made-up-site').waitFor();

    const CHOSEN = { checks: [], release: { how: 'never' }, names: 'conventional' };
    const { repositories } = JSON.parse(
      await readFile(join(app.userData, 'profiles.json'), 'utf8'),
    ) as { repositories: { name: string; profile: { choices: unknown } }[] };
    expect(repositories.map(({ name, profile }) => [name, profile.choices])).toEqual([
      ['acme/made-up-shop', { ...CHOSEN, base: 'dev', way: 'squash' }],
      ['acme/made-up-site', { ...CHOSEN, base: 'main' }],
    ]);

    // Only reads: no call has a method, and GraphQL was asked for queries alone.
    const calls = await app.github.calls();
    expect(calls.length).toBeGreaterThan(10);
    for (const { args, input } of calls) {
      expect(args.join(' ')).toMatch(
        /^(graphql --include --hostname github\.com --input -|--include --hostname github\.com repositories\/\d+\/\S+)$/,
      );
      if (input !== undefined) expect(JSON.parse(input)).toMatchObject({ query: /^query / });
    }
  });

  it('can be done with the keyboard alone, and the focus goes where the person is', async () => {
    const app = await openApp({ github: github(SHOP) });
    const page = await stations(app);
    const focused = () => page.evaluate(() => document.activeElement?.textContent);
    const press = (key: string) => page.keyboard.press(key);
    /** Goes on with Tab to the control with this name. */
    const tabTo = async (role: 'button' | 'combobox', name: string) => {
      const wanted = page.getByRole(role, { name, exact: true });
      for (let step = 0; step < 15; step += 1) {
        if (await wanted.evaluate((one) => one === document.activeElement)) return;
        await press('Tab');
      }
      throw new Error(`Tab does not reach ${name}`);
    };

    await tabTo('button', ADD);
    await press('Enter');
    await expect.poll(focused).toBe(ADD);
    await tabTo('combobox', 'Repository');
    await page.keyboard.type('shop');
    await page.getByRole('option', { name: 'made-up-shop' }).waitFor();
    await press('Enter');
    await expect.poll(focused).toBe('Aggiungi acme/made-up-shop');
    await page.getByRole('heading', { name: 'Da controllare' }).waitFor();
    await tabTo('combobox', 'Come si unisce');
    await press('Enter');
    await page.getByRole('option', { name: 'Un commit per PR' }).waitFor();
    await press('ArrowDown');
    await press('Enter');
    await tabTo('button', 'Conferma e aggiungi');
    await press('Enter');
    await line(page, 'made-up-shop').waitFor();
    await expect.poll(focused).toBe('made-up-shop');

    await page.reload();
    const menu = 'Azioni per acme/made-up-shop';
    const onMenu = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    const onItem = (name: string) =>
      expect
        .poll(async () => {
          if ((await focused()) !== name) await press('ArrowDown');
          return focused();
        })
        .toBe(name);
    await tabTo('button', menu);
    await press('Enter');
    await onItem('Vedi il profilo');
    await press('Enter');
    await page.getByRole('heading', { name: 'Il profilo di' }).waitFor();
    await tabTo('button', 'Indietro');
    await press('Enter');
    await expect.poll(onMenu).toBe(menu);
    await press('Enter');
    await onItem('Togli');
    await press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Togliere acme/made-up-shop?' });
    await dialog.waitFor();
    await press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await expect.poll(onMenu).toBe(menu);
    await press('Enter');
    await onItem('Togli');
    await press('Enter');
    await dialog.waitFor();
    const takeOff = dialog.getByRole('button', { name: 'Togli' });
    for (let step = 0; step < 5; step += 1) {
      if (await takeOff.evaluate((one) => one === document.activeElement)) break;
      await press('Tab');
    }
    await press('Enter');
    await page.getByText('Aggiungi il primo repository').waitFor();
    await expect.poll(focused).toBe(ADD);
  });
});

describe('in a narrow page', () => {
  it('a repository is added, chosen and taken off, with nothing out of sight', async () => {
    const page = await stations(await openApp({ github: github(SHOP, SITE) }), NARROW);
    const title = page.getByRole('heading', { level: 1 });
    const fits = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= document.body.clientWidth);

    await openForm(page, 'made-up-shop');
    expect(await fits()).toBe(true);
    await pick(page, 'Come si unisce', 'Un commit per PR');
    await button(page, 'Conferma e aggiungi').click();
    await expect.poll(() => title.innerText()).toBe('made-up-shop');
    expect(await page.getByRole('list', { name: 'Repository' }).count()).toBe(0);
    await openForm(page, 'made-up-site');
    await button(page, 'Conferma e aggiungi').click();
    await expect.poll(() => title.innerText()).toBe('made-up-site');
    expect(await fits()).toBe(true);

    for (const [option, words] of [
      ['Tutti', 'Tutti i repository'],
      ['made-up-shop', 'made-up-shop'],
    ] as const) {
      await pick(page, 'Repository', option);
      await expect.poll(() => title.innerText()).toBe(words);
    }
    for (const left of ['made-up-site', 'Aggiungi il primo repository']) {
      await act(page, 'Togli');
      await page.getByRole('dialog').getByRole('button', { name: 'Togli' }).click();
      await expect.poll(() => title.innerText()).toBe(left);
    }
    expect(await fits()).toBe(true);
  });
});

describe('what is kept on the computer', () => {
  it('is in one file, and in none after it is taken off', async () => {
    const names = ['made-up-shop', 'Made-up check'];
    const app = await openApp({
      github: github({
        ...SHOP,
        branches: { main: { rules: [checksRule(['Made-up check'])] } },
      }),
    });
    const { userData } = app;
    const page = await stations(app);
    await add(page, 'made-up-shop', 'Un commit per PR');
    await close(app);
    for (const name of names) expect(await filesWith(userData, name)).toEqual(['profiles.json']);

    const again = await openApp({ github: github(SHOP), userData });
    const opened = await stations(again);
    await act(opened, 'Togli');
    await opened.getByRole('dialog').getByRole('button', { name: 'Togli' }).click();
    await opened.getByText('Aggiungi il primo repository').waitFor();
    await close(again);
    for (const name of names) expect(await filesWith(userData, name)).toEqual([]);
  });

  it('is never written over when it cannot be read, and comes back by itself', async () => {
    const app = await openApp({ github: github(SHOP) });
    const { userData } = app;
    await add(await stations(app), 'made-up-shop', 'Un commit per PR');
    await close(app);

    const file = join(userData, 'profiles.json');
    await rename(file, join(userData, 'aside.json'));
    await writeFile(file, '{ "made up');
    const again = await openApp({ github: github(SHOP), userData });
    const page = await pageOf(again);
    await page.getByText('I profili salvati non si possono leggere').waitFor();
    expect(await page.locator('main').innerText()).toContain(file);
    expect(await page.locator('body').innerText()).not.toMatch(
      /primo repository|Niente qui|Nessun/,
    );
    expect(await page.locator('button').allInnerTexts()).toEqual(['Italiano']);
    expect(await readFile(file, 'utf8')).toBe('{ "made up');

    await rm(file);
    await mkdir(file);
    await page.waitForTimeout(2_500);
    expect(await page.locator('button').allInnerTexts()).toEqual(['Italiano']);

    await rm(file, { recursive: true });
    await rename(join(userData, 'aside.json'), file);
    await line(page, 'made-up-shop').waitFor();
  });
});

describe('when GitHub cannot be read', () => {
  it('says each reason, and goes on once its cause is gone', async () => {
    const all = (reply: Reply): Scenario => ({ '*': reply });
    const app = await openApp({ github: all({ exit: 4 }) });
    const page = await stations(app);
    await button(page, ADD).click();
    const says = page.getByRole('status');
    await expect.poll(() => says.innerText()).toContain('gh non è collegato');

    const reasons: [Reply, string][] = [
      [{ status: 401, body: { message: 'made up' } }, "GitHub non accetta l'accesso di gh"],
      [{ exit: 1, stderr: 'failed to create root command: made up' }, 'gh auth status'],
      [{ exit: 1, stderr: 'made up' }, 'GitHub non si raggiunge'],
      [
        { status: 403, headers: { 'X-Ratelimit-Remaining': '0' }, body: { message: 'made up' } },
        'Si può riprovare dalle',
      ],
      [{ status: 418, body: { message: 'made up' } }, 'Monster Oven non sa perché'],
    ];
    for (const [reply, words] of reasons) {
      await app.github.says(all(reply));
      await button(page, 'Riprova').click();
      await expect.poll(() => says.innerText()).toContain(words);
    }
    await app.github.says(github(SHOP));
    await button(page, 'Riprova').click();
    await page.getByRole('combobox', { name: 'Repository' }).waitFor();

    // And the same for one repository, once it is chosen.
    await app.github.says(all({ exit: 1, stderr: 'made up' }));
    await page.getByRole('combobox', { name: 'Repository' }).fill('shop');
    await page.getByRole('option', { name: 'made-up-shop' }).click();
    await expect.poll(() => says.innerText()).toContain('GitHub non si raggiunge');
    await app.github.says({ mine: mineOf(SHOP) });
    await button(page, 'Riprova').click();
    await expect.poll(() => says.innerText()).toContain('GitHub non trova più questo repository');
    await app.github.says(github(SHOP));
    await button(page, 'Riprova').click();
    await page.getByRole('heading', { name: 'Da controllare' }).waitFor();
  });

  it('says that gh is not there, and where to find it', async () => {
    const page = await stations(await openApp());
    await button(page, ADD).click();
    await expect.poll(() => page.getByRole('status').innerText()).toContain('cli.github.com');
    expect(await button(page, 'Riprova').isVisible()).toBe(true);
  });
});
