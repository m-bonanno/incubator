import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ChangedFile, ReadChange } from '@monster-oven/core';
import type { Page } from 'playwright-core';
import { afterEach, expect, it } from 'vitest';
import {
  issueReply,
  mineOf,
  repository,
  SHA,
  withNext,
  type MadeUp,
} from '../../engine/src/fixtures/made-up-github.ts';
import { filesWith } from './files.ts';
import { cleanUp, NARROW, newFolder, openApp, pageOf, type OpenedApp } from './open-app.ts';
import { killAtOnce, leftAfter } from './processes.ts';
import { prepareClaude, type Closed, type Gives, type Scenario } from './stand-in/make.ts';

afterEach(cleanUp);

const TITLE = 'Fix the door';
const WALL = 'Paint the wall';
const shop = (body = 'Made-up words of the door.'): Scenario => {
  const one: MadeUp = {
    ...{ id: 7, name: 'acme/made-up-shop', ways: ['squash'] },
    branches: { main: { scripts: { lint: 'made-up-lint', test: 'made-up-test' } } },
    open: { issues: [TITLE, WALL] },
  };
  const door = { title: TITLE, body };
  return {
    mine: mineOf(one),
    ...withNext(repository(one), 7, [{ ...door, number: 100 }]),
    ...issueReply(7, 100, door),
    [`repositories/7/tarball/${SHA}`]: { body: { made: 'up' } },
  };
};

const LINES = '@@ -1 +1 @@\n-made-up before\n+made-up <b>after</b>';
const file = (path: string, more: Partial<ChangedFile> = {}): ChangedFile => ({
  ...{ path, is: 'changed', added: 1, removed: 1, lines: LINES },
  ...more,
});
const left = (tree: string, ...paths: string[]): { change: ReadChange } => ({
  change: { tree: tree.repeat(40), files: paths.map((path) => file(path)) },
});
const TEST = left('1', 'src/door.test.ts');
const CHANGE = left('2', 'src/door.test.ts', 'src/door.ts');
/** The test that Claude writes is red until the change is there. */
const red = { ['1'.repeat(40)]: ['test'] };
const QUESTION = {
  ...{ title: 'Door', question: 'Which side does it open?', why: 'It is made-up.' },
  options: [
    { label: 'To the left', description: 'As the others' },
    { label: 'To the right', description: '' },
  ],
};

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const heading = (page: Page, name: string) =>
  page.getByRole('heading', { name, exact: true }).waitFor({ timeout: 40_000 });
const open = (page: Page) => button(page, `Apri il lavoro su «${TITLE}»`);
const inList = (page: Page, name: string) =>
  page.getByRole('list', { name, exact: true }).getByRole('link').allInnerTexts();

/** An app whose repository has its checks confirmed, and one short issue in what comes next. */
async function prepared(gives: readonly Gives[], says: Closed = { red }) {
  const userData = await newFolder();
  await writeFile(join(userData, 'settings.json'), JSON.stringify({ language: 'it' }));
  const folder = await newFolder();
  const claude = await prepareClaude(folder, userData, gives, says);
  const app = await openApp({ github: shop(), userData });
  const page = await pageOf(app);
  await button(page, 'Aggiungi un repository').click();
  await page.getByRole('combobox', { name: 'Repository' }).fill('made-up-shop');
  await page.getByRole('option', { name: 'made-up-shop' }).click();
  await button(page, 'Conferma e aggiungi').click();
  await button(page, `Cosa fare di «${TITLE}»`).click();
  await page.getByRole('menuitem', { name: 'Leggi e metti in «Prossime»…' }).click();
  await page.getByRole('radio', { name: 'Breve' }).click();
  await button(page, 'Metti in «Prossime»').click();
  const containers = () => readdir(join(folder, 'containers'));
  const volumes = () => readdir(join(folder, 'volumes'));
  return { app, page, userData, claude, containers, volumes };
}

/** From its card to its page, by way of the checks that nobody has confirmed yet. */
async function start(page: Page, tries = false): Promise<void> {
  await button(page, `Inizia «${TITLE}»`).click();
  await page.getByText('Nessuno ha ancora confermato quali controlli').waitFor();
  await button(page, 'Vedi i suoi controlli').click();
  await button(page, 'Conferma').click();
  await heading(page, 'Da provare');
  if (tries) {
    await button(page, 'Prova i controlli').click();
    await heading(page, 'Tutti verdi');
  }
  await button(page, tries ? "Torna all'issue" : 'Indietro').click();
  await button(page, 'Inizia').click();
}

async function close(app: OpenedApp): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree)).toEqual([]);
}

it('does a short issue, from its button to the lines that changed', async () => {
  const { app, page, userData, claude, containers, volumes } = await prepared([TEST, CHANGE]);
  await start(page, true);
  await heading(page, 'Pronta da leggere');
  const steps = await page
    .getByRole('region', { name: 'I passi' })
    .getByRole('listitem')
    .allInnerTexts();
  expect(steps.map((one) => one.replaceAll(/\s+/g, ' ').trim())).toEqual([
    expect.stringMatching(/^Copia dei file .* Fatto$/),
    expect.stringMatching(/^Pacchetti da npm .* Fatto$/),
    expect.stringMatching(/^lint, senza cambiare niente .* Verde$/),
    expect.stringMatching(/^test, senza cambiare niente .* Verde$/),
    expect.stringMatching(/^Claude scrive il test .* Fatto$/),
    expect.stringMatching(/^Vedo il test fallire .* Fatto$/),
    expect.stringMatching(/^Claude scrive la modifica .* Fatto$/),
    expect.stringMatching(/^lint, con la modifica .* Verde$/),
    expect.stringMatching(/^test, con la modifica .* Verde$/),
    "Metto la modifica sul repository com'è adesso Non serviva",
    'Claude risolve il conflitto Non serviva',
    expect.stringMatching(/^Un altro Claude rilegge la modifica .* Fatto$/),
    'Vedo fallire di nuovo i test senza la modifica Non serviva',
    expect.stringMatching(/^lint, alla fine .* Verde$/),
    expect.stringMatching(/^test, alla fine .* Verde$/),
    expect.stringMatching(/^Claude scrive il testo della pull request .* Fatto$/),
  ]);
  await page.getByText('Non ha trovato niente da correggere.').waitFor();
  const text = page.getByRole('region', { name: 'Il testo della pull request' });
  expect(await text.innerText()).toMatch(
    /fix: made-up title\s+Made-up words of the change\.[^]*## How it was tried[^]*Closes #100/,
  );
  expect(await claude.heardByOthers()).toEqual([
    { does: 'review', text: '/self-review autoaccept base change' },
    { does: 'text', text: expect.stringMatching(/^\/handover /) as string },
  ]);
  // All but the text of the pull request, which is in the language of the repository.
  expect(await claude.languages()).toEqual(['it', 'it', 'it', 'none']);
  const heard = await claude.heard();
  expect(heard).toHaveLength(2);
  for (const text of heard) expect(text).toMatch(/^\/execute-plan-tasks /);

  await button(page, 'Le righe di src/door.ts').click();
  await page.getByText('+made-up <b>after</b>').waitFor();
  expect(await containers()).toEqual([]);

  // In Work and nowhere else, also when the app is opened again.
  await button(page, 'Indietro').click();
  await open(page).waitFor();
  expect(await open(page).evaluate((one) => one === document.activeElement)).toBe(true);
  expect(await inList(page, 'Da valutare')).toEqual([WALL]);
  await close(app);
  expect(await filesWith(userData, 'made-up before')).toEqual(['run.json']);
  expect(app.log()).not.toContain('made-up before');

  const again = await pageOf(await openApp({ github: shop(), userData }));
  await open(again).click();
  await heading(again, 'Pronta da leggere');
  expect(await claude.heard()).toHaveLength(2);
  await button(again, 'Butta il lavoro…').click();
  await button(again, 'Butta').click();
  await button(again, `Cosa fare di «${TITLE}»`).waitFor();
  expect(await open(again).count()).toBe(0);
  await expect.poll(volumes, { timeout: 20_000 }).toEqual([]);
});

it('stops at something serious that the review has left, until the person decides', async () => {
  const finding = { where: 'src/door.ts:1', why: 'Made-up <i>reason</i>', serious: true };
  const left = { ...finding, what: 'It never opens', is: 'left' } as const;
  const fixed = { ...finding, what: 'It opened twice', is: 'fixed' } as const;
  const review = [left, { ...left, what: 'It opens by itself' }].map((one) => ({
    ...{ findings: [fixed, one], notTried: '' },
  }));
  const { app, page, claude, volumes } = await prepared([TEST, CHANGE], {
    ...{ red, others: { review } },
  });
  await start(page);
  await page.getByText('La rilettura ha trovato una cosa grave').waitFor({ timeout: 40_000 });
  await page.getByText('It never opens').waitFor();
  await page.getByText('Made-up <i>reason</i>').first().waitFor();
  await button(page, 'Falla correggere').click();
  await page.getByText('It opens by itself').waitFor({ timeout: 40_000 });
  await button(page, 'Vai avanti lo stesso').click();
  await heading(page, 'Pronta da leggere');
  await page.getByText('Left as it is, src/door.ts:1: It opens by itself').waitFor();
  expect((await claude.heardByOthers()).map(({ does }) => does)).toEqual([
    ...['review', 'review', 'text'],
  ]);
  // What the two sessions had is gone, and the change is there.
  await expect.poll(volumes, { timeout: 20_000 }).toHaveLength(2);
  await close(app);
});

it('asks the person, and goes on with the same session from the answer', async () => {
  const { page, claude, volumes } = await prepared([QUESTION, TEST, CHANGE]);
  await start(page);
  await heading(page, QUESTION.question);
  const session = await volumes();
  await button(page, 'Indietro').click();
  await page.getByText('Una domanda per te').waitFor();
  await open(page).click();
  await page.getByRole('radio', { name: 'To the right' }).click();
  await button(page, 'Manda la risposta').click();
  await heading(page, 'Pronta da leggere');
  const heard = await claude.heard();
  expect(heard).toHaveLength(3);
  expect(heard[1]).toContain('To the right');
  await expect.poll(volumes, { timeout: 20_000 }).toEqual(session);
});

it('can be paused, and killed, and goes on only when the person says so', async () => {
  const { app, page, userData, claude, containers } = await prepared([
    ...['nothing ever', 'nothing ever', TEST, CHANGE],
  ] as Gives[]);
  await start(page);
  await page.getByText('Adesso: Claude scrive il test').waitFor({ timeout: 40_000 });
  await expect.poll(claude.heard).toHaveLength(1);
  await button(page, 'Metti in pausa').click();
  await page.getByText("L'hai messa in pausa").waitFor({ timeout: 20_000 });
  expect(await containers()).toEqual([]);

  await button(page, 'Riprendi').click();
  await expect.poll(claude.heard, { timeout: 40_000 }).toHaveLength(2);
  await killAtOnce([app.pid, (await app.enginePid()) ?? 0]);

  const again = await pageOf(await openApp({ github: shop(), userData }));
  await open(again).click();
  await again.getByText('Monster Oven si è chiuso mentre lavorava').waitFor();
  await expect.poll(containers, { timeout: 20_000 }).toEqual([]);
  expect(await claude.heard()).toHaveLength(2);
  await button(again, 'Riprendi').click();
  await heading(again, 'Pronta da leggere');
  expect(await claude.heard()).toHaveLength(4);
});

it('can be stopped: its issue goes back, its work stays, and the person says where to start from', async () => {
  const { page, claude, containers, volumes } = await prepared([
    ...[TEST, 'nothing ever', CHANGE, TEST, CHANGE],
  ] as Gives[]);
  const markAgain = async () => {
    await button(page, `Cosa fare di «${TITLE}»`).click();
    await page.getByRole('menuitem', { name: 'Leggi e metti in «Prossime»…' }).click();
    await page.getByRole('radio', { name: 'Breve' }).click();
    await button(page, 'Metti in «Prossime»').click();
    await button(page, `Inizia «${TITLE}»`).click();
    await page.getByText("C'è già un lavoro").waitFor();
  };
  await start(page);
  await expect.poll(claude.heard, { timeout: 40_000 }).toHaveLength(2);
  await button(page, 'Ferma').click();
  await page.getByText("L'issue non è più nel Lavoro").waitFor({ timeout: 20_000 });
  await expect.poll(containers, { timeout: 20_000 }).toEqual([]);
  const kept = await volumes();
  expect(kept).toHaveLength(2);

  await button(page, 'Indietro').click();
  expect(await inList(page, 'Da valutare')).toContain(TITLE);
  expect(await inList(page, 'Fermate, con il lavoro rimasto qui')).toEqual([TITLE]);
  await markAgain();
  await button(page, "Riprendi da dov'era").click();
  await heading(page, 'Pronta da leggere');
  expect(await claude.heard()).toHaveLength(3);
  await expect.poll(volumes, { timeout: 20_000 }).toEqual(kept);

  await button(page, 'Ferma').click();
  await heading(page, "L'hai fermata");
  await button(page, 'Indietro').click();
  await markAgain();
  await button(page, 'Ricomincia da capo…').click();
  await button(page, 'Cancella e ricomincia').click();
  await heading(page, 'Pronta da leggere');
  expect(await claude.heard()).toHaveLength(5);
  await expect.poll(volumes, { timeout: 20_000 }).toHaveLength(2);
  for (const one of kept) expect(await volumes()).not.toContain(one);
});

it('does not start when the text has changed on GitHub', async () => {
  const { app, page, claude } = await prepared([TEST, CHANGE]);
  await app.github.says(shop('Other made-up words.'));
  // The engine can see it before the press: then the issue goes back by itself.
  await start(page).catch(() => undefined);
  await expect
    .poll(() => page.locator('main').innerText())
    .toMatch(/testo è cambiato|Testo cambiato|non è più in «Prossime»/);
  expect(await claude.heard()).toEqual([]);
});

it('asks nothing of Claude when a check is red before any change', async () => {
  const prints = 'made-up mistake in <b>seeds</b>\n';
  const { page, claude } = await prepared([], { trial: { lint: { code: 1, prints } } });
  await start(page);
  await page
    .getByText("Non sono verdi sul repository com'è, senza questa modifica: lint.")
    .waitFor({ timeout: 40_000 });
  await page.getByText('made-up mistake in <b>seeds</b>').waitFor();
  expect(await claude.heard()).toEqual([]);
});

it('is whole by keyboard in a narrow window, with long words', async () => {
  const long = 'x'.repeat(95);
  const change = left('1', `src/${long}/${long}.test.ts`, '.github/workflows/made-up.yml');
  const { page } = await prepared([change]);
  const fits = () =>
    page.evaluate(() => document.documentElement.scrollWidth <= document.body.clientWidth);
  await page.setViewportSize(NARROW);
  await start(page);
  await page.getByText('Claude ha cambiato file che non deve toccare').waitFor({ timeout: 40_000 });
  expect(await fits()).toBe(true);
  const lines = button(page, `Le righe di src/${long}/${long}.test.ts`);
  await lines.press('Enter');
  await page.getByText('+made-up <b>after</b>').waitFor();
  expect(await fits()).toBe(true);
  await button(page, 'Butta il lavoro…').press('Enter');
  await button(page, 'Butta').press('Enter');
  await button(page, `Cosa fare di «${TITLE}»`).waitFor();
});
