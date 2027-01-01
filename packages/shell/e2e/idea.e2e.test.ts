import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Asked, Proposed } from '@monster-oven/core';
import type { Page } from 'playwright-core';
import { afterEach, expect, it } from 'vitest';
import { mineOf, repository, type MadeUp } from '../../engine/src/fixtures/made-up-github.ts';
import { filesWith } from './files.ts';
import { cleanUp, NARROW, newFolder, openApp, pageOf, type OpenedApp } from './open-app.ts';
import { pressWhereDrawn } from './press.ts';
import { leftAfter } from './processes.ts';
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
  expect
    .poll(() => button(page, 'Comincia le domande').isEnabled(), { timeout: 15_000 })
    .toBe(true);
async function close(app: OpenedApp): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree, 10_000)).toEqual([]);
}
const created = async (app: OpenedApp) =>
  (await app.github.calls())
    .filter(({ args }) => args.includes('--method'))
    .map(({ input = '' }) => JSON.parse(input) as { title: string; body: string });

it('goes from an idea to the issues on GitHub, and leaves nothing behind', async () => {
  const { app, page, claude, userData } = await open([who, pay, issues]);
  await write(page);
  await canBegin(page);
  await button(page, 'Comincia le domande').click();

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
  expect(await page.locator('main').innerText()).toContain('Dopo «Elenco dei semi da offrire».');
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

it('has the same question when the app is closed and opened again, and goes on', async () => {
  const { app, page, userData } = await open([who, issues]);
  await write(page);
  await button(page, 'Comincia le domande').click();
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
  await button(page, 'Comincia le domande').click();
  await page.getByText('Claude legge i file e le issue del repository').waitFor();
});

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
  await button(page, 'Comincia le domande').press('Enter');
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
