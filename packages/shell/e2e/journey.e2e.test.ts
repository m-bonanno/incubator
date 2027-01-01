import { join } from 'node:path';
import type { Asked, Proposed } from '@monster-oven/core';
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
import { toldOf } from '../../engine/src/fixtures/made-up-objects.cjs';
import { remoteWith } from '../../engine/src/fixtures/made-up-remote.cjs';
import { english } from '../../page/src/languages/english.ts';
import { italian } from '../../page/src/languages/italian.ts';
import { filesWith } from './files.ts';
import { cleanUp, NARROW, newFolder, openApp, pageOf, WIDE, type OpenedApp } from './open-app.ts';
import { pressWhereDrawn } from './press.ts';
import { leftAfter } from './processes.ts';
import { prepareClaude, type Scenario } from './stand-in/make.ts';

afterEach(cleanUp);

const OLD = ['Mend the roof', 'Sweep the yard', 'Oil the gate'].map((title) => ({
  ...{ title, body: 'Made-up words.' },
}));
const NEW = ['List the seeds to offer', 'Invite a neighbour'].map((title) => ({
  ...{ title, body: `Made-up words of: ${title}`, after: [] },
}));
const [LIST, INVITE] = NEW.map(({ title }) => title) as [string, string];
const IDEA = 'Swap seeds with the neighbours';
const HALF = 'A bench for the';

const who: Asked = {
  title: 'Seeds between neighbours',
  question: 'Who can see the seeds?',
  why: 'No public list.',
  options: [
    { label: 'Only those you invite', description: 'With a link.' },
    { label: 'Who lives nearby', description: '' },
  ],
};
const pay: Asked = { ...who, question: 'Is anything paid for?' };
const proposed: Proposed = { title: who.title, issues: NEW, existing: [], none: '' };

/** What Claude leaves: a test that is red alone, and then the change too. */
const left = (tree: string, ...paths: readonly string[]) => ({
  change: {
    tree,
    files: paths.map((path) => ({
      ...{ path, is: 'changed' as const, added: 1, removed: 1 },
      lines: '@@ -1 +1 @@\n-made-up before\n+made-up after',
    })),
  },
});
/** The files as they came, and as the change leaves them. */
const BEFORE = { 'src/invite.test.ts': 'before\n', 'src/invite.ts': 'before\n' };
const { told, tree } = toldOf(BEFORE, {
  'src/invite.test.ts': 'after\n',
  'src/invite.ts': 'after\n',
});
const TEST = left('1'.repeat(40), 'src/invite.test.ts');
const CHANGE = left(tree, 'src/invite.test.ts', 'src/invite.ts');
/** The title that the made-up Claude gives. */
const PULL = 'fix: made-up title';
const red = { ['1'.repeat(40)]: ['test'] };

/** GitHub, with these issues open. */
function shopWith(issues: readonly { readonly title: string; readonly body: string }[]): Scenario {
  const shop: MadeUp = {
    ...{ id: 7, name: 'acme/made-up-shop', ways: ['squash'] },
    branches: { main: { scripts: { lint: 'made-up-lint', test: 'made-up-test' } } },
    open: { issues: issues.map(({ title }) => title) },
  };
  const numbered = issues.map((one, at) => ({ ...one, number: 100 - at }));
  return {
    mine: mineOf(shop),
    ...withNext(repository(shop), 7, numbered),
    ...Object.fromEntries(
      numbered.flatMap((one) => Object.entries(issueReply(7, one.number, one))),
    ),
    'repositories/7/tarball/main': { body: { made: 'up' } },
    [`repositories/7/tarball/${SHA}`]: { body: { made: 'up' } },
    'repositories/7/issues': { issues: true },
    remote: { remote: remoteWith({ id: 7, files: BEFORE }) },
  };
}

const heading = (page: Page, name: string) =>
  page.getByRole('heading', { name, exact: true }).waitFor();
const cards = (page: Page, list: string) =>
  page.getByRole('list', { name: list, exact: true }).getByRole('link').allInnerTexts();

async function close(app: OpenedApp): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree, 10_000)).toEqual([]);
}

it.each([
  ['wide', 'Italian', WIDE, italian],
  ['narrow', 'English', NARROW, english],
] as const)(
  'goes from the first page to the pull request of an issue that Claude has done, in a %s window and in %s',
  async (_, __, size, words) => {
    const { page: w, form, idea, next, cards: list, trial, run } = words;
    const userData = await newFolder();
    const gives = [who, pay, proposed, TEST, CHANGE];
    const claude = await prepareClaude(await newFolder(), userData, gives, { red, outgoing: told });
    const open = async (github: Scenario) => {
      const app = await openApp({ github, userData });
      return { app, page: await pageOf(app, size) };
    };

    // Nobody has chosen a language yet: the app begins in English.
    let { app, page } = await open(shopWith(OLD));
    await heading(page, english.page.first);
    if (words !== english) {
      await pressWhereDrawn(page, 'button', `${english.language}: ${english.name}`);
      await pressWhereDrawn(page, 'menuitemradio', words.name);
    }
    await heading(page, w.first);

    await pressWhereDrawn(page, 'button', w.add);
    await pressWhereDrawn(page, 'combobox', w.repository);
    await page.keyboard.type('shop');
    await pressWhereDrawn(page, 'option', /made-up-shop/);
    await heading(page, form.toCheck);
    await pressWhereDrawn(page, 'button', form.confirmNew);
    await heading(page, 'made-up-shop');

    await pressWhereDrawn(page, 'button', w.actionsFor('acme/made-up-shop'));
    await pressWhereDrawn(page, 'menuitem', trial.open);
    await pressWhereDrawn(page, 'button', trial.confirm);
    await pressWhereDrawn(page, 'button', trial.try);
    await heading(page, trial.result.green);
    await pressWhereDrawn(page, 'button', w.back);
    await heading(page, 'made-up-shop');

    await pressWhereDrawn(page, 'button', idea.new);
    await page.getByRole('textbox', { name: idea.yours }).click();
    await page.keyboard.type(IDEA);
    await pressWhereDrawn(page, 'button', idea.begin);
    await heading(page, who.question);
    await pressWhereDrawn(page, 'radio', /Only those you invite/);
    await pressWhereDrawn(page, 'button', idea.send);
    await heading(page, pay.question);
    await page.getByRole('textbox', { name: idea.answer }).click();
    await page.keyboard.type('No, never');
    await pressWhereDrawn(page, 'button', idea.send);
    await heading(page, idea.toRead(2));
    await pressWhereDrawn(page, 'button', idea.create(2));
    await heading(page, idea.created(2));
    await pressWhereDrawn(page, 'button', idea.done);
    await heading(page, 'made-up-shop');
    expect((await claude.heard()).slice(1)).toEqual([
      'The person answers:\n\nOnly those you invite',
      'The person answers:\n\nNo, never',
    ]);
    const made = (await app.github.calls()).filter(({ args }) => args.includes('--method'));
    expect(made.map(({ input = '' }) => (JSON.parse(input) as { title: string }).title)).toEqual(
      NEW.map(({ title }) => title),
    );
    await close(app);

    // GitHub is read at each start, and then once a minute: too long for a test to wait.
    const now = shopWith([...NEW, ...OLD]);
    ({ app, page } = await open(now));
    await pressWhereDrawn(page, 'button', list.rest(3));
    await page.getByRole('dialog').waitFor();
    await pressWhereDrawn(page, 'button', next.acts(INVITE));
    await pressWhereDrawn(page, 'menuitem', next.read);
    await heading(page, INVITE);
    await page.getByText(`Made-up words of: ${INVITE}`).waitFor();
    await pressWhereDrawn(page, 'radio', new RegExp(`^${next.size.short}`));
    await pressWhereDrawn(page, 'button', next.put);
    await expect.poll(() => cards(page, next.title)).toEqual([INVITE]);

    await pressWhereDrawn(page, 'button', run.startOf(INVITE));
    await pressWhereDrawn(page, 'button', run.begin);
    await heading(page, run.is.ready);
    await page.getByRole('region', { name: run.found }).getByText(run.foundNothing).waitFor();
    await page.getByRole('region', { name: run.pullText }).getByText('Closes #').waitFor();
    await pressWhereDrawn(page, 'button', run.linesOf('src/invite.ts'));
    await page.getByText('+made-up after').waitFor();
    expect((await claude.heard()).slice(3)).toEqual([
      expect.stringMatching(/^\/execute-plan-tasks .* 1\.1$/),
      expect.stringMatching(/^\/execute-plan-tasks .* 1\.2$/),
    ]);
    await pressWhereDrawn(page, 'button', w.back);
    await expect.poll(() => cards(page, words.station.work)).toEqual([INVITE]);
    expect(await page.getByRole('list', { name: next.title, exact: true }).count()).toBe(0);
    await pressWhereDrawn(page, 'button', idea.new);
    await page.getByRole('textbox', { name: idea.yours }).click();
    await page.keyboard.type(HALF);
    await expect.poll(() => filesWith(join(userData, 'ideas'), HALF)).not.toEqual([]);
    await close(app);

    ({ app, page } = await open(now));
    await heading(page, 'made-up-shop');
    await expect.poll(() => cards(page, words.station.work)).toEqual([INVITE]);
    await page.getByText(run.is.ready, { exact: true }).waitFor();
    // What Claude does is on the disk, the others come from GitHub a moment later.
    await expect.poll(() => cards(page, next.triage)).toEqual([LIST, 'Mend the roof']);
    expect(await page.getByText(idea.list).count()).toBe(0);
    await pressWhereDrawn(page, 'button', idea.new);
    expect(await page.getByRole('textbox', { name: idea.yours }).inputValue()).toBe(HALF);
    await pressWhereDrawn(page, 'button', w.back);

    await pressWhereDrawn(page, 'button', run.openOf(INVITE));
    await pressWhereDrawn(page, 'button', run.send);
    await heading(page, run.is.opened);
    const { refs, pulls } = await app.github.remote();
    expect(Object.keys(refs)).toHaveLength(2);
    expect(pulls).toMatchObject([{ title: PULL, base: 'main' }]);
    await pressWhereDrawn(page, 'button', w.back);
    await expect.poll(() => cards(page, run.justOpened)).toEqual([PULL, words.pull.onGitHub]);
    expect(await page.getByRole('list', { name: words.station.work, exact: true }).count()).toBe(0);
  },
  120_000,
);
