import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, expect, it } from 'vitest';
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
  await page.getByText('Nessun repository ancora').waitFor();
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
