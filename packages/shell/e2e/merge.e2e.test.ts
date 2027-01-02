import type { Locator, Page } from 'playwright-core';
import { afterEach, describe, expect, it } from 'vitest';
import {
  answered,
  checksRule,
  mergedReply,
  mineOf,
  pullReply,
  pullRequestRule,
  repository,
  type MadeUp,
  type MadeUpMerged,
  type MadeUpPull,
  type MadeUpTag,
} from '../../engine/src/fixtures/made-up-github.ts';
import { cleanUp, NARROW, openApp, pageOf, type OpenedApp } from './open-app.ts';
import { leftAfter } from './processes.ts';
import type { Scenario } from './stand-in/make.ts';

afterEach(cleanUp);

const RELEASE = '.github/workflows/release.yml';
const commitOf = (letter: string) => letter.repeat(40);
const passed = [answered('Tests'), answered('Phone', 'SKIPPED')];
const pull = (change: Partial<MadeUpPull> = {}): MadeUpPull => ({
  ...{ title: 'feat: made up', commit: commitOf('a'), checks: passed, mine: true },
  ...{ mergeState: 'BLOCKED', review: 'REVIEW_REQUIRED', closes: [44], files: 7 },
  ...change,
});

const shop = (pulls: readonly MadeUpPull[]): MadeUp => ({
  ...{ id: 7, name: 'acme/made-up-shop', ways: ['squash'] },
  branches: {
    main: {
      rules: [
        checksRule(['Tests', 'Phone']),
        pullRequestRule({ required_approving_review_count: 1 }),
      ],
      ...{ bypass: 'always', root: ['.releaserc.json'] },
      workflows: {
        'release.yml':
          'name: Release\non:\n  push:\n    branches: [main]\njobs:\n  release:\n    steps:\n      - run: npx semantic-release\n',
      },
    },
  },
  open: { pulls },
});

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const before: MadeUpMerged = {
  ...{ number: 150, title: 'fix: an older one', commit: commitOf('1'), at: minutesAgo(200) },
  runs: [{ path: RELEASE }],
};
const firstBeta: MadeUpTag = {
  ...{ name: 'v1.0.0-beta.1', commit: commitOf('1') },
  ...{ at: minutesAgo(200), out: minutesAgo(196) },
};

/** What GitHub says. Without `pulls`, number 200 is merged. */
function github({
  pulls = [],
  merged = [],
  tags = [],
  more = {},
}: {
  readonly pulls?: readonly MadeUpPull[];
  readonly merged?: readonly MadeUpMerged[];
  readonly tags?: readonly MadeUpTag[];
  readonly more?: Scenario;
}): Scenario {
  const one = shop(pulls);
  const [first] = pulls;
  return {
    ...{ mine: mineOf(one), ...repository(one) },
    ...(first && pullReply(one, 200, first)),
    ...mergedReply(one, 'main', [...merged, before], [...tags, firstBeta]),
    ...more,
  };
}

const MERGE = 'repositories/7/pulls/200/merge-async';
const END = 'repositories/7/pulls/200';
const isMerged: Scenario = {
  [MERGE]: { body: { status: 'merged', message: 'made up', details: {} } },
  [END]: {
    body: { merged: true, head: { sha: commitOf('a') }, merge_commit_sha: commitOf('c') },
  },
};
const ours = (word: string): MadeUpMerged => ({
  ...{ number: 200, title: 'feat: made up', commit: commitOf('c'), at: minutesAgo(0), mine: true },
  runs: [{ path: RELEASE, word, number: 2 }],
});

const station = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Stazioni' }).getByRole('listitem', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const read = (page: Page) => button(page, 'Leggi, poi unisci: PR 200');
const hasFocus = (one: Locator) =>
  expect.poll(() => one.evaluate((its) => its === document.activeElement)).toBe(true);
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

async function withShop(says: Scenario): Promise<{ app: OpenedApp; page: Page }> {
  const app = await openApp({ github: says });
  const page = await pageOf(app);
  await button(page, 'Aggiungi un repository').click();
  await page.getByRole('combobox', { name: 'Repository' }).fill('made-up-shop');
  await page.getByRole('option', { name: 'made-up-shop' }).click();
  await button(page, 'Conferma e aggiungi').click();
  await read(page).waitFor();
  // What was merged is read after what is open, and says what usually comes out.
  await station(page, 'Unite e rilasciate').getByText('PR 150').waitFor();
  return { app, page };
}

/** The bodies of what was asked to write on a pull request. */
const merges = async (app: OpenedApp) =>
  (await app.github.calls())
    .filter(({ args }) => args.includes('PUT'))
    .map(({ args, input = '' }) => ({ at: args.at(-1), ...(JSON.parse(input) as object) }));

async function close(app: OpenedApp): Promise<void> {
  const tree = await app.processTree();
  await app.closeWindow();
  expect(await leftAfter(tree)).toEqual([]);
}

describe('the yes to a green pull request', () => {
  it('is for the commit that was read, and its beta is told at the next start', async () => {
    const { app, page } = await withShop(github({ pulls: [pull()] }));
    await read(page).press('Enter');
    await heading(page, 'Se la unisci, di solito esce una beta').waitFor();
    const text = await page.locator('main').innerText();
    for (const words of [
      "Chiude l'issue #44 «Made-up issue 44»",
      '7 file cambiati',
      'commit aaaaaaa, nel ramo «main», con «Squash and merge»',
      '2 controlli richiesti: 1 passato, 1 saltato',
      'Basta il tuo sì',
    ]) {
      expect(text).toContain(words);
    }
    await button(page, 'Vedi i 2 controlli').press('Enter');
    await page.getByRole('listitem').filter({ hasText: 'Phone' }).getByText('Saltato').waitFor();

    // Somebody adds a commit while the person reads.
    await app.github.says(github({ pulls: [pull({ commit: commitOf('b') })], more: isMerged }));
    await button(page, 'Unisci senza approvazione').press('Enter');
    await heading(page, "È cambiata dopo che l'hai letta").waitFor();
    expect(await page.locator('main').innerText()).toContain('Non ho unito niente.');
    expect(await merges(app)).toEqual([]);

    await app.github.says(
      github({
        ...{ pulls: [pull()], merged: [ours('IN_PROGRESS')], tags: [] },
        more: isMerged,
      }),
    );
    await button(page, 'Rileggila qui').press('Enter');
    await button(page, 'Unisci senza approvazione').press('Enter');
    await heading(page, 'Il rilascio è in corso').waitFor();
    expect(await merges(app)).toEqual([
      {
        ...{ at: MERGE, sha: commitOf('a'), merge_method: 'squash' },
        ...{ merge_action: 'direct_merge', bypass_rules: true },
      },
    ]);
    await button(page, 'Indietro').press('Enter');
    await hasFocus(button(page, 'A che punto è: PR 200'));
    expect(await station(page, 'Il tuo OK').innerText()).toContain('Nessuna PR aspetta te');
    await close(app);

    const merged = ours('SUCCESS');
    // The same date: a tag that is a millisecond older than its commit would not count.
    const { commit, at } = merged;
    const beta = { name: 'v1.0.0-beta.2', commit, at, out: at };
    const again = await openApp({
      userData: app.userData,
      github: github({ merged: [merged], tags: [beta], more: isMerged }),
    });
    const next = await pageOf(again, NARROW);
    const title = 'È uscita la beta 1.0.0-beta.2 di made-up-shop';
    await heading(next, title).waitFor();
    await button(next, `Vedi che cosa è uscito: ${title}`).press('Enter');
    await heading(next, 'La beta è fuori').waitFor();
    await button(next, 'Indietro').press('Enter');
    await station(next, 'Unite e rilasciate').waitFor();
    expect(await heading(next, title).count()).toBe(0);
    // Its card has nothing to press.
    await hasFocus(heading(next, 'made-up-shop'));
    expect(await merges(again)).toEqual([]);
  });

  it('leaves the focus where the person is, when the release begins', async () => {
    const pending = { status: 'pending', details: { uuid: 'made-up' } };
    const open = { merged: false, head: { sha: commitOf('a') }, merge_commit_sha: null };
    const { app, page } = await withShop(
      github({
        pulls: [pull()],
        more: {
          [MERGE]: { status: 202, body: pending },
          [`${MERGE}/made-up`]: { body: pending },
          [END]: { body: open },
        },
      }),
    );
    await read(page).press('Enter');
    await button(page, 'Unisci senza approvazione').press('Enter');
    await heading(page, 'Si sta unendo').waitFor();
    await button(page, 'Indietro').press('Enter');
    const see = (name: string) =>
      station(page, name).getByRole('button', { name: 'A che punto è: PR 200', exact: true });
    await hasFocus(see('Il tuo OK'));
    await button(page, 'Nuova idea').focus();
    await app.github.says(
      github({
        merged: [ours('IN_PROGRESS')],
        more: { ...isMerged, [`${MERGE}/made-up`]: { body: { status: 'merged' } } },
      }),
    );
    await see('Unite e rilasciate').waitFor();
    await hasFocus(button(page, 'Nuova idea'));
    expect(await merges(app)).toHaveLength(1);
    await close(app);
  });

  it('says what GitHub answers when it does not merge it, and offers a repair of a release', async () => {
    const said = 'Changes must be made through the merge queue';
    const refused: Scenario = {
      [MERGE]: { status: 405, body: { status: 'failed', details: { message: said } } },
    };
    const failed = { ...ours('FAILURE'), number: 160, title: 'fix: it broke' };
    const { app, page } = await withShop(
      github({ pulls: [pull()], merged: [failed], more: refused }),
    );
    await read(page).press('Enter');
    await page.getByRole('link', { name: 'Vedi il rilascio fallito' }).waitFor();
    await button(page, 'Unisci senza approvazione').press('Enter');
    await heading(page, "GitHub non l'ha unita").waitFor();
    expect(await page.locator('main').innerText()).toContain(`«${said}»`);
    expect(await merges(app)).toHaveLength(1);

    await button(page, 'Indietro').press('Enter');
    const card = station(page, 'Il tuo OK');
    await card.getByText("Non l'ho unita. GitHub non l'ha unita").waitFor();
    await button(page, 'Vedi che cosa fare: PR 160').press('Enter');
    await heading(page, 'La beta non è uscita').waitFor();
    await button(page, 'Nuova idea').press('Enter');
    expect(await page.getByRole('textbox').inputValue()).toBe(
      'Il rilascio della PR 160 è fallito: https://github.com/acme/made-up-shop/actions/runs/2',
    );
  });
});
