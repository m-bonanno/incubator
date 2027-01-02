import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { pullState, type Facts } from '@monster-oven/core';
import { createGh, ghEnv } from '@monster-oven/engine';
import { afterEach, expect, it } from 'vitest';
import * as calls from '../../engine/src/calls.ts';
import type { Gh } from '../../engine/src/gh.ts';
import { readIssue } from '../../engine/src/read-issue.ts';
import { readOpen } from '../../engine/src/read-open.ts';
import { readProfile, type Ids } from '../../engine/src/read-profile.ts';
import { cleanUp, newFolder, openApp } from './open-app.ts';

// With the real gh and the sign-in of who runs it. Numbers and kinds only: no name is ever printed.

afterEach(cleanUp);

const run = promisify(execFile);

async function gh(...args: string[]): Promise<string[]> {
  const { stdout } = await run('gh', args, { maxBuffer: 2 ** 26 });
  return stdout.split('\n').filter(Boolean);
}

async function askMine(env: Record<string, string> = {}) {
  const app = await openApp({ github: 'real', env });
  const page = await app.page();
  await page.getByText('Aggiungi il primo repository').waitFor();
  const answer = await page.evaluate(async () => {
    const response = await fetch('/api/mine');
    return (await response.json()) as {
      repositories?: { id: number }[];
      failure?: { kind: string };
    };
  });
  return { app, ids: answer.repositories?.map(({ id }) => id), kind: answer.failure?.kind };
}

async function configuration(hosts: string): Promise<string> {
  const folder = await newFolder();
  await mkdir(join(folder, 'gh'));
  await writeFile(join(folder, 'gh', 'hosts.yml'), hosts);
  return folder;
}

it('lists every repository of the account, those of its organisations too', async () => {
  const [{ ids }, listed, ofOrganisations] = await Promise.all([
    askMine(),
    ...['.[].id', '.[] | select(.owner.type == "Organization") | .id'].map((filter) =>
      gh(
        'api',
        '--paginate',
        'user/repos?per_page=100&affiliation=owner,collaborator,organization_member',
        '--jq',
        filter,
      ),
    ),
  ]);
  const mine = new Set(ids);
  expect(mine.size).toBe(listed?.length);
  expect(mine.size).toBe(ids?.length);
  expect(ofOrganisations?.length).toBeGreaterThan(0);
  expect(ofOrganisations?.filter((id) => !mine.has(Number(id))).length).toBe(0);
});

it('gives the files of a repository, as a session reads them', async () => {
  const gh = createGh({
    env: ghEnv(process.env, process.platform),
    cwd: await newFolder(),
    platform: process.platform,
  });
  const { body } = await gh.ask({
    name: 'this',
    args: ['api', '--include', 'repos/m-bonanno/monster-oven'],
  });
  const files = await gh.fetch(calls.files((body as { id: number }).id, 'develop'));
  expect([files[0], files[1]]).toEqual([0x1f, 0x8b]);
  expect(files.length).toBeGreaterThan(100_000);
  await expect(gh.fetch(calls.files((body as { id: number }).id, 'not-there'))).rejects.toThrow(
    'not found',
  );
  gh.close();
});

it('is signed out with an empty configuration', async () => {
  expect((await askMine({ GH_CONFIG_DIR: await newFolder() })).kind).toBe('signed out');
});

it('is refused with a made-up token', async () => {
  const folder = await configuration(
    'github.com:\n  user: made-up\n  oauth_token: made-up\n  git_protocol: https\n',
  );
  expect((await askMine({ XDG_CONFIG_HOME: folder })).kind).toBe('refused');
});

it('says that gh cannot read its configuration', async () => {
  const folder = await configuration('github.com:\n\t- made up: [\n');
  expect((await askMine({ XDG_CONFIG_HOME: folder })).kind).toBe('bad configuration');
});

it('finds the sign-in where XDG_CONFIG_HOME says', async () => {
  // The name of the account only: gh looks for its sign-in in the system's keyring by it.
  const [login = ''] = await gh('api', 'user', '--jq', '.login');
  const folder = await configuration(
    `github.com:\n  user: ${login}\n  users:\n    ${login}:\n  git_protocol: https\n`,
  );
  const { ids, kind } = await askMine({ XDG_CONFIG_HOME: folder });
  expect(kind).toBeUndefined();
  expect(ids?.length).toBeGreaterThan(0);
});

it('has no network behind a closed proxy', async () => {
  expect((await askMine({ HTTPS_PROXY: 'http://127.0.0.1:9' })).kind).toBe('no network');
});

it('goes through a proxy that asks for a password, and never tells it', async () => {
  const right = `Basic ${Buffer.from('person:made-up-password').toString('base64')}`;
  let letIn = 0;
  const proxy = createServer().on('connect', (request, client, head) => {
    if (request.headers['proxy-authorization'] !== right) {
      client.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n');
      return;
    }
    letIn += 1;
    const [host = '', port = '443'] = (request.url ?? '').split(':');
    const server = connect(Number(port), host, () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      server.write(head);
      server.pipe(client);
      client.pipe(server);
    });
    for (const socket of [server, client]) socket.on('error', () => client.destroy());
  });
  await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
  const { port } = proxy.address() as AddressInfo;
  try {
    const { app, ids } = await askMine({
      HTTPS_PROXY: `http://person:made-up-password@127.0.0.1:${String(port)}`,
    });
    expect(ids?.length).toBeGreaterThan(0);
    expect(letIn).toBeGreaterThan(0);
    expect(app.log()).toContain('The engine listens');
    expect(app.log()).not.toContain('made-up-password');
    expect(await (await app.page()).content()).not.toContain('made-up-password');
  } finally {
    proxy.close();
    proxy.closeAllConnections();
  }
});

/** One that need not be the person's: read as the engine reads it, and never added. */
async function readOf<T>(name: string, read: (gh: Gh, ids: Ids) => Promise<T>): Promise<T> {
  const [id = '', nodeId = ''] = await gh('api', `repos/${name}`, '--jq', '.id, .node_id');
  const { env, platform } = process;
  const real = createGh({ env: ghEnv(env, platform), cwd: await newFolder(), platform });
  try {
    return await read(real, { id: Number(id), nodeId });
  } finally {
    real.close();
  }
}

const profileOf = (name: string, base: string): Promise<Facts> =>
  readOf(name, async (real, ids) => (await readProfile(real, ids, base)).facts);

// These rest on settings of 31 December 2026. When one fails, read what GitHub says now.

it('reads the profile of this repository, found by a part of its name', async () => {
  const app = await openApp({ github: 'real' });
  const page = await app.page();
  await page.getByRole('button', { name: 'Aggiungi un repository' }).click();
  await page.getByRole('combobox', { name: 'Repository' }).fill('monster-ov');
  await page.getByRole('option', { name: 'm-bonanno/monster-oven', exact: true }).click();
  await page.getByRole('heading', { name: 'Da controllare' }).waitFor();

  const row = (name: string) => page.getByRole('combobox', { name });
  expect(await row('Ramo di base').inputValue()).toBe('develop');
  expect(await row('Come si unisce').innerText()).toBe('Scegli');
  expect(await row('Quando esce una versione').innerText()).toBe("Da sola, dopo un'unione");
  expect(await row('Workflow che rilascia').innerText()).toBe('release.yml');
  await row('Come si unisce').click();
  expect(await page.getByRole('option').allInnerTexts()).toEqual([
    'Un commit per PR',
    'Commit di unione',
  ]);
  await page.keyboard.press('Escape');

  const told = (name: string) =>
    page
      .locator('dl > div')
      .filter({ has: page.getByText(name, { exact: true }) })
      .locator('dd');
  await page.getByRole('button', { name: 'Vedi i 5 controlli' }).click();
  expect(await told('Controlli richiesti').getByRole('listitem').count()).toBe(5);
  expect(await told('Approvazioni richieste').innerText()).toBe('1');
  expect(await told('Da aggiornare prima di unire').innerText()).toBe('No');
  expect(await told('Cosa puoi fare tu').innerText()).toBe('Amministratore');
});

it('tells what an account that is no administrator cannot see from what is not there', async () => {
  const [hidden, none, ruled] = await Promise.all([
    profileOf('cli/cli', 'trunk'),
    profileOf('pypa/setuptools', 'main'),
    profileOf('freeCodeCamp/freeCodeCamp', 'main'),
  ]);
  expect(hidden).toMatchObject({
    protection: 'partly hidden',
    approvals: { count: 1, whole: true },
    upToDate: { told: false },
    account: 'none',
  });
  expect(hidden.checks.list).toHaveLength(3);
  expect(hidden.ways.list).toContain('merge');
  expect(hidden.unhandled.list).toContainEqual({
    source: 'classic',
    rule: 'required_pull_request_reviews',
    setting: 'require_code_owner_reviews',
    value: true,
  });
  expect(none).toMatchObject({ protection: 'none', upToDate: { told: true, value: false } });
  expect(ruled).toMatchObject({ protection: 'some', upToDate: { told: true } });
  expect(ruled.unhandled.whole).toBe(true);
});

it('reads the rules in one query of one point and four other calls', async () => {
  const { spent } = await readOf('cli/cli', (real, ids) => readProfile(real, ids, 'trunk'));
  expect(spent.graphql).toMatchObject({ cost: 1, limit: 5000 });
  expect(spent.rest).toMatchObject({ cost: 4, limit: 5000 });
  expect(spent.rest?.remaining).toBeGreaterThan(0);
  expect(spent.rest?.resetsAt).toBeGreaterThan(Date.now());
});

it('reads what is open in one query of two points, and calls green only what passed', async () => {
  const [{ answer, rate }, { checks }] = await Promise.all([
    readOf('cli/cli', readOpen),
    profileOf('cli/cli', 'trunk'),
  ]);
  expect(rate?.cost).toBeLessThanOrEqual(2);
  expect(answer.issues.list).toHaveLength(100);
  expect(answer.issues.total).toBeGreaterThan(100);
  expect(answer.pulls.list.length).toBeGreaterThan(0);
  expect(checks.list.length).toBeGreaterThan(0);

  const states = answer.pulls.list.map((pull) => ({
    is: pullState(checks, pull.checks).is,
    names: new Set(
      pull.checks?.list.filter(({ result }) => result === 'passed').map(({ name }) => name),
    ),
  }));
  expect(states.some(({ is }) => is === 'green')).toBe(true);
  for (const { is, names } of states) {
    if (is === 'green') expect(checks.list.filter(({ name }) => !names.has(name))).toEqual([]);
  }
});

it('reads one issue, and follows those that wait in the same query as what is open', async () => {
  const name = 'm-bonanno/monster-oven';
  const first = 'map(select(.pull_request | not))[0].number';
  const [open = ''] = await gh('api', `repos/${name}/issues?state=open`, '--jq', first);
  await readOf(name, async (real, ids) => {
    const one = await readIssue(real, ids, Number(open));
    if (!one) throw new Error('It is closed');
    expect(one.number).toBe(Number(open));
    expect(one.body.length).toBeGreaterThan(0);
    expect(one.body).not.toContain('\r');
    // The number of a pull request.
    expect(await readIssue(real, ids, 68)).toBeUndefined();

    const { next, rate } = await readOpen(real, ids, [one.nodeId, 'I_made_up']);
    expect(next).toEqual([
      // Its pull requests, as the issue says them and as they say it.
      {
        ...{ nodeId: one.nodeId, is: 'open', title: one.title, body: one.body },
        ...(one.closedBy && { closedBy: one.closedBy }),
      },
      { nodeId: 'I_made_up', is: 'gone' },
    ]);
    expect(rate?.cost).toBeLessThanOrEqual(2);
  });
});

it('shows the open issues of this repository', async () => {
  const app = await openApp({ github: 'real' });
  const page = await app.page();
  await page.getByRole('button', { name: 'Aggiungi un repository' }).click();
  await page.getByRole('combobox', { name: 'Repository' }).fill('monster-ov');
  await page.getByRole('option', { name: 'm-bonanno/monster-oven', exact: true }).click();
  await page.getByRole('combobox', { name: 'Come si unisce' }).click();
  await page.getByRole('option', { name: 'Un commit per PR' }).click();
  await page.getByRole('button', { name: 'Conferma e aggiungi' }).click();
  const [open = ''] = await gh('api', 'repos/m-bonanno/monster-oven', '--jq', '.open_issues_count');
  // GitHub counts the issues and the pull requests together.
  const sum = async () => {
    const words = await page.locator('header').innerText();
    const [issues, pulls] = [/(\S+) issue apert/, /(\S+) PR apert/].map(
      (of) => of.exec(words)?.[1],
    );
    const numberOf = (told = '') => (/^nessuna$/i.test(told) ? 0 : Number(told.replace('.', '')));
    return numberOf(issues) + numberOf(pulls);
  };
  await expect.poll(sum, { timeout: 20_000 }).toBe(Number(open));
});
