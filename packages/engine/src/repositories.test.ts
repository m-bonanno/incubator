import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isToConfirm, type Choices } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GhFailure } from './gh.ts';
import {
  answered,
  checkRun,
  checksRule,
  mergedReply,
  mineOf,
  NOT_FOUND,
  pullReply,
  pullRequestRule,
  repository,
  type MadeUp,
  type MadeUpPull,
  type Replies,
} from './fixtures/made-up-github.ts';
import { noWatch } from './fixtures/no-watch.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import { waitFor } from './fixtures/wait-for.ts';
import { openProfilesFile, type Kept, type ProfilesFile } from './profiles-file.ts';
import { createRepositories } from './repositories.ts';

const SHOP: MadeUp = {
  id: 7,
  name: 'acme/made-up-shop',
  branches: {
    main: {
      rules: [checksRule(['Build'])],
      seen: [[checkRun('Lint'), checkRun('Build')]],
      workflows: { 'release.yml': 'on: {push: {branches: [main]}}' },
    },
    next: {
      rules: [pullRequestRule({ required_approving_review_count: 2 })],
      seen: [[checkRun('Unit')]],
    },
  },
};
const TOOLS: MadeUp = {
  id: 8,
  name: 'acme/made-up-tools',
  defaultBranch: 'trunk',
  ways: ['rebase'],
  branches: { trunk: {} },
};
const OLD: MadeUp = { id: 9, name: 'acme/made-up-old', listed: { isArchived: true } };

const github = (...all: MadeUp[]): Replies =>
  Object.fromEntries([
    ['mine', mineOf(...all)],
    ...all.flatMap((one) => Object.entries(repository(one))),
  ]);
const choices = (change: Partial<Choices> = {}): Choices => ({
  base: 'main',
  way: 'squash',
  checks: ['Lint'],
  release: { how: 'by hand' },
  ...change,
});

let folder: string;
let gh: ReturnType<typeof pretendGh>;
const path = () => join(folder, 'profiles.json');

async function open(file?: ProfilesFile) {
  return createRepositories({
    gh,
    file: file ?? (await openProfilesFile(folder)),
    watch: noWatch,
  });
}

/** With the shop added, on `base`. */
async function withShop(change: Partial<Choices> = {}) {
  const repositories = await open();
  await repositories.mine();
  const { seen } = await repositories.look(7, change.base);
  await repositories.confirm({ id: 7, seen, choices: choices(change) });
  return repositories;
}

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'monster-oven-repositories-'));
  gh = pretendGh(github(SHOP, TOOLS, OLD));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(folder, { recursive: true, force: true });
});

describe('a look at a repository', () => {
  it('tells the facts of the default branch, what is supposed and what can be added', async () => {
    const repositories = await open();
    await repositories.mine();
    expect(await repositories.look(7)).toEqual({
      seen: expect.stringMatching(/^[\w-]{36}$/) as string,
      id: 7,
      name: 'acme/made-up-shop',
      facts: expect.objectContaining({
        base: { name: 'main', is: 'there' },
        checks: { list: [{ name: 'Build', app: 15368 }], whole: true },
      }) as object,
      supposed: {
        names: 'conventional',
        base: 'main',
        release: { how: 'by itself', workflow: '.github/workflows/release.yml' },
      },
      offered: ['Build', 'Lint'],
      apps: { 15368: 'GitHub Actions' },
      branches: ['main', 'next'],
    });
    expect(repositories.state()).toEqual({ repositories: [] });
  });

  it('tells those of another branch when it is asked for', async () => {
    const repositories = await open();
    await repositories.mine();
    const { facts, offered, supposed } = await repositories.look(7, 'next');
    expect(facts.approvals.count).toBe(2);
    expect(facts.checks.list).toEqual([]);
    expect(offered).toEqual(['Unit']);
    expect(supposed.base).toBe('main');
  });

  it.each([
    ['not in the list', 404],
    ['in the list, and cannot be chosen', 9],
  ])('is refused for one that is %s, and starts nothing', async (_, id) => {
    const repositories = await open();
    await repositories.mine();
    gh.ask.mockClear();
    await expect(repositories.look(id)).rejects.toMatchObject({ kind: 'not listed' });
    expect(gh.ask).not.toHaveBeenCalled();
  });

  it('is refused before the list was read', async () => {
    await expect((await open()).look(7)).rejects.toMatchObject({ kind: 'not listed' });
    expect(gh.ask).not.toHaveBeenCalled();
  });

  it('says that the repository is not found', async () => {
    const repositories = await open();
    await repositories.mine();
    gh.says({ mine: mineOf(SHOP), 'profile R_7': NOT_FOUND });
    await expect(repositories.look(7)).rejects.toMatchObject({ kind: 'not found' });
  });

  it('is of a base that is gone, when GitHub says so', async () => {
    const repositories = await open();
    await repositories.mine();
    expect((await repositories.look(7, 'made-up')).facts.base).toEqual({
      name: 'made-up',
      is: 'gone',
    });
  });
});

describe('a look at a repository that was added', () => {
  it('is of the base that was confirmed, with what was chosen', async () => {
    const repositories = await withShop({ base: 'next', checks: ['Unit'] });
    const looked = await repositories.look(7);
    expect(looked.facts.base).toEqual({ name: 'next', is: 'there' });
    expect(looked.choices).toEqual(choices({ base: 'next', checks: ['Unit'] }));
  });

  it('still offers a check that was added and is seen no more, on that base alone', async () => {
    const repositories = await withShop();
    const quiet = { main: { ...SHOP.branches?.main, seen: [] }, next: { seen: [] } };
    gh.says(github({ ...SHOP, branches: quiet }));
    expect((await repositories.look(7)).offered).toEqual(['Lint']);
    expect((await repositories.look(7, 'next')).offered).toEqual([]);
  });

  it('is of the new name when the base was renamed, with both names', async () => {
    const repositories = await withShop();
    const { main, next } = SHOP.branches ?? {};
    gh.says(
      github({
        ...SHOP,
        defaultBranch: 'next',
        branches: { stable: { ...main, seen: [] }, ...(next ? { next } : {}) },
        renamed: { main: 'stable' },
      }),
    );
    const looked = await repositories.look(7);
    expect(looked.renamed).toEqual({ from: 'main', to: 'stable' });
    expect(looked.facts.base).toEqual({ name: 'stable', is: 'there' });
    expect(looked.facts.checks.list).toEqual([{ name: 'Build', app: 15368 }]);
    expect(looked.supposed.base).toBe('stable');
    expect(looked.offered).toEqual(['Lint']);
    await repositories.confirm({
      id: 7,
      seen: looked.seen,
      choices: choices({ base: 'stable' }),
    });
    expect(repositories.state().repositories[0]?.profile.choices.base).toBe('stable');
  });

  it('is thrown away when the repository is taken off meanwhile', async () => {
    const repositories = await withShop();
    const answer = gh.ask.getMockImplementation();
    const gate = Promise.withResolvers<undefined>();
    gh.ask.mockImplementationOnce(async (call) => {
      await gate.promise;
      if (!answer) throw new Error('No answer');
      return answer(call);
    });
    const looking = repositories.look(7);
    await repositories.remove(7);
    gate.resolve(undefined);
    await expect(looking).rejects.toMatchObject({ kind: 'look again' });
    expect(repositories.state()).toEqual({ repositories: [] });
  });
});

describe('a confirm', () => {
  it("keeps the engine's own facts with the choices, also after a new start", async () => {
    const repositories = await open();
    await repositories.mine();
    const { seen, facts } = await repositories.look(7);
    await repositories.confirm({ id: 7, seen, choices: choices() });
    const added = {
      repositories: [{ id: 7, name: 'acme/made-up-shop', profile: { facts, choices: choices() } }],
    };
    expect(repositories.state()).toEqual(added);
    expect((await open()).state()).toEqual(added);
  });

  it('of two repositories at once keeps both, each with its own', async () => {
    const repositories = await open();
    await repositories.mine();
    const [shop, tools] = await Promise.all([repositories.look(7), repositories.look(8)]);
    await Promise.all([
      repositories.confirm({ id: 7, seen: shop.seen, choices: choices() }),
      repositories.confirm({
        id: 8,
        seen: tools.seen,
        choices: { base: 'trunk', checks: [], release: { how: 'never' } },
      }),
    ]);
    const all = (await open()).state().repositories;
    expect(
      all.map(({ name, profile }) => [name, profile.choices, profile.facts.ways.list]),
    ).toEqual([
      ['acme/made-up-shop', choices(), ['squash', 'merge']],
      ['acme/made-up-tools', { base: 'trunk', checks: [], release: { how: 'never' } }, ['rebase']],
    ]);
  });

  it('again takes the place of the old one', async () => {
    const repositories = await withShop();
    const { seen } = await repositories.look(7);
    await repositories.confirm({ id: 7, seen, choices: choices({ way: 'merge' }) });
    const all = repositories.state().repositories;
    expect(all.map(({ profile }) => profile.choices.way)).toEqual(['merge']);
  });

  it.each<[string, (seen: string) => { id: number; seen: string; choices: Choices }]>([
    ['nobody saw', () => ({ id: 7, seen: 'made-up', choices: choices() })],
    ['was seen of another repository', (seen) => ({ id: 8, seen, choices: choices() })],
    ['is of another base', (seen) => ({ id: 7, seen, choices: choices({ base: 'next' }) })],
    ['has a way not allowed', (seen) => ({ id: 7, seen, choices: choices({ way: 'rebase' }) })],
    ['has a check not offered', (seen) => ({ id: 7, seen, choices: choices({ checks: ['x'] }) })],
  ])('is refused when what it confirms %s', async (_, asked) => {
    const repositories = await open();
    await repositories.mine();
    const { seen } = await repositories.look(7);
    await expect(repositories.confirm(asked(seen))).rejects.toMatchObject({ kind: 'look again' });
    expect(repositories.state()).toEqual({ repositories: [] });
    await expect(readFile(path())).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('is refused for what was seen before the repository was taken off', async () => {
    const repositories = await withShop();
    const { seen } = await repositories.look(7);
    await repositories.remove(7);
    await expect(repositories.confirm({ id: 7, seen, choices: choices() })).rejects.toMatchObject({
      kind: 'look again',
    });
  });

  it('does not bring back a repository that is being taken off', async () => {
    const repositories = await withShop();
    const { seen } = await repositories.look(7);
    const removing = repositories.remove(7);
    const confirming = repositories.confirm({ id: 7, seen, choices: choices() });
    await expect(confirming).rejects.toMatchObject({ kind: 'look again' });
    await removing;
    expect((await open()).state()).toEqual({ repositories: [] });
  });

  it('that cannot be written changes nothing, and says so with no name', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const file: ProfilesFile = {
      read: () => Promise.resolve({ readable: true, repositories: [] }),
      write: () => Promise.reject(Object.assign(new Error('acme'), { code: 'ENOSPC' })),
    };
    const repositories = await open(file);
    await repositories.mine();
    const { seen } = await repositories.look(7);
    await expect(repositories.confirm({ id: 7, seen, choices: choices() })).rejects.toMatchObject({
      kind: 'not written',
    });
    expect(repositories.state()).toEqual({ repositories: [] });
    expect(log.mock.calls).toEqual([['The profiles were not written: ENOSPC']]);
  });
});

describe('the checks that run here', () => {
  const own = ['lint', 'test'];
  const told = (one: Awaited<ReturnType<typeof open>>) =>
    one.state().repositories.map(({ ownChecks }) => ownChecks);

  it('are kept in their order, also after a new start and a new confirm', async () => {
    const repositories = await withShop();
    expect(told(repositories)).toEqual([undefined]);
    await repositories.confirmChecks(7, own);
    expect(told(repositories)).toEqual([own]);

    const again = await open();
    expect(told(again)).toEqual([own]);
    await again.mine();
    const { seen } = await again.look(7);
    await again.confirm({ id: 7, seen, choices: choices({ way: 'merge' }) });
    expect(told(await open())).toEqual([own]);
  });

  it('are refused for a repository that is not there', async () => {
    const repositories = await withShop();
    await expect(repositories.confirmChecks(8, own)).rejects.toMatchObject({ kind: 'not listed' });
    await repositories.remove(7);
    await expect(repositories.confirmChecks(7, own)).rejects.toMatchObject({ kind: 'not listed' });
  });
});

describe('taking a repository off', () => {
  it('forgets it, in the file too, and leaves the others', async () => {
    const repositories = await withShop();
    const { seen } = await repositories.look(8);
    await repositories.confirm({
      id: 8,
      seen,
      choices: { base: 'trunk', checks: [], release: { how: 'never' } },
    });
    expect(await readFile(path(), 'utf8')).toContain('made-up-shop');
    await repositories.remove(7);
    expect(repositories.state().repositories.map(({ id }) => id)).toEqual([8]);
    expect(await readFile(path(), 'utf8')).not.toContain('made-up-shop');
  });
});

describe('the list to choose from', () => {
  it('says which are added, and which cannot be', async () => {
    const repositories = await withShop();
    expect(await repositories.mine()).toEqual({
      repositories: [
        { id: 7, name: 'acme/made-up-shop', whyNot: 'added' },
        { id: 8, name: 'acme/made-up-tools' },
        { id: 9, name: 'acme/made-up-old', whyNot: 'archived' },
      ],
      whole: true,
    });
  });

  it('passes on why GitHub was not read', async () => {
    const repositories = await open();
    gh.says(new GhFailure('no network'));
    await expect(repositories.mine()).rejects.toMatchObject({ kind: 'no network' });
  });
});

describe('with a file that cannot be read', () => {
  it('says where it is, writes nothing, and goes on once it can be read', async () => {
    await writeFile(path(), 'made up');
    const repositories = await open();
    await repositories.refresh();
    expect(repositories.state()).toEqual({ repositories: [], unreadable: path() });
    await repositories.mine();
    const { seen } = await repositories.look(7);
    const confirm = () => repositories.confirm({ id: 7, seen, choices: choices() });
    await expect(confirm()).rejects.toMatchObject({ kind: 'unreadable' });
    await expect(repositories.remove(7)).rejects.toMatchObject({ kind: 'unreadable' });
    expect(await readFile(path(), 'utf8')).toBe('made up');

    await rm(path());
    await repositories.refresh();
    expect(repositories.state()).toEqual({ repositories: [] });
    await confirm();
    expect(repositories.state().repositories).toHaveLength(1);
  });

  it('is not read again while it can be', async () => {
    const repositories = await withShop();
    await rm(path());
    await mkdir(path());
    await repositories.refresh();
    expect(repositories.state().repositories).toHaveLength(1);
  });
});

describe('what is open in the repositories that were added', () => {
  const pulls = [
    { title: 'Ready', closes: [12], checks: [answered('Build'), answered('Lint')] },
    { title: 'Broken', checks: [answered('Build', 'FAILURE'), answered('Lint')] },
    { title: 'Elsewhere', base: 'next', checks: [answered('Build')] },
  ];
  const open = { issues: ['A made-up issue'], totalIssues: 3, pulls };
  const stateOf = (repositories: Awaited<ReturnType<typeof withShop>>) =>
    repositories.state().repositories[0];

  it('is read once started, with the state of each pull request by the profile', async () => {
    gh.says(github({ ...SHOP, open }));
    const repositories = await withShop();
    expect(stateOf(repositories)).not.toHaveProperty('open');

    repositories.start();
    await waitFor(() => {
      expect(stateOf(repositories)).toHaveProperty('open');
    });
    const { issues, pulls: read, readAt } = stateOf(repositories)?.open ?? {};
    expect(issues).toMatchObject({ total: 3, list: [{ title: 'A made-up issue' }] });
    expect(Date.now() - (readAt ?? 0)).toBeLessThan(10_000);
    expect(read?.list.map(({ title, state, waits }) => [title, state?.is, waits])).toEqual([
      ['Ready', 'green', 'your ok'],
      ['Broken', 'red', 'its state'],
      ['Elsewhere', undefined, 'its state'],
    ]);
    expect(read?.list[0]).toMatchObject({ closes: [12] });
    expect(JSON.stringify(read)).not.toContain('checks');
    repositories.stop();
  });

  it('follows the profile as soon as it is confirmed again', async () => {
    const lint = [{ title: 'No lint yet', checks: [answered('Build')] }];
    gh.says(github({ ...SHOP, open: { pulls: lint } }));
    const repositories = await withShop();
    repositories.start();
    const first = () => stateOf(repositories)?.open?.pulls.list[0]?.state;
    await waitFor(() => {
      expect(first()).toEqual({ is: 'waiting', running: [], notStarted: ['Lint'] });
    });
    const { seen } = await repositories.look(7);
    await repositories.confirm({ id: 7, seen, choices: choices({ checks: [] }) });
    expect(first()).toEqual({ is: 'green', skipped: [] });
    repositories.stop();
  });

  it('has the new name of one that was renamed', async () => {
    const repositories = await withShop();
    gh.says(github({ ...SHOP, name: 'acme/new-name' }));
    repositories.start();
    await waitFor(() => {
      expect(stateOf(repositories)?.name).toBe('acme/new-name');
    });
    repositories.stop();
  });

  it('says why GitHub cannot be read, and what is wrong with one repository', async () => {
    const repositories = await withShop();
    gh.says(new GhFailure('signed out'));
    repositories.start();
    await waitFor(() => {
      expect(repositories.state().failure).toEqual({ kind: 'signed out' });
    });
    repositories.stop();

    const other = await openedAgain(new GhFailure('not found'));
    await waitFor(() => {
      expect(other.state().repositories[0]?.failure).toEqual({ kind: 'not found' });
    });
    other.stop();
  });

  /** Opened again with the file that is there, and GitHub that says this. */
  async function openedAgain(says: GhFailure) {
    gh.says(says);
    const again = await createRepositories({
      gh,
      file: await openProfilesFile(folder),
      watch: noWatch,
    });
    again.start();
    return again;
  }
});

describe('a profile that changes on GitHub', () => {
  type Repositories = Awaited<ReturnType<typeof open>>;
  const MINUTE = 60_000;
  const running: Repositories[] = [];
  const first = (repositories: Repositories) => {
    const [one] = repositories.state().repositories;
    if (!one) throw new Error('No repository');
    return one;
  };
  const main = SHOP.branches?.main ?? {};
  const shopWith = (change: object, more: Partial<MadeUp> = {}): MadeUp => ({
    ...SHOP,
    ...more,
    branches: { ...SHOP.branches, main: { ...main, ...change } },
  });
  const STRICTER = shopWith({ rules: [checksRule(['Build', 'Scan'])] });
  const scan = [{ name: 'Build', app: 15368 }];
  const CHECKS = {
    point: 'checks',
    before: { list: scan, whole: true },
    after: { list: [...scan, { name: 'Scan', app: 15368 }], whole: true },
  };

  /** Opened with what is in the file, and read until the rules are read too. */
  async function openedAgain() {
    const repositories = await open();
    running.push(repositories);
    repositories.start();
    await rulesRead();
    // Takes its turn after what was read, which is then in the file.
    await repositories.refresh();
    return repositories;
  }
  const rulesCalls = () => gh.ask.mock.calls.filter(([{ name }]) => name === 'profile').length;
  async function rulesRead() {
    const before = rulesCalls();
    await waitFor(() => {
      expect(rulesCalls()).toBeGreaterThan(before);
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  afterEach(() => {
    for (const one of running.splice(0)) one.stop();
    vi.useRealTimers();
  });

  it('is to confirm again at the next start, with before and after, and is not touched', async () => {
    const { profile } = first(await withShop());
    gh.says(github(STRICTER));
    const now = first(await openedAgain());
    expect(now.changes).toEqual([CHECKS]);
    expect(isToConfirm(now)).toBe(true);
    expect(now.profile).toEqual(profile);
  });

  it('is so within five minutes while it runs, and no more once it is set back', async () => {
    let content: readonly Kept[] = [];
    const file: ProfilesFile = {
      read: () => Promise.resolve({ readable: true, repositories: content }),
      write: (next) => {
        content = next;
        return Promise.resolve();
      },
    };
    vi.useFakeTimers();
    const repositories = await open(file);
    running.push(repositories);
    await repositories.mine();
    const { seen } = await repositories.look(7);
    await repositories.confirm({ id: 7, seen, choices: choices() });
    repositories.start();
    await vi.advanceTimersByTimeAsync(3 * MINUTE);
    expect(first(repositories)).not.toHaveProperty('changes');

    gh.says(github(STRICTER));
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(first(repositories).changes).toEqual([CHECKS]);

    gh.says(github(SHOP));
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(first(repositories)).not.toHaveProperty('changes');

    // What it costs, for the docs: what is open and what was merged are a query each, and the
    // rules take one and four other calls each time.
    gh.ask.mockClear();
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    const names = gh.ask.mock.calls.map(([{ name }]) => name);
    const times = (name: string) => names.filter((one) => one === name).length;
    expect(times('open')).toBe(60);
    expect(times('merged')).toBe(60);
    expect(names).toHaveLength(2 * 60 + 5 * 15);
    expect(['profile', 'branch', 'protection', 'rules', 'workflows'].map(times)).toEqual(
      Array(5).fill(15),
    );
  });

  it('counts a new check at once, and one that is required no more until the confirm', async () => {
    const pulls = (...names: string[]) => ({
      pulls: [{ title: 'Ready', checks: names.map((name) => answered(name)) }],
    });
    const stateOf = (one: Repositories) => first(one).open?.pulls.list[0]?.state;
    await withShop();
    gh.says(github({ ...STRICTER, open: pulls('Build', 'Lint') }));
    const repositories = await openedAgain();
    expect(stateOf(repositories)).toEqual({ is: 'waiting', running: [], notStarted: ['Scan'] });

    gh.says(github({ ...shopWith({ rules: [] }), open: pulls('Lint') }));
    const again = await openedAgain();
    expect(stateOf(again)).toEqual({ is: 'waiting', running: [], notStarted: ['Build'] });
    const { seen } = await again.look(7);
    await again.confirm({ id: 7, seen, choices: choices() });
    expect(stateOf(again)).toEqual({ is: 'green', skipped: [] });
  });

  it('is never called green while GitHub does not say which checks it requires', async () => {
    const ready = { pulls: [{ title: 'Ready', checks: [answered('Build'), answered('Lint')] }] };
    await withShop();
    const refused = { status: 403, body: { message: 'Made up' } };
    gh.says(github(shopWith({ rules: refused }, { open: ready })));
    const now = first(await openedAgain());
    expect(now).not.toHaveProperty('changes');
    expect(now.open?.pulls.list[0]?.state).toEqual({ is: 'unknown', why: 'required not told' });
  });

  it.each([
    ['no network', new GhFailure('no network')],
    ['a refused sign-in', new GhFailure('refused')],
    ['a repository not found', { 'open R_7': NOT_FOUND, 'profile R_7 main': NOT_FOUND }],
    ['another name', github({ ...SHOP, name: 'acme/another-name' })],
    ['a new tag and a new release', github({ ...SHOP, tags: 1, releases: 1 })],
  ])('has no mark for %s', async (_, says) => {
    await withShop();
    gh.says(says);
    const repositories = await open();
    running.push(repositories);
    repositories.start();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(first(repositories)).not.toHaveProperty('changes');
  });

  it.each([
    ['no network', new GhFailure('no network')],
    ['a repository not found', { 'open R_7': NOT_FOUND, 'profile R_7 main': NOT_FOUND }],
  ])('keeps its mark at a start with %s', async (_, says) => {
    await withShop();
    gh.says(github(STRICTER));
    await openedAgain();
    gh.says(says);
    const repositories = await open();
    running.push(repositories);
    expect(first(repositories).changes).toEqual([CHECKS]);
    repositories.start();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(first(repositories).changes).toEqual([CHECKS]);
  });

  it('says that its rules could not be read again', async () => {
    await withShop();
    gh.says({ ...github(SHOP), 'profile R_7 main': NOT_FOUND });
    const repositories = await openedAgain();
    expect(first(repositories)).toMatchObject({ rulesNotRead: true, open: {} });
  });

  it('has no mark once it is confirmed, and keeps what was confirmed', async () => {
    await withShop();
    gh.says(github(STRICTER));
    const repositories = await openedAgain();
    const { seen, facts, changes } = await repositories.look(7);
    expect(changes).toEqual([CHECKS]);
    await repositories.confirm({ id: 7, seen, choices: choices() });
    expect(first(repositories)).not.toHaveProperty('changes');
    expect(first(repositories).profile.facts).toEqual(facts);
    expect(first(await open())).not.toHaveProperty('changes');
  });

  it('stays marked by what was read after the look that is confirmed', async () => {
    const repositories = await withShop();
    const { seen } = await repositories.look(7);
    gh.says(github(STRICTER));
    await repositories.look(7);
    await repositories.confirm({ id: 7, seen, choices: choices() });
    expect(first(repositories).changes).toEqual([CHECKS]);
    expect(first(await open()).changes).toEqual([CHECKS]);
  });

  it('is not marked by a read that began before the confirm', async () => {
    const repositories = await withShop();
    running.push(repositories);
    gh.says(github(STRICTER));
    const { seen } = await repositories.look(7);
    gh.says(github(SHOP));
    const { promise: gate, resolve: letGo } = Promise.withResolvers<undefined>();
    const ask = gh.ask.getMockImplementation();
    gh.ask.mockImplementation(async (call) => {
      const answer = await ask?.(call);
      if (call.name === 'profile') await gate;
      if (!answer) throw new Error('Never');
      return answer;
    });
    repositories.start();
    await waitFor(() => {
      expect(gh.ask.mock.lastCall?.[0].name).toBe('workflows');
    });
    await repositories.confirm({ id: 7, seen, choices: choices() });
    letGo(undefined);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(first(repositories)).not.toHaveProperty('changes');
  });

  it('is read by a look too, on the base that was confirmed alone', async () => {
    const repositories = await withShop();
    gh.says(github(STRICTER));
    expect(await repositories.look(7, 'next')).not.toHaveProperty('changes');
    expect(first(repositories)).not.toHaveProperty('changes');
    await repositories.look(7);
    expect(first(repositories).changes).toEqual([CHECKS]);
    gh.says(github(SHOP));
    expect(await repositories.look(7)).not.toHaveProperty('changes');
    expect(first(repositories)).not.toHaveProperty('changes');
  });

  it.each<[string, Partial<MadeUp>, object]>([
    [
      'renamed',
      { defaultBranch: 'trunk', branches: { trunk: main }, renamed: { main: 'trunk' } },
      { name: 'main', is: 'renamed', to: 'trunk' },
    ],
    ['gone', { defaultBranch: 'trunk', branches: { trunk: main } }, { name: 'main', is: 'gone' }],
  ])('says that its base is %s, and nothing else', async (_, change, after) => {
    await withShop();
    gh.says(github({ ...SHOP, ...change }));
    const repositories = await openedAgain();
    const changes = [{ point: 'base', before: { name: 'main', is: 'there' }, after }];
    expect(first(repositories).changes).toEqual(changes);
    expect((await repositories.look(7)).changes).toEqual(changes);
    const { seen } = await repositories.look(7, 'trunk');
    await repositories.confirm({ id: 7, seen, choices: choices({ base: 'trunk' }) });
    expect(first(repositories)).not.toHaveProperty('changes');
  });

  it('says what else changed with the name of its base, and counts both reads', async () => {
    await withShop();
    const stricter = STRICTER.branches?.main;
    gh.says(
      github({
        ...SHOP,
        defaultBranch: 'trunk',
        branches: { trunk: stricter ?? {} },
        renamed: { main: 'trunk' },
      }),
    );
    const repositories = await openedAgain();
    const changes = [
      {
        point: 'base',
        before: { name: 'main', is: 'there' },
        after: { name: 'main', is: 'renamed', to: 'trunk' },
      },
      CHECKS,
    ];
    expect(first(repositories).changes).toEqual(changes);
    const looked = await repositories.look(7);
    expect(looked.changes).toEqual(changes);
    await repositories.confirm({
      id: 7,
      seen: looked.seen,
      choices: choices({ base: 'trunk' }),
    });
    expect(first(repositories)).not.toHaveProperty('changes');
  });

  it('is marked also when the file cannot be written, and the log has no name', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const kept = first(await withShop());
    const file = await openProfilesFile(folder);
    const broken = { ...file, write: () => Promise.reject(new Error('made-up-shop')) };
    gh.says(github(STRICTER));
    const repositories = await open(broken);
    const { changes } = await repositories.look(kept.id);
    expect(changes).toEqual([CHECKS]);
    expect(first(repositories).changes).toEqual([CHECKS]);
    expect(log.mock.calls.flat().join(' ')).not.toContain('made-up-shop');
  });
});

describe('one pull request, asked for now', () => {
  const commit = 'b'.repeat(40);
  const checks = [answered('Build'), answered('Lint')];
  const says = (pull: Partial<MadeUpPull>, shop: MadeUp = SHOP) => {
    const one = { title: 'made up', commit, checks, ...pull };
    gh.says({ ...github(shop, TOOLS, OLD), ...pullReply(shop, 12, one) });
  };
  const ruled = (bypass: string): MadeUp => {
    const rules = [checksRule(['Build']), pullRequestRule({ required_approving_review_count: 0 })];
    return { ...SHOP, branches: { main: { ...SHOP.branches?.main, rules, bypass } } };
  };

  it('has its last commit, and waits for the person when it is green', async () => {
    const repositories = await withShop();
    says({});
    const { press, pull, profile, required } = await repositories.pullNow(7, 12);
    expect(press).toEqual({
      ...{ is: 'open', commit, account: 'made-up-person' },
      ...{ waits: 'your ok', isToConfirm: false },
    });
    expect(pull).toMatchObject({ commit, state: { is: 'green' }, headline: 'made up (#12)' });
    expect(profile.choices.way).toBe('squash');
    expect(required).toEqual(['Build', 'Lint']);
  });

  it('counts the checks of GitHub and those of the profile', async () => {
    const repositories = await withShop();
    for (const red of ['Build', 'Lint']) {
      const now = checks.map((one) => (one.name === red ? answered(red, 'FAILURE') : one));
      says({ checks: now });
      expect((await repositories.pullNow(7, 12)).press.waits).toBe('its state');
    }
    says({ checks: checks.slice(1) });
    expect((await repositories.pullNow(7, 12)).press.waits).toBe('its state');
  });

  it('has the rules as they are now: one that is new has to be confirmed first', async () => {
    const repositories = await withShop();
    const main = { ...SHOP.branches?.main, rules: [checksRule(['Build', 'Added'])] };
    says({}, { ...SHOP, branches: { main } });
    expect((await repositories.pullNow(7, 12)).press).toMatchObject({
      ...{ isToConfirm: true, waits: 'its state' },
    });
  });

  it('goes round an approval only when GitHub says that the person may', async () => {
    gh.says(github(ruled('never'), TOOLS, OLD));
    const repositories = await withShop();
    const own = { mine: true, review: 'REVIEW_REQUIRED', mergeState: 'BLOCKED' } as const;
    for (const [bypass, waits] of [
      ['never', 'another approval'],
      ['pull_requests_only', 'your ok, with no approval'],
    ] as const) {
      says(own, ruled(bypass));
      expect((await repositories.pullNow(7, 12)).press.waits).toBe(waits);
    }
    // And a red check is never gone round.
    says({ ...own, checks: [answered('Build', 'FAILURE')] }, ruled('pull_requests_only'));
    expect((await repositories.pullNow(7, 12)).press.waits).toBe('its state');
  });

  /** An approval is missing that the person may go round, and it may have to be up to date. */
  const withUpdates = (strict: boolean): MadeUp => {
    const may = ruled('always');
    const rules = [
      checksRule(['Build'], { strict_required_status_checks_policy: strict }),
      pullRequestRule(),
    ];
    return { ...may, branches: { main: { ...may.branches?.main, rules } } };
  };

  it.each<[string, string | undefined, boolean, string]>([
    ['holds its base', 'ahead', true, 'your ok, with no approval'],
    ['is its base', 'identical', true, 'your ok, with no approval'],
    ['is behind its base', 'diverged', true, 'an update'],
    ['is behind, and nobody asks for it', 'diverged', false, 'your ok, with no approval'],
  ])(
    'does not go round an update with the approval: one that %s',
    async (_, status, strict, waits) => {
      const shop = withUpdates(strict);
      gh.says(github(shop, TOOLS, OLD));
      const repositories = await withShop();
      const own = { mine: true, review: 'REVIEW_REQUIRED', mergeState: 'BLOCKED' } as const;
      const one = { title: 'made up', commit, checks, ...own };
      const compared = `repositories/7/compare/refs%2Fheads%2Fmain...${commit}?per_page=1&page=2`;
      gh.says({
        ...{ ...github(shop, TOOLS, OLD), ...pullReply(shop, 12, one) },
        [compared]: { body: { status } },
      });
      expect((await repositories.pullNow(7, 12)).press.waits).toBe(waits);
    },
  );

  it('is not known when GitHub does not say whether it holds its base', async () => {
    const shop = withUpdates(true);
    gh.says(github(shop, TOOLS, OLD));
    const repositories = await withShop();
    const own = { mine: true, review: 'REVIEW_REQUIRED', mergeState: 'BLOCKED' } as const;
    says(own, shop);
    await expect(repositories.pullNow(7, 12)).rejects.toThrow('unexpected');
    const one = { title: 'made up', commit, checks, ...own };
    gh.says({
      ...{ ...github(shop, TOOLS, OLD), ...pullReply(shop, 12, one) },
      [`repositories/7/compare/refs%2Fheads%2Fmain...${commit}?per_page=1&page=2`]: { body: {} },
    });
    await expect(repositories.pullNow(7, 12)).rejects.toThrow('unexpected');
    // With nothing to go round GitHub itself looks at it, and is not asked.
    says({ mine: true, mergeState: 'CLEAN', review: 'APPROVED' }, shop);
    expect((await repositories.pullNow(7, 12)).press.waits).toBe('your ok');
  });

  it('is refused for a repository that was not added', async () => {
    const repositories = await open();
    await expect(repositories.pullNow(7, 12)).rejects.toMatchObject({ kind: 'not listed' });
  });
});

it('says what became of those that were merged, by the workflow of the profile', async () => {
  const release = { how: 'by itself', workflow: '.github/workflows/release.yml' } as const;
  const repositories = await withShop({ release });
  const at = (hour: number) => `2027-01-01T${String(hour)}:00:00Z`;
  const run = { path: release.workflow, word: 'IN_PROGRESS' };
  const merged = [
    { number: 3, commit: 'c'.repeat(40), at: at(12), runs: [run] },
    { number: 2, commit: 'b'.repeat(40), at: at(11), runs: [{ path: 'another.yml' }] },
    { number: 1, commit: 'a'.repeat(40), at: at(10) },
  ];
  const tag = { name: 'v1.0.0-beta.1', commit: 'a'.repeat(40), at: at(10) };
  gh.says({ ...github(SHOP, TOOLS, OLD), ...mergedReply(SHOP, 'main', merged, [tag]) });
  repositories.start();
  await waitFor(() => {
    expect(repositories.state().repositories[0]?.merged).toHaveLength(3);
  });
  repositories.stop();
  const all = repositories.state().repositories[0]?.merged ?? [];
  expect(all.map((one) => [one.number, one.release.is])).toEqual([
    ...[
      [3, 'at work'],
      [2, 'not started'],
      [1, 'out'],
    ],
  ]);
  expect(all[2]?.release).toMatchObject({ version: { name: 'v1.0.0-beta.1' } });
  expect(all[2]).toMatchObject({ author: 'made-up-person' });
  expect(repositories.state().repositories[0]?.versions).toMatchObject({
    beta: { name: 'v1.0.0-beta.1' },
  });
});

it('says that a later version brought out one that failed, also with no release on GitHub', async () => {
  const release = { how: 'by itself', workflow: '.github/workflows/release.yml' } as const;
  const repositories = await withShop({ release });
  const [commit, later] = ['a'.repeat(40), 'b'.repeat(40)];
  const runs = [{ path: release.workflow, word: 'FAILURE' }];
  const merged = [{ number: 1, commit, at: '2027-01-01T10:00:00Z', runs }];
  const tag = { name: 'v1.0.1', commit: later, at: '2027-01-01T11:00:00Z' };
  gh.says({
    ...{ ...github(SHOP, TOOLS, OLD), ...mergedReply(SHOP, 'main', merged, [tag]) },
    [`repositories/7/compare/${commit}...${later}?per_page=1&page=2`]: {
      body: { status: 'ahead' },
    },
  });
  repositories.start();
  await waitFor(() => {
    expect(repositories.state().repositories[0]?.merged?.[0]?.release).toMatchObject({
      ...{ is: 'out', hadFailed: true, version: { name: 'v1.0.1' } },
    });
  });
  repositories.stop();
});
