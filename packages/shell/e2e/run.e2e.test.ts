import { readdir, readFile, writeFile } from 'node:fs/promises';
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
import { atTop } from './press.ts';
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
const PARTS = [
  ...['Il punto di partenza', 'Scrivere il test', 'La modifica', 'La seconda lettura'],
  'La descrizione',
];
const heading = (page: Page, name: string) =>
  page.getByRole('heading', { name, exact: true }).waitFor({ timeout: 40_000 });
/** Whatever it is at: where it waits for the person or goes on. */
const open = (page: Page) =>
  atTop(
    page,
    new RegExp(`^(Apri il lavoro su «${TITLE}»|(Rispondi|Leggi, poi mandala): ${TITLE})$`),
  );
const inList = (page: Page, name: string) =>
  page.getByRole('list', { name, exact: true }).getByRole('link').allInnerTexts();

/** An app whose repository has its checks confirmed, and one issue that waits to be read. */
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
  await button(page, `Leggi, poi inizia: ${TITLE}`).waitFor();
  const containers = () => readdir(join(folder, 'containers'));
  const volumes = () => readdir(join(folder, 'volumes'));
  return { app, page, userData, claude, containers, volumes };
}

/** From its card to its page, by way of the checks that nobody has confirmed yet. */
async function start(page: Page, tries = false): Promise<void> {
  await toStart(page, tries);
  await button(page, 'Sì, inizia').click();
}

async function toStart(page: Page, tries = false): Promise<void> {
  await button(page, `Leggi, poi inizia: ${TITLE}`).click();
  await button(page, 'Inizia…').click();
  await page.getByText('Nessuno ha ancora confermato quali controlli').waitFor();
  await button(page, 'Vedi i suoi controlli').click();
  await button(page, 'Conferma').click();
  await heading(page, 'Da provare');
  if (tries) {
    await button(page, 'Prova i controlli').click();
    await heading(page, 'Tutti verdi');
  }
  await button(page, tries ? "Torna all'issue" : 'Indietro').click();
}

async function close(app: OpenedApp): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree)).toEqual([]);
}

it('does a short issue, from its button to the lines that changed', async () => {
  const { app, page, userData, claude, containers, volumes } = await prepared([TEST, CHANGE]);
  await start(page, true);
  await heading(page, 'Leggila, poi decidi');
  await page.getByRole('button', { name: /^Tutti i passi a posto, in .* senza contare/ }).click();
  const parts = page.getByRole('region', { name: 'I passi' });
  for (const name of PARTS) {
    await parts.getByRole('button', { name: new RegExp(`^${name} .* A posto$`) }).click();
  }
  const steps = await parts.getByRole('listitem').getByRole('listitem').allInnerTexts();
  expect(steps.map((one) => one.replaceAll(/\s+/g, ' ').trim())).toEqual([
    expect.stringMatching(/^Copia dei file .* Fatto$/),
    expect.stringMatching(/^Pacchetti da npm .* Fatto$/),
    expect.stringMatching(/^Controllo «lint» .* Verde$/),
    expect.stringMatching(/^Controllo «test» .* Verde$/),
    expect.stringMatching(/^Claude scrive il test .* Fatto$/),
    expect.stringMatching(/^Vedo il test fallire .* Fatto$/),
    expect.stringMatching(/^Claude scrive la modifica .* Fatto$/),
    expect.stringMatching(/^Controllo «lint» .* Verde$/),
    expect.stringMatching(/^Controllo «test» .* Verde$/),
    expect.stringMatching(/^Un altro Claude rilegge la modifica .* Fatto$/),
    expect.stringMatching(/^Controllo «lint» .* Verde$/),
    expect.stringMatching(/^Controllo «test» .* Verde$/),
    expect.stringMatching(/^Claude scrive il testo della pull request .* Fatto$/),
  ]);
  await page.getByText('Niente da correggere.').waitFor();
  const text = page.getByRole('region', { name: 'Che cosa cambia' });
  expect(await text.innerText()).toMatch(
    /fix: made-up title\s+Made-up words of the change\.[^]*\nHow it was tried[^]*Closes #100/,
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
  await heading(again, 'Leggila, poi decidi');
  expect(await claude.heard()).toHaveLength(2);
  await button(again, 'Butta il lavoro…').click();
  await button(again, 'Butta').click();
  await button(again, `Leggi, poi inizia: ${TITLE}`).waitFor();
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
  await page.getByText('La seconda lettura ha trovato una cosa grave').waitFor({ timeout: 40_000 });
  await page.getByText('It never opens').waitFor();
  await page.getByText('Made-up <i>reason</i>').first().waitFor();
  await button(page, 'Falla correggere').click();
  await page.getByText('It opens by itself').waitFor({ timeout: 40_000 });
  await button(page, 'Vai avanti lo stesso').click();
  await heading(page, 'Leggila, poi decidi');
  await page.getByText('Left as it is, src/door.ts:1: It opens by itself').waitFor();
  expect((await claude.heardByOthers()).map(({ does }) => does)).toEqual([
    ...['review', 'review', 'text'],
  ]);
  // What the two sessions had is gone, and the change is there.
  await expect.poll(volumes, { timeout: 20_000 }).toHaveLength(2);
  await close(app);
});

const answered = (words: string) => ({ answer: { words, notTried: '', notTriedInPull: '' } });

const ASKED = {
  ...left('3', 'src/door.test.ts', 'src/door.ts', 'src/handle.ts'),
  ...answered('The handle is <b>lower</b>.'),
};
const field = (page: Page) => page.getByRole('textbox', { name: 'Vuoi cambiare qualcosa prima?' });
const send = (page: Page) => button(page, 'Mandala su GitHub');

it('is changed as the person asks, with what they wrote there after a kill too', async () => {
  const { app, page, userData, claude } = await prepared([TEST, CHANGE, ASKED]);
  await start(page);
  await heading(page, 'Leggila, poi decidi');
  await page.getByRole('link', { name: 'Vai a chiedere una modifica' }).click();
  await expect.poll(() => field(page).isVisible()).toBe(true);
  expect(await send(page).isEnabled()).toBe(true);

  // What is written is there when the app is killed too, and holds the sending.
  await field(page).fill('Lower the handle');
  await page.getByText('Qui sotto hai scritto una modifica').waitFor();
  expect(await send(page).isDisabled()).toBe(true);
  await expect
    .poll(() => readFile(join(userData, 'run.json'), 'utf8').catch(String))
    .toContain('Lower the handle');
  await killAtOnce([app.pid, (await app.enginePid()) ?? 0]);
  const again = await pageOf(await openApp({ github: shop(), userData }));
  await open(again).click();
  await expect.poll(() => field(again).inputValue()).toBe('Lower the handle');
  expect(await send(again).isDisabled()).toBe(true);
  await button(again, 'Chiedi la modifica').click();

  await heading(again, 'Leggi che cosa è cambiato, poi decidi');
  await again.getByText('The handle is <b>lower</b>.').waitFor();
  const since = again.getByRole('region', { name: "Che cosa è cambiato da quando l'hai letta" });
  await since.getByRole('button', { name: 'Le righe di src/handle.ts' }).click();
  await since.getByText('+made-up <b>after</b>').waitFor();
  expect(await since.getByText('src/door.ts').count()).toBe(0);
  expect((await claude.heard())[2]).toMatch(/^\/execute-plan-tasks .* 1\.4/);
  expect(await field(again).inputValue()).toBe('');
});

/** A work from its start, and all of it again: alone it takes a third of this. */
const TWO_ROUNDS_MS = 120_000;
it(
  'can become large with what was asked, and the answer is to the person',
  async () => {
    const large = (tree: string, words: string) => {
      const { change } = left(tree, 'src/door.test.ts', 'src/door.ts');
      const files = [...change.files, file('src/bell.ts', { is: 'new', added: 900, removed: 0 })];
      return { change: { ...change, files }, ...answered(words) };
    };
    const gives = [TEST, CHANGE, large('3', 'I put the lint right.'), large('4', 'A bell rings.')];
    const finding = { where: 'src/bell.ts', why: 'It stops now', serious: false } as const;
    const bell = { ...finding, what: 'It never stopped', is: 'fixed' } as const;
    const { page, claude } = await prepared(gives, {
      red: { ...red, ['3'.repeat(40)]: ['lint'] },
      others: {
        review: ['', ''].map((notTried, at) => ({ findings: at ? [bell] : [], notTried })),
      },
    });
    await start(page);
    await heading(page, 'Leggila, poi decidi');
    expect(await page.getByText('Il lavoro è diventato grande').count()).toBe(0);
    await field(page).fill('Ring a bell');
    await button(page, 'Chiedi la modifica').click();
    await heading(page, 'Leggi che cosa è cambiato, poi decidi');
    await page.getByText('Il lavoro è diventato grande: 3 file e 904 righe cambiate.').waitFor();
    const answer = page.getByRole('region', { name: 'Claude risponde' });
    expect(await answer.innerText()).toMatch(
      /A bell rings\.\s+Queste parole sono di prima della seconda lettura.*\s+It never stopped/,
    );
    const heard = await claude.heard();
    expect(heard).toHaveLength(4);
    expect(heard[3]).toContain('> Ring a bell');
    expect(await send(page).isEnabled()).toBe(true);
  },
  TWO_ROUNDS_MS,
);

it('goes back to how it was before what was asked, with nothing on GitHub', async () => {
  const no = answered('It is another work.');
  const { app, page } = await prepared([TEST, CHANGE, ASKED, no]);
  await start(page);
  await heading(page, 'Leggila, poi decidi');
  await field(page).fill('Lower the handle');
  await button(page, 'Chiedi la modifica').click();
  await heading(page, 'Leggi che cosa è cambiato, poi decidi');
  await button(page, "Torna a com'era…").click();
  await button(page, "Torna a com'era").click();
  await page.getByText("È tornata com'era prima della tua ultima richiesta").waitFor();
  expect(await field(page).inputValue()).toBe('Lower the handle');
  expect(await page.getByText('src/handle.ts').count()).toBe(0);
  await button(page, 'Cancella il testo').click();
  expect(await field(page).evaluate((one) => one === document.activeElement)).toBe(true);
  await expect.poll(() => send(page).isEnabled()).toBe(true);

  await page.setViewportSize(NARROW);
  await field(page).fill('Paint the wall too');
  await button(page, 'Chiedi la modifica').press('Enter');
  await heading(page, 'Claude non ha cambiato niente');
  await page.getByText('It is another work.').waitFor();
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.body.clientWidth,
  );
  expect(fits).toBe(true);
  const calls = await app.github.calls();
  expect(calls.filter(({ args }) => args.includes('--method'))).toEqual([]);
  await button(page, 'Apri come nuova idea…').press('Enter');
  await expect
    .poll(() => page.getByRole('textbox').first().inputValue())
    .toBe('Paint the wall too');
});

it('says in the words of Claude what does not go after two tries, and goes on with a hint', async () => {
  const words = 'The door <b>sticks</b>: I planed it, and it still does.';
  const twice = { red: { ...red, ['2'.repeat(40)]: ['test'] }, others: { why: [{ words }] } };
  const fixed = left('4', 'src/door.test.ts', 'src/door.ts');
  const { app, page, userData, claude } = await prepared([TEST, CHANGE, CHANGE, fixed], twice);
  await start(page);
  await heading(page, 'Il controllo «test» non passa');
  await page.getByText(words).waitFor();
  const hint = (on: Page) =>
    on.getByRole('textbox', { name: 'Un suggerimento per Claude, se ne hai uno' });
  await hint(page).fill('Oil the hinge');
  await expect
    .poll(() => readFile(join(userData, 'run.json'), 'utf8').catch(String))
    .toContain('Oil the hinge');
  await killAtOnce([app.pid, (await app.enginePid()) ?? 0]);

  const again = await pageOf(await openApp({ github: shop(), userData }));
  await open(again).click();
  await expect.poll(() => hint(again).inputValue()).toBe('Oil the hinge');
  await again.getByText(words).waitFor();
  await again.setViewportSize(NARROW);
  const fits = await again.evaluate(
    () => document.documentElement.scrollWidth <= document.body.clientWidth,
  );
  expect(fits).toBe(true);
  await button(again, 'Riprendi').press('Enter');
  await heading(again, 'Leggila, poi decidi');
  const heard = await claude.heard();
  expect(heard).toHaveLength(4);
  expect(heard[3]).toContain('> Oil the hinge');
  expect((await claude.heardByOthers()).map(({ does }) => does)).toEqual(['why', 'review', 'text']);
});

it('asks the person, and goes on with the same session from the answer', async () => {
  const { page, claude, volumes } = await prepared([QUESTION, TEST, CHANGE]);
  await start(page);
  await heading(page, QUESTION.question);
  const session = await volumes();
  await button(page, 'Indietro').click();
  await page.getByText(`«${QUESTION.question}»`).waitFor();
  await open(page).click();
  await page.getByRole('radio', { name: 'To the right' }).click();
  await button(page, 'Manda la risposta').click();
  await heading(page, 'Leggila, poi decidi');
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
  await heading(page, 'Claude scrive il test');
  await page.getByText(/^Da .* Quanto manca non si sa\.$/).waitFor();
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
  await heading(again, 'Leggila, poi decidi');
  expect(await claude.heard()).toHaveLength(4);
});

it('can be stopped: its issue goes back, its work stays, and the person says where to start from', async () => {
  const { page, claude, containers, volumes } = await prepared([
    ...[TEST, 'nothing ever', CHANGE, TEST, CHANGE],
  ] as Gives[]);
  const markAgain = async () => {
    await button(page, `Leggi, poi inizia: ${TITLE}`).click();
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
  await heading(page, 'Leggila, poi decidi');
  expect(await claude.heard()).toHaveLength(3);
  await expect.poll(volumes, { timeout: 20_000 }).toEqual(kept);

  await button(page, 'Mettila da parte').click();
  await heading(page, "L'hai fermata");
  await button(page, 'Indietro').click();
  await markAgain();
  await button(page, 'Ricomincia da capo…').click();
  await button(page, 'Cancella e ricomincia').click();
  await heading(page, 'Leggila, poi decidi');
  expect(await claude.heard()).toHaveLength(5);
  await expect.poll(volumes, { timeout: 20_000 }).toHaveLength(2);
  for (const one of kept) expect(await volumes()).not.toContain(one);
});

it('does not start when the text has changed on GitHub', async () => {
  const { app, page, claude } = await prepared([TEST, CHANGE]);
  await toStart(page);
  await app.github.says(shop('Other made-up words.'));
  await button(page, 'Sì, inizia').click();
  await page.getByText('Il suo testo è cambiato su GitHub').waitFor();
  await button(page, 'Rileggila').click();
  await page.getByText('Other made-up words.').waitFor();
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
  const issue = button(page, `Leggi, poi inizia: ${TITLE}`);
  await issue.waitFor();
  // Its issue waits again, and the person is at it.
  await expect.poll(() => issue.evaluate((one) => one === document.activeElement)).toBe(true);
});
