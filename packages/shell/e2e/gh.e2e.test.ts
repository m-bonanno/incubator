import { readdir } from 'node:fs/promises';
import { afterEach, expect, it } from 'vitest';
import { cleanUp, newFolder, openApp, type OpenedApp } from './open-app.ts';
import { leftAfter } from './processes.ts';

afterEach(cleanUp);

const NODE = {
  id: 'R_7',
  databaseId: 7,
  nameWithOwner: 'acme/made-up-shop',
  isPrivate: false,
  isArchived: false,
  isEmpty: false,
  hasIssuesEnabled: true,
  hasPullRequestsEnabled: true,
  viewerPermission: 'ADMIN',
  defaultBranchRef: { name: 'main' },
};
const MINE = {
  mine: {
    body: {
      data: {
        viewer: {
          repositories: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [NODE] },
        },
      },
    },
  },
};

async function ready(app: OpenedApp) {
  const page = await app.page();
  await page.getByText('Aggiungi il primo repository').waitFor();
  return page;
}

async function askMine(app: OpenedApp) {
  const page = await ready(app);
  return page.evaluate(async () => {
    const response = await fetch('/api/mine');
    return { status: response.status, body: (await response.json()) as unknown };
  });
}

it('gives gh the variables of its list and no other, and logs no password', async () => {
  const proxy = 'http://person:made-up-password@127.0.0.1:9';
  const set = { XDG_STATE_HOME: '/made-up/state', HTTPS_PROXY: proxy, NO_PROXY: 'example.com' };
  const app = await openApp({
    engine: 'env-engine.ts',
    github: MINE,
    env: {
      ...set,
      GH_TOKEN: 'made-up',
      GITHUB_TOKEN: 'made-up',
      GH_TELEMETRY: '1',
      MADE_UP_VARIABLE: 'made-up',
    },
  });
  expect(await askMine(app)).toEqual({
    status: 200,
    body: { repositories: [{ id: 7, name: 'acme/made-up-shop' }], whole: true },
  });

  const own =
    process.platform === 'win32'
      ? ['PATH', 'APPDATA', 'LOCALAPPDATA', 'SystemRoot']
      : ['PATH', 'HOME'];
  // The person who runs the tests can have set these too.
  const theirs = ['GH_CONFIG_DIR', 'XDG_CONFIG_HOME', 'HTTP_PROXY'].filter(
    (name) => process.env[name] !== undefined,
  );
  const given = [...own, ...theirs, ...Object.keys(set)];
  const engine = JSON.parse(/The engine has (\[.*\])\./.exec(app.log())?.[1] ?? 'null') as string[];
  expect(engine.filter((name) => name !== 'DBUS_SESSION_BUS_ADDRESS')).toEqual(
    [...given, 'MONSTER_OVEN_DATA', 'MONSTER_OVEN_PAGE'].sort(),
  );

  const [called] = await app.github.calls();
  expect(Object.keys(called?.variables ?? {}).sort()).toEqual([...given, 'GH_TELEMETRY'].sort());
  expect(called?.variables).toMatchObject({ ...set, GH_TELEMETRY: '0' });
  expect(app.log()).toContain('The engine listens');
  expect(app.log()).not.toContain('made-up-password');
});

it('leaves nothing in the folder that the app was started from', async () => {
  const cwd = await newFolder();
  const app = await openApp({ github: MINE, cwd });
  expect(await app.electron.evaluate(() => process.cwd())).toBe(cwd);
  expect((await askMine(app)).status).toBe(200);
  expect(await app.github.calls()).toHaveLength(1);
  expect(await readdir(cwd)).toEqual([]);
});

it('says that gh is not found', async () => {
  const app = await openApp();
  expect(await askMine(app)).toEqual({ status: 502, body: { failure: { kind: 'missing' } } });
  // The log comes by another way than the answer, and can come after it.
  await expect.poll(app.log).toContain('GitHub was not read: mine, missing');
});

it.each<[string, (app: OpenedApp) => Promise<void> | void]>([
  ['its window is closed', (app) => app.closeWindow()],
  ["the window's process is killed", (app) => void process.kill(app.pid, 'SIGKILL')],
])('leaves no gh in the middle of a read when %s', async (_, end) => {
  const app = await openApp({ github: { mine: { never: true } } });
  const page = await ready(app);
  const before = await app.processTree();
  await page.evaluate(() => {
    void fetch('/api/mine').catch(() => undefined);
  });
  await expect.poll(async () => (await app.github.calls()).length).toBe(1);
  const tree = await app.processTree();
  const gh = tree.filter(({ pid }) => !before.some((one) => one.pid === pid));
  expect(gh.map(({ parent }) => parent)).toContain(await app.enginePid());

  await end(app);
  expect(await leftAfter(tree, 10_000)).toEqual([]);
});
