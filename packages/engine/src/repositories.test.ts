import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Choices } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GhFailure } from './gh.ts';
import {
  answered,
  checkRun,
  checksRule,
  mineOf,
  NOT_FOUND,
  pullRequestRule,
  repository,
  type MadeUp,
  type Replies,
} from './fixtures/made-up-github.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import { openProfilesFile, type ProfilesFile } from './profiles-file.ts';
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
  return createRepositories({ gh, file: file ?? (await openProfilesFile(folder)) });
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
    { title: 'Ready', checks: [answered('Build'), answered('Lint')] },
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
    await vi.waitFor(() => {
      expect(stateOf(repositories)).toHaveProperty('open');
    });
    const { issues, pulls: read, readAt } = stateOf(repositories)?.open ?? {};
    expect(issues).toMatchObject({ total: 3, list: [{ title: 'A made-up issue' }] });
    expect(Date.now() - (readAt ?? 0)).toBeLessThan(10_000);
    expect(read?.list.map(({ title, state }) => [title, state?.is])).toEqual([
      ['Ready', 'green'],
      ['Broken', 'red'],
      ['Elsewhere', undefined],
    ]);
    expect(JSON.stringify(read)).not.toContain('checks');
    repositories.stop();
  });

  it('follows the profile as soon as it is confirmed again', async () => {
    const lint = [{ title: 'No lint yet', checks: [answered('Build')] }];
    gh.says(github({ ...SHOP, open: { pulls: lint } }));
    const repositories = await withShop();
    repositories.start();
    const first = () => stateOf(repositories)?.open?.pulls.list[0]?.state;
    await vi.waitFor(() => {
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
    await vi.waitFor(() => {
      expect(stateOf(repositories)?.name).toBe('acme/new-name');
    });
    repositories.stop();
  });

  it('says why GitHub cannot be read, and what is wrong with one repository', async () => {
    const repositories = await withShop();
    gh.says(new GhFailure('signed out'));
    repositories.start();
    await vi.waitFor(() => {
      expect(repositories.state().failure).toEqual({ kind: 'signed out' });
    });
    repositories.stop();

    const other = await openedAgain(new GhFailure('not found'));
    await vi.waitFor(() => {
      expect(other.state().repositories[0]?.failure).toEqual({ kind: 'not found' });
    });
    other.stop();
  });

  /** Opened again with the file that is there, and GitHub that says this. */
  async function openedAgain(says: GhFailure) {
    gh.says(says);
    const again = await createRepositories({ gh, file: await openProfilesFile(folder) });
    again.start();
    return again;
  }
});
