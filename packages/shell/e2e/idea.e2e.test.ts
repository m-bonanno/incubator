import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import type { Asked, Proposed } from '@monster-oven/core';
import type { Page } from 'playwright-core';
import { afterEach, expect, it } from 'vitest';
import { mineOf, repository, type MadeUp } from '../../engine/src/fixtures/made-up-github.ts';
import { filesWith, savedNewIdea } from './files.ts';
import { cleanUp, NARROW, newFolder, openApp, pageOf, type OpenedApp } from './open-app.ts';
import { pressWhereDrawn } from './press.ts';
import { killAtOnce, leftAfter } from './processes.ts';
import { prepareClaude, type Scenario } from './stand-in/make.ts';

afterEach(cleanUp);

const SHOP: MadeUp = { id: 7, name: 'acme/made-up-shop', ways: ['squash'] };
const github: Scenario = {
  mine: mineOf(SHOP),
  ...repository(SHOP),
  'repositories/7/tarball/main': { body: { made: 'up' } },
  'repositories/7/issues': { issues: true },
};

const IDEA = 'Vorrei scambiare i semi con i vicini';
const who: Asked = {
  title: 'Scambio di semi tra vicini',
  question: 'Chi può vedere i semi che offri?',
  why: 'Niente elenco pubblico.',
  options: [
    { label: 'Solo chi inviti tu', description: 'Con un link.' },
    { label: 'Chi abita vicino', description: '' },
  ],
};
const pay: Asked = { ...who, question: 'Si paga qualcosa?', options: who.options.slice(0, 1) };
const issues: Proposed = {
  title: 'Scambio di semi tra vicini',
  issues: [
    { title: 'Elenco dei semi da offrire', body: 'Chi ha semi in più li scrive.', after: [] },
    {
      title: 'Invita un vicino con un link',
      body: 'Dopo #{1}.\n\n- [ ] Il link scade',
      after: [1],
    },
  ],
  existing: [],
  none: '',
};

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

/** An app with one repository, whose Claude gives these. */
async function open(
  gives: Parameters<typeof prepareClaude>[2],
  says?: Parameters<typeof prepareClaude>[3],
) {
  const userData = await newFolder();
  await writeFile(join(userData, 'settings.json'), JSON.stringify({ language: 'it' }));
  const claude = await prepareClaude(await newFolder(), userData, gives, says);
  const app = await openApp({ github, userData });
  const page = await pageOf(app);
  await button(page, 'Aggiungi un repository').click();
  await page.getByRole('combobox', { name: 'Repository' }).fill('made-up-shop');
  await pressWhereDrawn(page, 'option', /made-up-shop/);
  await button(page, 'Conferma e aggiungi').click();
  await button(page, 'Nuova idea').waitFor();
  return { app, page, claude, userData };
}
async function write(page: Page): Promise<void> {
  await button(page, 'Nuova idea').click();
  await page.getByRole('textbox', { name: 'La tua idea' }).fill(IDEA);
}
/** The page asks how things are every two seconds. */
const canBegin = (page: Page) =>
  expect.poll(() => button(page, 'Parlane con Claude').isEnabled(), { timeout: 15_000 }).toBe(true);
async function close(app: OpenedApp): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree)).toEqual([]);
}
const created = async (app: OpenedApp) =>
  (await app.github.calls())
    .filter(({ args }) => args.includes('--method'))
    .map(({ input = '' }) => JSON.parse(input) as { title: string; body: string });

it('goes from an idea to the issues on GitHub, and leaves nothing behind', async () => {
  const { app, page, claude, userData } = await open([who, pay, issues]);
  await write(page);
  await canBegin(page);
  await button(page, 'Parlane con Claude').click();

  await heading(page, who.question).waitFor();
  expect(await button(page, 'Manda la risposta').isEnabled()).toBe(false);
  await page.getByRole('radio', { name: 'Solo chi inviti tu (consigliata)' }).click();
  await button(page, 'Manda la risposta').click();

  await heading(page, pay.question).waitFor();
  // The button that was pressed is gone: the keyboard goes on from the new question.
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe(pay.question);
  await page.getByRole('textbox', { name: 'La tua risposta' }).fill('/no, è uno <b>scambio</b>');
  expect(await page.getByRole('radio', { name: "Un'altra risposta" }).isChecked()).toBe(true);
  await button(page, 'Manda la risposta').click();

  await heading(page, '2 issue da leggere').waitFor();
  await page.getByText('Dopo «Elenco dei semi da offrire».').waitFor();
  expect(await page.getByRole('checkbox', { name: 'Da fare' }).count()).toBe(1);
  expect(await created(app)).toEqual([]);
  await button(page, 'Crea le 2 issue').dblclick();

  await heading(page, 'Sono nate 2 issue').waitFor();
  const links = page.getByRole('link', { name: /^Apri #/ });
  expect(await links.evaluateAll((all) => all.map((one) => one.getAttribute('href')))).toEqual(
    [201, 202].map((number) => `https://github.com/acme/made-up-shop/issues/${String(number)}`),
  );
  const made = await created(app);
  expect(made.map(({ title }) => title)).toEqual(issues.issues.map(({ title }) => title));
  expect(made[1]?.body).toMatch(/^Dopo #201\.\n\n- \[ \] Il link scade\n\n<!-- monster-oven: /);
  expect(await claude.heard()).toEqual([
    `/grill-me ${IDEA}`,
    'The person answers:\n\nSolo chi inviti tu',
    'The person answers:\n\n/no, è uno <b>scambio</b>',
  ]);

  await button(page, 'Fatto').click();
  await button(page, 'Nuova idea').waitFor();
  await expect.poll(() => readdir(join(userData, 'ideas'))).toEqual([]);
  await close(app);
  for (const words of [IDEA, who.question, 'Elenco dei semi'])
    expect(await filesWith(userData, words)).toEqual([]);
  expect(app.log()).not.toContain('semi');
});

it('has Claude ask in the language of the app, also when it is changed between two questions', async () => {
  const { page, claude } = await open([who, pay]);
  await write(page);
  await canBegin(page);
  await button(page, 'Parlane con Claude').click();
  await heading(page, who.question).waitFor();
  // The language is chosen on the first page.
  await button(page, 'Indietro').click();
  await pressWhereDrawn(page, 'button', 'Lingua: Italiano');
  await pressWhereDrawn(page, 'menuitemradio', 'English');
  await button(page, `Open: ${who.title}`).click();
  await page.getByRole('radio', { name: 'Solo chi inviti tu (recommended)' }).click();
  await button(page, 'Send the answer').click();
  await heading(page, pay.question).waitFor();
  expect(await claude.languages()).toEqual(['it', 'en']);
});

it('has the same question when the app is closed and opened again, and goes on', async () => {
  const { app, page, userData } = await open([who, issues]);
  await write(page);
  await button(page, 'Parlane con Claude').click();
  await heading(page, who.question).waitFor();
  await close(app);

  const again = await openApp({ github, userData });
  const opened = await pageOf(again);
  await opened.getByText('Una domanda ti aspetta').waitFor();
  await opened.getByRole('button', { name: `Apri: ${who.title}` }).click();
  await heading(opened, who.question).waitFor();
  await button(opened, 'Prepara le issue').click();
  await heading(opened, '2 issue da leggere').waitFor();

  await button(opened, "Butta l'idea…").click();
  await opened.getByRole('dialog').getByRole('button', { name: 'Butta' }).click();
  await button(opened, 'Nuova idea').waitFor();
  expect(await opened.getByText('Idee in corso').count()).toBe(0);
  expect(await created(again)).toEqual([]);
  await expect.poll(() => readdir(join(userData, 'ideas'))).toEqual([]);
});

it('makes the closed environment first when it is not there, and keeps what was written', async () => {
  const { page } = await open(['nothing ever'], { prepared: false });
  await write(page);
  await button(page, "Prepara l'ambiente").click();
  await canBegin(page);
  await button(page, 'Indietro').click();
  await button(page, 'Nuova idea').click();
  expect(await page.getByRole('textbox', { name: 'La tua idea' }).inputValue()).toBe(IDEA);
  await button(page, 'Parlane con Claude').click();
  await page.getByText('Claude legge i file e le issue del repository').waitFor();
});

async function kill(app: OpenedApp): Promise<void> {
  const engine = await app.enginePid();
  if (engine === undefined) throw new Error('No engine');
  await killAtOnce([app.pid, engine]);
}
const words = (page: Page, name: string) => page.getByRole('textbox', { name });

it('loses nothing of what is written, with "Back" and when it is killed', async () => {
  const { app, page, userData } = await open([who]);
  await write(page);
  await canBegin(page);
  await button(page, 'Parlane con Claude').click();
  await heading(page, who.question).waitFor();
  await page.getByRole('radio', { name: 'Chi abita vicino' }).click();
  await words(page, 'La tua risposta').fill('ma solo se ha un or');
  await button(page, 'Indietro').click();
  await page.getByRole('button', { name: `Apri: ${who.title}` }).click();
  expect(await words(page, 'La tua risposta').inputValue()).toBe('ma solo se ha un or');

  await button(page, 'Indietro').click();
  await button(page, 'Nuova idea').click();
  await words(page, 'La tua idea').fill("Un'altra idea scritta a me");
  await expect.poll(() => savedNewIdea(userData)).toContain('scritta a me');
  await kill(app);

  const again = await openApp({ github, userData });
  const opened = await pageOf(again);
  await button(opened, 'Nuova idea').click();
  expect(await words(opened, 'La tua idea').inputValue()).toBe("Un'altra idea scritta a me");
  await button(opened, 'Indietro').click();
  await opened.getByRole('button', { name: `Apri: ${who.title}` }).click();
  expect(await words(opened, 'La tua risposta').inputValue()).toBe('ma solo se ha un or');
  expect(await opened.getByRole('radio', { name: 'Chi abita vicino' }).isChecked()).toBe(true);
});

it('keeps the issues and the change while Claude is not ready, and makes it when it is', async () => {
  const { app, page, userData } = await open([issues]);
  await write(page);
  await canBegin(page);
  await button(page, 'Parlane con Claude').click();
  await heading(page, '2 issue da leggere').waitFor();
  await close(app);

  const changed = { ...issues, issues: issues.issues.slice(0, 1) };
  const claude = await prepareClaude(await newFolder(), userData, [changed], { signedIn: false });
  const again = await openApp({ github, userData });
  const opened = await pageOf(again);
  const toIssues = () => opened.getByRole('button', { name: `Apri: ${issues.title}` }).click();
  await toIssues();
  await words(opened, 'Vuoi cambiare qualcosa?').fill('Fanne una sola');
  await button(opened, 'Chiedi a Claude di cambiarle').click();
  await button(opened, 'Accedi a Claude').waitFor();
  await heading(opened, '2 issue da leggere').waitFor();
  expect(await words(opened, 'Vuoi cambiare qualcosa?').inputValue()).toBe('Fanne una sola');
  expect(await button(opened, 'Crea le 2 issue').isEnabled()).toBe(true);

  await claude.says({});
  await button(opened, 'Indietro').click();
  await toIssues();
  await button(opened, 'Accedi a Claude').waitFor({ state: 'hidden' });
  expect(await opened.getByText('Claude non è pronto').count()).toBe(0);
  await button(opened, 'Chiedi a Claude di cambiarle').click();
  await heading(opened, '1 issue da leggere').waitFor();
  expect((await claude.heard()).at(-1)).toContain('Fanne una sola');
});

it('shows what Claude gave also when each look at how things are takes longer than the next', async () => {
  const { page } = await open([issues]);
  await write(page);
  await canBegin(page);
  // The page asks every two seconds.
  await page.route('**/api/state', async (route) => {
    await wait(3_000);
    // The app can have been closed meanwhile.
    await route.continue().catch(() => undefined);
  });
  await button(page, 'Parlane con Claude').click();
  await heading(page, '2 issue da leggere').waitFor();
});

it('creates nothing of an idea whose repository is taken off, also after a kill', async () => {
  const { app, page, userData } = await open([issues]);
  await write(page);
  await canBegin(page);
  await button(page, 'Parlane con Claude').click();
  await heading(page, '2 issue da leggere').waitFor();
  await app.github.says({ ...github, 'repositories/7/issues': { never: true } });
  await button(page, 'Crea le 2 issue').click();
  await page.getByText('GitHub ci mette più del solito a rispondere').waitFor();
  await kill(app);

  // GitHub answers again: without the act that was under way both would be created.
  const again = await openApp({ github, userData });
  const opened = await pageOf(again);
  const toIdea = () => opened.getByRole('button', { name: `Apri: ${issues.title}` }).click();
  await toIdea();
  await heading(opened, 'Aspetto GitHub').waitFor();
  await opened.getByText('così non nasce due volte').waitFor();
  await button(opened, 'Indietro').click();

  await pressWhereDrawn(opened, 'button', /^Azioni per/);
  await pressWhereDrawn(opened, 'menuitem', 'Togli');
  const sure = opened.getByRole('dialog');
  await sure.getByText('Su GitHub non nasce più niente da loro').waitFor();
  await sure.getByRole('button', { name: 'Togli' }).click();
  await opened.getByText('Si è fermata').waitFor();
  await toIdea();
  await opened.getByText('Idea per acme/made-up-shop.').waitFor();
  await opened.getByText('Non ne nascono altre').waitFor();

  // The program is sure only some time after the kill.
  await heading(opened, '2 issue da leggere').waitFor({ timeout: 50_000 });
  expect(await button(opened, 'Crea le 2 issue').isEnabled()).toBe(false);
  await button(opened, 'Aggiungi un repository').click();
  await opened.getByRole('combobox', { name: 'Repository' }).waitFor();
  expect([...(await created(app)), ...(await created(again))]).toEqual([]);
}, 120_000);

it('is whole by keyboard in a narrow window, with long words', async () => {
  const long = 'x'.repeat(120);
  const question = { ...who, title: long, question: long, why: long };
  const body = `${long}\n${'`'.repeat(3)}\n${long}`;
  const proposed = { ...issues, issues: [{ title: long, body, after: [] }] };
  const { page } = await open([question, proposed]);
  await page.setViewportSize(NARROW);
  const fits = () =>
    page.evaluate(() => document.documentElement.scrollWidth <= document.body.clientWidth);
  await write(page);
  expect(await fits()).toBe(true);
  await canBegin(page);
  await button(page, 'Parlane con Claude').press('Enter');
  await heading(page, long).last().waitFor();
  await page.getByRole('radiogroup', { name: long }).waitFor();
  expect(await fits()).toBe(true);
  await page.getByRole('radio').first().press('Space');
  await page.getByRole('radio').first().press('ArrowDown');
  expect(await page.getByRole('radio', { name: 'Chi abita vicino' }).isChecked()).toBe(true);
  await button(page, 'Manda la risposta').press('Enter');
  await heading(page, '1 issue da leggere').waitFor();
  expect(await fits()).toBe(true);
});
