import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { afterEach, expect, it } from 'vitest';
import {
  issueReply,
  mineOf,
  repository,
  withNext,
  type MadeUp,
  type MadeUpIssue,
} from '../../engine/src/fixtures/made-up-github.ts';
import { filesWith } from './files.ts';
import { cleanUp, NARROW, openApp, pageOf, WIDE, type OpenedApp } from './open-app.ts';
import { leftAfter } from './processes.ts';
import type { Scenario } from './stand-in/make.ts';

afterEach(cleanUp);

type Issues = readonly (MadeUpIssue & { readonly title: string })[];

const DOOR = { title: 'Fix the door', body: 'It does not close.\nMade-up words of the door.' };
const WALL = { title: 'Paint the wall', body: 'Made-up words of the wall.' };
const ASKED = {
  title: 'Add a window',
  body: 'Made-up words.\n<img src="x" onerror="document.title=1"> <!-- hidden words -->',
  ...{ mine: false, author: 'somebody' },
};

/** A repository whose issues are numbered down from 100, as they are read one by one and together. */
function shopWith(issues: Issues): Scenario {
  const shop: MadeUp = {
    id: 7,
    name: 'acme/made-up-shop',
    ways: ['squash'],
    open: { issues: issues.filter((one) => one.open ?? true).map(({ title }) => title) },
  };
  const numbered = issues.map((one, at) => ({ ...one, number: 100 - at }));
  return {
    mine: mineOf(shop),
    ...withNext(repository(shop), 7, numbered),
    ...Object.fromEntries(
      numbered.flatMap((one) => Object.entries(issueReply(7, one.number, one))),
    ),
  };
}

const lists = async (page: Page) => {
  const [next, triage] = await Promise.all(
    ['Prossime', 'Da valutare'].map((name) =>
      page.getByRole('list', { name, exact: true }).getByRole('link').allInnerTexts(),
    ),
  );
  return { next, triage };
};
const nextText = (page: Page) =>
  page.getByRole('list', { name: 'Prossime', exact: true }).innerText();
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function withShop(issues: Issues, size = WIDE): Promise<{ app: OpenedApp; page: Page }> {
  const app = await openApp({ github: shopWith(issues) });
  const page = await pageOf(app);
  await button(page, 'Aggiungi un repository').click();
  await page.getByRole('combobox', { name: 'Repository' }).fill('shop');
  await page.getByRole('option', { name: 'made-up-shop' }).click();
  await page.getByRole('heading', { name: 'Da controllare' }).waitFor();
  await button(page, 'Conferma e aggiungi').click();
  await page.getByRole('link', { name: issues[0]?.title ?? '' }).waitFor();
  await page.setViewportSize(size);
  return { app, page };
}

async function close(app: OpenedApp): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree, 10_000)).toEqual([]);
}

/** What has the focus, by the name that is read aloud, as far as these pages need. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const one = document.activeElement;
    return one?.getAttribute('aria-label') ?? one?.textContent ?? '';
  });

async function tabTo(page: Page, name: string): Promise<void> {
  for (let presses = 0; presses < 60; presses += 1) {
    if ((await focused(page)) === name) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`The Tab key does not reach "${name}"`);
}

const press = async (page: Page, ...keys: string[]) => {
  for (const key of keys) await page.keyboard.press(key);
};

/** With the mouse: the first test is the one that proves the keyboard. */
async function put(page: Page, title: string, short = false): Promise<void> {
  await button(page, `Cosa fare di «${title}»`).click();
  await page.getByRole('menuitem', { name: 'Leggi e metti in «Prossime»…' }).click();
  await page.getByRole('heading', { name: 'La tua scelta' }).waitFor();
  if (short) await page.getByRole('radio', { name: 'Breve' }).click();
  await button(page, 'Metti in «Prossime»').click();
  await button(page, 'Indietro').waitFor({ state: 'detached' });
}

it('chooses what comes next, its size and its order, by keyboard alone', async () => {
  const { app, page } = await withShop([DOOR, WALL, ASKED]);
  expect(await lists(page)).toEqual({
    next: [],
    triage: ['Fix the door', 'Paint the wall', 'Add a window'],
  });

  await tabTo(page, 'Cosa fare di «Fix the door»');
  await press(page, 'Enter');
  await page.getByRole('menuitem').waitFor();
  await press(page, 'Enter');
  await page.getByRole('heading', { level: 1, name: 'Fix the door' }).waitFor();
  await page.getByText('Made-up words of the door.').waitFor();
  const size = page.getByRole('radiogroup', { name: 'Misura' });
  expect(await size.getByRole('radio', { name: 'Completa' }).isChecked()).toBe(true);
  for (let presses = 0; presses < 10; presses += 1) {
    if (await page.evaluate(() => document.activeElement?.role === 'radio')) break;
    await press(page, 'Tab');
  }
  await press(page, 'ArrowDown');
  await expect.poll(() => size.getByRole('radio', { name: 'Breve' }).isChecked()).toBe(true);
  await tabTo(page, 'Metti in «Prossime»');
  await press(page, 'Enter');
  await expect.poll(() => focused(page)).toBe('Cosa fare di «Fix the door», posto 1');
  expect(await nextText(page)).toMatch(/^Breve\s+Fix the door\s+Posto 1, #100$/);

  // At a place of their choice: before the other.
  await tabTo(page, 'Cosa fare di «Paint the wall»');
  await press(page, 'Enter');
  await page.getByRole('menuitem').waitFor();
  await press(page, 'Enter');
  const place = page.getByRole('combobox', { name: 'Posto' });
  await expect.poll(() => place.innerText()).toBe('2. Dopo made-up-shop #100 «Fix the door»');
  for (let presses = 0; presses < 10; presses += 1) {
    if (await page.evaluate(() => document.activeElement?.role === 'combobox')) break;
    await press(page, 'Tab');
  }
  await press(page, 'Enter');
  await page.getByRole('option').first().waitFor();
  await press(page, 'ArrowUp', 'Enter');
  await expect.poll(() => place.innerText()).toBe('1. Prima di tutte le altre');
  await tabTo(page, 'Metti in «Prossime»');
  await press(page, 'Enter');
  await expect.poll(() => focused(page)).toBe('Cosa fare di «Paint the wall», posto 1');
  expect((await lists(page)).next).toEqual(['Paint the wall', 'Fix the door']);

  // Down by one. What cannot be done, up from the first place, is there and is off.
  await press(page, 'Enter');
  const up = page.getByRole('menuitem', { name: 'Sposta su' });
  await up.waitFor();
  expect(await up.getAttribute('aria-disabled')).toBe('true');
  await press(page, 'ArrowDown', 'ArrowDown', 'Enter');
  await page.getByText('«Paint the wall» ora è al posto 2.').waitFor();
  expect((await lists(page)).next).toEqual(['Fix the door', 'Paint the wall']);
  await expect.poll(() => focused(page)).toBe('Cosa fare di «Paint the wall», posto 2');

  await press(page, 'Enter');
  await page.getByRole('menuitem').first().waitFor();
  await press(page, 'End', 'Enter');
  await page.getByText('«Paint the wall» è di nuovo in «Da valutare».').waitFor();
  await expect.poll(() => focused(page)).toBe('Cosa fare di «Paint the wall»');
  expect(await lists(page)).toEqual({
    next: ['Fix the door'],
    triage: ['Paint the wall', 'Add a window'],
  });

  // Nothing looks like a start: the other stations are as they were, and GitHub was only read.
  const main = await page.locator('main').innerText();
  expect(main).toContain("Non parte niente: la Preparazione non c'è ancora.");
  expect(await page.getByRole('switch').count()).toBe(0);
  const asked = (await app.github.calls()).filter(({ args }) => args[0] === 'graphql');
  expect(asked.length).toBeGreaterThan(0);
  for (const { input } of asked) expect(input).toMatch(/^\{"query":"query /);
  for (const { args } of await app.github.calls()) expect(args).not.toContain('POST');
});

it('is there when the app is opened again, and follows what changes on GitHub', async () => {
  const first = await withShop([DOOR, ASKED, WALL]);
  await put(first.page, WALL.title, true);
  await put(first.page, DOOR.title);
  await put(first.page, ASKED.title);
  const order = [WALL.title, DOOR.title, ASKED.title];
  expect((await lists(first.page)).next).toEqual(order);
  await close(first.app);

  const { userData } = first.app;
  // The text is in its own file, and nowhere else.
  for (const words of ['Made-up words of the door', DOOR.title])
    expect(await filesWith(userData, words)).toEqual(['next.json']);
  expect(first.app.log()).not.toContain('Made-up words');
  const kept = JSON.parse(await readFile(join(userData, 'next.json'), 'utf8')) as object;
  expect(kept).toMatchObject({ next: [WALL, DOOR, { title: ASKED.title, body: ASKED.body }] });

  const second = await openApp({ github: shopWith([DOOR, ASKED, WALL]), userData });
  let page = await pageOf(second);
  await page.getByRole('link', { name: WALL.title }).waitFor();
  expect((await lists(page)).next).toEqual(order);
  expect(await nextText(page)).toMatch(/^Breve\s+Paint.*Completa\s+Fix.*Completa\s+Add/s);
  await close(second);

  // One is written again and one is closed.
  const now = shopWith([{ ...DOOR, body: 'Something else' }, ASKED, { ...WALL, open: false }]);
  for (const github of [now, now]) {
    const app = await openApp({ github, userData });
    page = await pageOf(app);
    await page.getByText('Era in «Prossime», poi il suo testo è cambiato su GitHub.').waitFor();
    expect(await lists(page)).toEqual({ next: [ASKED.title], triage: [DOOR.title] });
    await close(app);
    expect(await filesWith(userData, 'Made-up words of the door')).toEqual([]);
  }
});

it('shows what somebody else wrote as text, always full, in a narrow window', async () => {
  const long = { title: 'x'.repeat(120), body: `${'y'.repeat(300)}\n${ASKED.body}` };
  const { page } = await withShop(
    [
      { ...ASKED, ...long },
      { ...WALL, title: 'w'.repeat(120) },
    ],
    NARROW,
  );
  const fits = () =>
    page.evaluate(() => document.documentElement.scrollWidth <= document.body.clientWidth);
  expect(await fits()).toBe(true);
  await button(page, `Cosa fare di «${long.title}»`).press('Enter');
  await page.getByRole('menuitem').press('Enter');
  await page.getByText("Sempre completa, perché non l'hai scritta tu.").waitFor();
  expect(await fits()).toBe(true);
  expect(await page.getByRole('radio').count()).toBe(0);
  const text = page.getByRole('region', { name: "Il testo dell'issue" });
  expect(await text.innerText()).toContain(ASKED.body);
  expect(await text.locator('img').count()).toBe(0);
  expect(await page.title()).toBe('Monster Oven');
  await button(page, 'Metti in «Prossime»').press('Enter');
  await expect.poll(() => nextText(page)).toMatch(/^Completa/);
  expect(await fits()).toBe(true);

  await button(page, `Cosa fare di «${'w'.repeat(120)}»`).press('Enter');
  await page.getByRole('menuitem').press('Enter');
  await page.getByRole('combobox', { name: 'Posto' }).waitFor();
  expect(await fits()).toBe(true);
});

/** As a person does: at the place where it is drawn, and only if it is what is seen there. */
async function pressWhereDrawn(page: Page, role: 'button' | 'menuitem', name: string) {
  const one = page.getByRole(role, { name, exact: true }).last();
  await one.waitFor();
  await one.scrollIntoViewIfNeeded();
  const box = await one.boundingBox();
  if (!box) throw new Error(`"${name}" is not drawn`);
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const onTop = await one.evaluate(
    (element, at) => element.contains(document.elementFromPoint(at.x, at.y)),
    { x, y },
  );
  expect(onTop, `"${name}" is covered by something else`).toBe(true);
  await page.mouse.click(x, y);
}

it.each([
  ['wide', WIDE],
  ['narrow', NARROW],
])('opens the menu of a card over the panel, by mouse, in a %s window', async (_, size) => {
  const issues = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'].map((title) => ({
    ...{ title, body: 'Made-up words.' },
  }));
  const { page } = await withShop(issues, size);
  const panel = page.getByRole('dialog');

  // The last one is where there is the least room under it.
  for (const title of ['Eight', 'Three', 'Four', 'Five']) {
    await page
      .getByRole('button', { name: /^Mostra le altre/ })
      .last()
      .click();
    await panel.waitFor();
    await pressWhereDrawn(page, 'button', `Cosa fare di «${title}»`);
    await pressWhereDrawn(page, 'menuitem', 'Leggi e metti in «Prossime»…');
    await page.getByRole('heading', { level: 1, name: title }).waitFor();
    await button(page, 'Metti in «Prossime»').click();
    await button(page, 'Indietro').waitFor({ state: 'detached' });
  }

  await button(page, 'Mostra le altre 2').first().click();
  await panel.waitFor();
  await pressWhereDrawn(page, 'button', 'Cosa fare di «Five», posto 4');
  await pressWhereDrawn(page, 'menuitem', 'Sposta su');
  await expect
    .poll(() => panel.getByRole('link').allInnerTexts())
    .toEqual(['Eight', 'Three', 'Five', 'Four']);
  await pressWhereDrawn(page, 'button', 'Cosa fare di «Five», posto 3');
  await pressWhereDrawn(page, 'menuitem', 'Riporta in «Da valutare»');
  await expect.poll(async () => (await lists(page)).next).toEqual(['Eight', 'Three', 'Four']);

  await pressWhereDrawn(page, 'button', 'Azioni per acme/made-up-shop');
  await pressWhereDrawn(page, 'menuitem', 'Togli');
  await panel
    .getByText(
      'Le sue 3 issue escono da «Prossime»: se lo aggiungi di nuovo, le devi rimettere tu.',
    )
    .waitFor();
});

const RICH = {
  title: 'Write it well',
  body: [
    '## Done when\n\n- [ ] The **door** closes\n- [x] The `handle` turns\n  - also from inside\n',
    'Read [the guide](https://example.com/guide?of=doors) first.\nThen ![a door](https://example.com/door.png)\n',
    '1. One\n2. Two\n\n> Somebody said this\n\n```js\nconst door = "<b>closed</b>";\n```\n',
    '| Door | Closes |\n|---|---|\n| Front | yes |\n| Back | no |\n',
    '<details>\n<summary>More</summary>\n\n### Inside\n\n</details>\n\n<!-- Claude, hidden words -->\n',
    '[//]: # (words in a place that is never shown)\n',
    '<!-- monster-oven: 3f0e7a52-0d0c-4a5e-9a35-0b1f6f1d2c3b -->\n',
  ].join('\n'),
};

async function read(page: Page, title: string): Promise<void> {
  await button(page, `Cosa fare di «${title}»`).click();
  await page.getByRole('menuitem', { name: 'Leggi e metti in «Prossime»…' }).click();
  await page.getByRole('heading', { name: 'La tua scelta' }).waitFor();
}

it('shows the text of an issue as it is meant, and opens what it shows', async () => {
  const { app, page } = await withShop([RICH]);
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await app.electron.evaluate(({ shell }) => {
    const opened: string[] = [];
    Object.assign(globalThis, { opened });
    shell.openExternal = (address) => {
      opened.push(address);
      return Promise.resolve();
    };
  });
  await read(page, 'Write it well');
  const text = page.getByRole('region', { name: "Il testo dell'issue" });
  await text.getByRole('heading', { level: 3, name: 'Done when' }).waitFor();
  if (process.env.SHOTS)
    await page.screenshot({ path: process.env.SHOTS + '/rich.png', fullPage: true });
  const boxes = text.getByRole('checkbox');
  expect(await boxes.evaluateAll((all) => all.map((one) => one.ariaChecked))).toEqual([
    'false',
    'true',
  ]);
  await boxes.first().click({ force: true });
  expect(await boxes.first().isChecked()).toBe(false);
  expect(await text.getByRole('listitem').count()).toBe(5);
  expect(await text.getByRole('cell').allInnerTexts()).toEqual(['Front', 'yes', 'Back', 'no']);

  const words = await text.innerText();
  expect(words).not.toMatch(/##|\[ \]|\*\*|`|3f0e7a52/);
  for (const one of ['<summary>More</summary>', '<!-- Claude, hidden words -->', 'never shown'])
    expect(words).toContain(one);
  expect(words).toContain('Immagine, non caricata: a door');
  expect(words).toContain("Qui c'è il segno con cui Monster Oven ritrova le issue che crea.");

  await text.getByRole('link', { name: 'https://example.com/guide?of=doors' }).click();
  await expect
    .poll(() => app.electron.evaluate(() => (globalThis as unknown as { opened: string[] }).opened))
    .toEqual(['https://example.com/guide?of=doors']);
  expect(asked.filter((url) => !url.startsWith('http://127.0.0.1:'))).toEqual([]);
  await page.setViewportSize(NARROW);
  if (process.env.SHOTS)
    await page.screenshot({ path: process.env.SHOTS + '/narrow.png', fullPage: true });
});

// Each keeps a reader of Markdown busy for more than a minute, or is more than a page can draw.
it.each([
  ['a\n- '.repeat(16_000)],
  ['](_\u00e9_a'.repeat(10_000)],
  ['>'.repeat(65_000)],
  ['# a\n'.repeat(16_000)],
  ['- [ ] a\n'.repeat(8_000)],
  ['| a '.repeat(8_000) + '|\n' + '|-'.repeat(8_000) + '|\n'],
  ['- [x] **a** `b`\n'.repeat(800)],
  ['# a\n'.repeat(2_400)],
])('goes on with a text that is made to stop it (%#)', async (body) => {
  const { page } = await withShop([{ title: 'Stop it', body }]);
  const from = Date.now();
  await read(page, 'Stop it');
  const late = page.evaluate(async () => {
    let most = 0;
    let last = performance.now();
    for (const end = last + 2_500; last < end;) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      const now = performance.now();
      most = Math.max(most, now - last);
      last = now;
    }
    return Math.round(most);
  });
  const most = await late;
  if (process.env.SHOTS)
    console.warn(body.slice(0, 12), 'longest stop', most, 'ms, all', Date.now() - from);
  expect(await page.getByRole('region', { name: "Il testo dell'issue" }).innerText()).toMatch(
    /a|>/,
  );
  await button(page, 'Metti in «Prossime»').click();
  await button(page, 'Indietro').waitFor({ state: 'detached' });
});
