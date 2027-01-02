import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { afterEach, expect, it } from 'vitest';
import {
  answered,
  checksRule,
  issueReply,
  mineOf,
  repository,
  SHA,
  withNext,
  type MadeUp,
  type MadeUpPull,
} from '../../engine/src/fixtures/made-up-github.ts';
import { toldOf } from '../../engine/src/fixtures/made-up-objects.cjs';
import { remoteWith, type Remote } from '../../engine/src/fixtures/made-up-remote.cjs';
import { cleanUp, NARROW, newFolder, openApp, pageOf } from './open-app.ts';
import { prepareClaude, type Scenario } from './stand-in/make.ts';

afterEach(cleanUp);

const TITLE = 'Fix the door';
const PULL = 'fix: open the door to the right';
const RUN = '3f9a1c2b-0000-4000-8000-000000000001';
const BRANCH = '100-fix-open-the-door-to-the-right-3f9a1c2b';
const BEFORE = { 'src/door.ts': 'left\n', 'README.md': 'Made up\n' };
const { told, tree } = toldOf(BEFORE, { ...BEFORE, 'src/door.ts': 'right\n' });

/** GitHub, with these pull requests open. */
const shop = (...pulls: readonly MadeUpPull[]) =>
  shopOf(remoteWith({ id: 7, files: BEFORE }), ...pulls);
function shopOf(remote: Remote, ...pulls: readonly MadeUpPull[]): Scenario {
  const one: MadeUp = {
    ...{ id: 7, name: 'acme/made-up-shop', ways: ['squash'] },
    branches: {
      main: {
        scripts: { lint: 'made-up-lint', test: 'made-up-test' },
        rules: [checksRule(['Tests'])],
      },
    },
    open: { issues: [TITLE], pulls },
  };
  const door = { title: TITLE, body: 'Made-up words of the door.' };
  return {
    mine: mineOf(one),
    ...withNext(repository(one), 7, [{ ...door, number: 100 }]),
    ...issueReply(7, 100, door),
    remote: { remote },
  };
}

/** A change that is ready, as the app keeps it. */
const ready = (body: string) => ({
  ...{ id: RUN, repository: 7, number: 100, title: TITLE, name: 'acme/made-up-shop' },
  ...{ url: 'https://github.com/acme/made-up-shop/issues/100', body: 'Made-up words of the door.' },
  ...{ base: 'main', commit: SHA, checks: ['lint', 'test'], at: 'ready' },
  steps: [
    ...['copy', 'packages', 'before lint', 'before test', 'test', 'fails', 'change'],
    ...['after lint', 'after test', 'review', 'fails again', 'last lint', 'last test', 'text'],
  ].map((step) => {
    const [, what = step, name] = /^(before|after|last) (.+)$/.exec(step) ?? [];
    return { what, ...(name && { name }), is: 'green', ms: 1_000 };
  }),
  ...{ filled: true, begun: true, told: false, missed: 0, tree },
  files: [{ path: 'src/door.ts', is: 'changed', added: 1, removed: 1, lines: '-left\n+right' }],
  pull: { title: PULL, body },
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const heading = (page: Page, name: string) =>
  page.getByRole('heading', { name, exact: true }).waitFor({ timeout: 40_000 });
const inList = (page: Page, name: string) =>
  page.getByRole('list', { name, exact: true }).getByRole('link').allInnerTexts();

const inFile = async (userData: string) =>
  (JSON.parse(await readFile(join(userData, 'run.json'), 'utf8')) as { runs: object[] }).runs;

/** As the person does on the page of the checks, which has tests of its own. */
async function confirmChecks(userData: string): Promise<void> {
  const path = join(userData, 'profiles.json');
  const kept = JSON.parse(await readFile(path, 'utf8')) as { repositories: object[] };
  const repositories = kept.repositories.map((one) => ({ ...one, ownChecks: ['lint', 'test'] }));
  await writeFile(path, JSON.stringify({ ...kept, repositories }));
}

/** An app that has a repository, and there a change that is ready. */
async function prepared(body: string) {
  const userData = await newFolder();
  await writeFile(join(userData, 'settings.json'), JSON.stringify({ language: 'it' }));
  const folder = await newFolder();
  await prepareClaude(folder, userData, [], { outgoing: told });
  const first = await openApp({ github: shop(), userData });
  const page = await pageOf(first);
  await button(page, 'Aggiungi un repository').click();
  await page.getByRole('combobox', { name: 'Repository' }).fill('made-up-shop');
  await page.getByRole('option', { name: 'made-up-shop' }).click();
  await button(page, 'Conferma e aggiungi').click();
  await button(page, `Leggi, poi inizia: ${TITLE}`).waitFor();
  await first.closeWindow();
  await confirmChecks(userData);
  await writeFile(
    join(userData, 'run.json'),
    JSON.stringify({ version: 1, runs: [ready(body)], gone: [] }),
  );
  return { userData, volumes: () => readdir(join(folder, 'volumes')) };
}

it('sends a change with one press, from Work to Your OK, and back to Work when it is in conflict', async () => {
  const { userData, volumes } = await prepared('Made-up words.\n\nCloses #100\n');
  const app = await openApp({ github: shop(), userData });
  const page = await pageOf(app);
  await button(page, `Leggi, poi mandala: ${TITLE}`).click();
  await page.getByText(`il tuo account GitHub «made-up-person», nel ramo ${BRANCH}`).waitFor();
  expect((await app.github.calls()).filter(({ args }) => args.includes('--method'))).toEqual([]);
  await button(page, 'Mandala su GitHub').click();
  await heading(page, 'La sua pull request è aperta');
  const remote = await app.github.remote();
  const { refs, commits, pulls } = remote;
  expect(Object.keys(refs)).toEqual(['main', BRANCH]);
  expect(commits[refs[BRANCH] ?? '']?.parents).toEqual([SHA]);
  expect(pulls).toMatchObject([
    { title: PULL, body: 'Made-up words.\n\nCloses #100\n', head: BRANCH, base: 'main' },
  ]);
  await button(page, 'Indietro').click();
  expect(await inList(page, 'PR appena aperte')).toEqual([PULL, 'Apri su GitHub']);
  await app.closeWindow();

  // GitHub is read at each start, and then once a minute: too long for a test to wait.
  const with300 = (word: string) =>
    shop({ number: 300, title: PULL, checks: [answered('Tests', word)], closes: [100] });
  const red = await openApp({ github: with300('FAILURE'), userData });
  const atRed = await pageOf(red);
  await expect.poll(() => inList(atRed, 'PR aperte')).toEqual([PULL]);
  await atRed.getByText('Tests (fallito)').waitFor();
  await atRed.getByText('Se una è rossa, aprila su GitHub').waitFor();
  await expect.poll(() => atRed.getByText('PR appena aperte').count()).toBe(0);
  await expect.poll(volumes, { timeout: 20_000 }).toEqual([]);
  await atRed.getByText('chiude #100').waitFor();
  expect(await atRed.getByRole('link', { name: TITLE }).count()).toBe(0);
  await red.closeWindow();

  const green = await openApp({ github: with300('SUCCESS'), userData });
  const atGreen = await pageOf(green);
  await expect.poll(() => inList(atGreen, 'PR che aspettano te')).toEqual([PULL]);
  await button(atGreen, 'Leggi, poi unisci: PR 300').waitFor();
  await green.closeWindow();

  const clash = { number: 300, title: PULL, mergeable: 'CONFLICTING', closes: [100] } as const;
  for (const one of pulls) one.conflict = true;
  const atClash = await pageOf(await openApp({ github: shopOf(remote, clash), userData }));
  await button(atClash, 'Falla risolvere a Claude…: PR 300').click();
  await heading(atClash, "È in conflitto con un'altra modifica");
  await button(atClash, 'Falla risolvere a Claude').click();
  // What Claude does of it, and what then goes to GitHub, has tests of its own.
  await atClash.getByText('made-up-shop, PR 300', { exact: true }).waitFor();
  await button(atClash, 'Indietro').click();
  await expect.poll(() => inList(atClash, 'Lavoro')).toEqual([PULL]);
  // Its pull request still closes the issue, so nobody is asked to do it again.
  expect(await button(atClash, `Cosa fare di «${TITLE}»`).count()).toBe(0);
});

it('stays on the page of what went out when GitHub lists it, and then leads to its card', async () => {
  const { userData } = await prepared('Made-up words.\n\nCloses #100\n');
  // In the list from the start: the work leaves as soon as it is there.
  const github = shop({
    number: 300,
    title: PULL,
    mine: true,
    closes: [100],
    checks: [answered('Tests')],
  });
  const page = await pageOf(await openApp({ github, userData }), NARROW);
  await button(page, `Leggi, poi mandala: ${TITLE}`).press('Enter');
  await button(page, 'Mandala su GitHub').press('Enter');
  const isThere = page.getByRole('heading', { name: 'La sua pull request è aperta', exact: true });
  await isThere.waitFor({ timeout: 40_000 });
  await expect.poll(() => inFile(userData), { timeout: 20_000 }).toEqual([]);
  // The page asks for the state every two seconds.
  await page.waitForTimeout(5_000);
  expect(await isThere.evaluate((one) => one === document.activeElement)).toBe(true);
  await page.getByText('È la PR 300 su GitHub').waitFor();
  expect(await page.getByRole('link', { name: 'Apri su GitHub: PR 300' }).count()).toBe(1);
  await button(page, 'Le righe di src/door.ts').press('Enter');
  await page.getByText('+right').waitFor();
  await button(page, 'Indietro').press('Enter');
  const card = button(page, 'Leggi, poi unisci: PR 300');
  await expect.poll(() => card.evaluate((one) => one === document.activeElement)).toBe(true);
});

it('stays too on that of a pull request in conflict that was updated', async () => {
  const { userData } = await prepared('Made-up words.\n\nCloses #100\n');
  const first = await openApp({ github: shop(), userData });
  const before = await pageOf(first);
  await button(before, `Leggi, poi mandala: ${TITLE}`).click();
  await button(before, 'Mandala su GitHub').click();
  await heading(before, 'La sua pull request è aperta');
  const remote = await first.github.remote();
  await first.closeWindow();

  const head = remote.refs[BRANCH] ?? '';
  const solved = [
    { files: ['src/door.ts'], words: 'Made up: both are kept', fixed: ['One', 'Two'] },
  ];
  const update = { ...ready('Made-up words.'), number: 300, title: PULL, solved };
  const runs = [{ ...update, onto: { branch: BRANCH, head } }];
  await writeFile(join(userData, 'run.json'), JSON.stringify({ version: 1, runs, gone: [] }));
  // In the list as it is once it is updated.
  const listed = { number: 300, title: PULL, mine: true, closes: [100], commit: 'b'.repeat(40) };
  const github = shopOf(remote, { ...listed, checks: [answered('Tests')] });
  const page = await pageOf(await openApp({ github, userData }));
  await button(page, `Leggi, poi mandala: ${PULL}`).click();
  await button(page, 'Aggiorna la pull request').click();
  await heading(page, 'La sua pull request è aggiornata');
  await expect.poll(() => inFile(userData), { timeout: 20_000 }).toEqual([]);
  await page.waitForTimeout(5_000);
  await page.getByText('È la PR 300 su GitHub').waitFor();
  await button(page, 'Indietro').click();
  await button(page, 'Leggi, poi unisci: PR 300').waitFor();
});

it('asks about what is private before anything leaves, in a narrow window too', async () => {
  const { userData } = await prepared('Ask mail@made-up.org\n\nCloses #100\n');
  const app = await openApp({ github: shop(), userData });
  const page = await pageOf(app, NARROW);
  await button(page, `Leggi, poi mandala: ${TITLE}`).press('Enter');
  await button(page, 'Mandala su GitHub').press('Enter');
  await page.getByText('Ho trovato un dato privato').waitFor({ timeout: 40_000 });
  await page.getByText('Un indirizzo email: mail@made-up.org').waitFor();
  await button(page, 'Non è privato: mandala su GitHub').waitFor();
  expect(await page.getByText('prima decidi cosa farne').count()).toBe(0);
  const writes = async () =>
    (await app.github.calls()).filter(({ args }) => args.includes('--method'));
  expect(await writes()).toEqual([]);
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.body.clientWidth,
  );
  expect(fits).toBe(true);
  await button(page, 'Non è privato: mandala su GitHub').press('Enter');
  await heading(page, 'La sua pull request è aperta');
  expect(await writes()).toHaveLength(2);
});
