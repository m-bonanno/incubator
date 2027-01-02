import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type * as files from 'node:fs/promises';
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { request, type IncomingHttpHeaders } from 'node:http';
import { connect, Server } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IssueToRead, Looked, State } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startEngine, type Engine } from './engine.ts';
import { GhFailure, type Answer as GitHubAnswer, type Gh } from './gh.ts';
import { at, begin, id, kinds } from './fixtures/entries.ts';
import {
  issueReply,
  mineOf as mineReply,
  repository,
  withNext,
} from './fixtures/made-up-github.ts';
import { noWork } from './fixtures/no-work.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import { waitFor } from './fixtures/wait-for.ts';
import { seal } from './journal-file.ts';
import { createJournal } from './journal.ts';
import { takeLead } from './lead.ts';
import { openNextFile } from './next-file.ts';
import { openRunFile, type KeptRun } from './run-file.ts';
import type { Work } from './work.ts';

vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof files>();
  return { ...real, rename: vi.fn(real.rename) };
});

interface Answer {
  readonly status: number | undefined;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
}

// Not `fetch`, which does not let a request set its Host.
function ask(
  engine: Engine,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: string,
): Promise<Answer> {
  return new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port: engine.port, method, path, headers }, (response) => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', (part: string) => (text += part));
      response.on('end', () => {
        resolve({ status: response.statusCode, headers: response.headers, body: text });
      });
    })
      .on('error', reject)
      .end(body);
  });
}

const withSecret = (engine: Engine) => ({ authorization: `Bearer ${engine.secret}` });

/** The error's code, or 'connected'. */
function tryToConnect(host: string, port: number): Promise<string> {
  return new Promise((resolve) => {
    const socket = connect({ host, port }, () => {
      socket.destroy();
      resolve('connected');
    });
    socket.on('error', (error: NodeJS.ErrnoException) => {
      resolve(error.code ?? error.message);
    });
  });
}

let pageDir: string;
let dataDir: string;
let engines: Engine[];
const gh = { ask: vi.fn<Gh['ask']>(), fetch: vi.fn<Gh['fetch']>(), close: vi.fn<Gh['close']>() };

const mineOf = (...nodes: object[]): GitHubAnswer => ({
  status: 200,
  headers: new Map(),
  body: {
    data: {
      viewer: { repositories: { pageInfo: { hasNextPage: false, endCursor: null }, nodes } },
    },
  },
});
const listed = {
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

const NOTHING = {
  ...{ repositories: [], journal: 'usable', ideas: [], environment: 'not known' },
  ...{ next: [], changedIssues: [], runs: [], merges: [], toSolve: [] },
};

type JournalOptions = Partial<Parameters<typeof createJournal>[0]>;
const journalOf = (options: JournalOptions = {}) =>
  createJournal({ dataDir, kinds, log: () => undefined, ...options });

/** With a journal of its own, and no computer to run a session on. */
const workOf = (options?: JournalOptions): Work => {
  const journal = journalOf(options);
  return { ...noWork(journal, dataDir), journal };
};

async function start(options?: JournalOptions): Promise<Engine> {
  const engine = await startEngine({ pageDir, dataDir, gh, work: workOf(options), own: [] });
  engines.push(engine);
  return engine;
}

beforeEach(async () => {
  engines = [];
  gh.ask.mockReset().mockResolvedValue(mineOf(listed));
  gh.close.mockReset();
  pageDir = await mkdtemp(join(tmpdir(), 'monster-oven-engine-'));
  dataDir = await mkdtemp(join(tmpdir(), 'monster-oven-data-'));
  await writeFile(join(pageDir, 'index.html'), '<p>a made-up page</p>');
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const engine of engines) {
    await ask(engine, 'POST', '/api/stop', withSecret(engine)).catch(() => undefined);
    await engine.stopped;
  }
  await rm(pageDir, { recursive: true, force: true });
  await rm(dataDir, { recursive: true, force: true });
});

describe('where the engine listens', () => {
  const addresses = Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter(({ family, internal }) => family === 'IPv4' && !internal)
    .map(({ address }) => address);

  it('holds a socket on 127.0.0.1', async () => {
    const listen = vi.spyOn(Server.prototype, 'listen');
    const engine = await start();
    // The lead of the journal listens on a name, and on no address.
    const addresses = (listen.mock.contexts as Server[]).map((server) => server.address());
    expect(addresses.filter((address) => typeof address === 'object')).toEqual([
      expect.objectContaining({ address: '127.0.0.1', port: engine.port }),
    ]);
  });

  // On Windows each refusal takes about two seconds.
  it.skipIf(addresses.length === 0)(
    "refuses a connection to the computer's network addresses",
    { timeout: 15_000 },
    async () => {
      const { port } = await start();
      expect(await tryToConnect('127.0.0.1', port)).toBe('connected');
      const results = await Promise.all(addresses.map((address) => tryToConnect(address, port)));
      expect(results).toEqual(addresses.map(() => 'ECONNREFUSED'));
    },
  );
});

describe.each([
  ['the stop', 'POST', '/api/stop'],
  ['the state', 'GET', '/api/state'],
  ["the person's repositories", 'GET', '/api/mine'],
  ['a look', 'POST', '/api/look'],
  ['a confirm', 'POST', '/api/confirm'],
  ['a removal', 'POST', '/api/remove'],
  ['a journal set aside', 'POST', '/api/journal/set-aside'],
  ['a journal tried again', 'POST', '/api/journal/retry'],
  ['a sign-in to Claude', 'POST', '/api/environment/sign-in'],
  ['an idea begun', 'POST', '/api/idea/begin'],
  ['issues created', 'POST', '/api/idea/create'],
  ['an issue read', 'POST', '/api/issue/read'],
  ['an issue marked', 'POST', '/api/issue/mark'],
  ['a look at the checks', 'POST', '/api/checks/look'],
  ['checks confirmed', 'POST', '/api/checks/confirm'],
  ['checks tried', 'POST', '/api/checks/try'],
  ['an issue started', 'POST', '/api/run/begin'],
  ['an answer to Claude', 'POST', '/api/run/answer'],
  ['a change read', 'POST', '/api/run/changes'],
])('%s, asked wrongly', (_, method, path) => {
  it.each<[string, (engine: Engine) => Record<string, string>]>([
    [
      'a wrong Host',
      (engine) => ({ ...withSecret(engine), host: `localhost:${String(engine.port)}` }),
    ],
    ['a wrong Origin', (engine) => ({ ...withSecret(engine), origin: 'https://example.com' })],
    ['a wrong secret', () => ({ authorization: 'Bearer made-up' })],
    ['no secret', () => ({})],
  ])('is refused with %s, and the engine still answers', async (_name, headers) => {
    const engine = await start();
    const refusal = await ask(engine, method, path, headers(engine));
    expect(refusal.status).toBe(403);
    expect(refusal.body).toBe('');
    expect(gh.ask).not.toHaveBeenCalled();

    const answer = await ask(engine, 'GET', '/api/state', withSecret(engine));
    expect(answer.status).toBe(200);
    expect(JSON.parse(answer.body)).toEqual(NOTHING);
  });
});

describe("the person's repositories, asked rightly", () => {
  const mine = async () => {
    const engine = await start();
    return ask(engine, 'GET', '/api/mine', withSecret(engine));
  };

  it('are the names, each with the reason why it cannot be chosen', async () => {
    gh.ask.mockResolvedValue(
      mineOf(listed, {
        ...listed,
        databaseId: 8,
        nameWithOwner: 'acme/made-up-old',
        isArchived: true,
      }),
    );
    const answer = await mine();
    expect(answer.status).toBe(200);
    expect(JSON.parse(answer.body)).toEqual({
      repositories: [
        { id: 7, name: 'acme/made-up-shop' },
        { id: 8, name: 'acme/made-up-old', whyNot: 'archived' },
      ],
      whole: true,
    });
  });

  it('say that they are not whole when an organisation asks for its single sign-on', async () => {
    const headers = new Map([['x-github-sso', 'partial-results; organizations=1']]);
    gh.ask.mockResolvedValue({ ...mineOf(listed), headers });
    expect(JSON.parse((await mine()).body)).toEqual({
      repositories: [{ id: 7, name: 'acme/made-up-shop' }],
      whole: false,
    });
  });

  it.each([
    [new GhFailure('signed out'), { kind: 'signed out' }],
    [new GhFailure('limit', 1_000), { kind: 'limit', until: 1_000 }],
  ])('say why when gh fails: %s', async (error, failure) => {
    gh.ask.mockRejectedValue(error);
    const answer = await mine();
    expect(answer.status).toBe(502);
    expect(JSON.parse(answer.body)).toEqual({ failure });
  });

  it('are an empty 500 for a mistake of ours, and the engine goes on', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    gh.ask.mockRejectedValue(new TypeError('made up'));
    const engine = await start();
    const answer = await ask(engine, 'GET', '/api/mine', withSecret(engine));
    expect(answer).toMatchObject({ status: 500, body: '' });
    expect(log.mock.calls).toEqual([['The engine could not answer GET /api/mine: TypeError']]);
    expect((await ask(engine, 'GET', '/api/state', withSecret(engine))).status).toBe(200);
  });
});

describe('a repository, asked rightly', () => {
  const github = pretendGh({ mine: mineReply({ id: 7 }), ...repository({ id: 7 }) });
  const CHOICES = { base: 'main', way: 'squash', checks: [], release: { how: 'never' } };

  async function ready() {
    gh.ask.mockImplementation(github.ask);
    const engine = await start();
    const post = (path: string, body: unknown) =>
      ask(engine, 'POST', path, withSecret(engine), JSON.stringify(body));
    const state = async () =>
      JSON.parse((await ask(engine, 'GET', '/api/state', withSecret(engine))).body) as State;
    await ask(engine, 'GET', '/api/mine', withSecret(engine));
    return { engine, post, state };
  }

  it('is looked at, confirmed and taken off', async () => {
    const { post, state } = await ready();
    const looked = await post('/api/look', { id: 7, base: 'main' });
    expect(looked.status).toBe(200);
    const { seen, facts } = JSON.parse(looked.body) as Looked;

    const confirmed = await post('/api/confirm', { id: 7, seen, choices: CHOICES });
    expect(confirmed).toMatchObject({ status: 204, body: '' });
    const profile = { facts, choices: CHOICES };
    const none = { total: 0, list: [] };
    const account = 'made-up-person';
    const open = { readAt: expect.any(Number) as number, account, issues: none, pulls: none };
    await waitFor(async () => {
      expect(await state()).toEqual({
        repositories: [{ id: 7, name: 'acme/made-up-7', profile, open, merged: [], versions: {} }],
        ...{ journal: 'usable', ideas: [], environment: 'not known' },
        ...{ next: [], changedIssues: [], runs: [], merges: [], toSolve: [] },
      });
    });

    expect((await post('/api/remove', { id: 7 })).status).toBe(204);
    expect(await state()).toEqual(NOTHING);
  });

  it('keeps in "next" the issue that Claude is at work on, whoever opens a pull request', async () => {
    const { engine, post } = await ready();
    const { seen } = JSON.parse((await post('/api/look', { id: 7 })).body) as Looked;
    await post('/api/confirm', { id: 7, seen, choices: CHOICES });
    await ask(engine, 'POST', '/api/stop', withSecret(engine));
    await engine.stopped;

    const issue = (number: number) => ({
      ...{ repository: 7, number, title: 'Made-up issue', body: 'Made-up text' },
      url: `https://github.com/acme/made-up-7/issues/${String(number)}`,
    });
    const next = [100, 99].map((number) => ({
      ...{ ...issue(number), nodeId: `I_7_${String(number)}`, size: 'short' as const, mine: true },
    }));
    await (await openNextFile(dataDir)).write({ version: 1, next, changed: [] });
    const run: KeptRun = {
      ...{ ...issue(100), id: randomUUID(), name: 'acme/made-up-7', base: 'main' },
      ...{ checks: ['test'], at: 'before', steps: [], files: [], missed: 0 },
      ...{ filled: false, begun: false, told: false, trouble: { why: 'paused' } },
    };
    await (await openRunFile(dataDir)).write({ version: 1, runs: [run], gone: [] });

    const open = { pulls: [{ title: 'Made-up change', closes: [100, 99] }] };
    const both = [{ number: 100 }, { number: 99 }];
    gh.ask.mockImplementation(pretendGh(withNext(repository({ id: 7, open }), 7, both)).ask);
    const again = await start();
    await waitFor(async () => {
      const { body } = await ask(again, 'GET', '/api/state', withSecret(again));
      const state = JSON.parse(body) as State;
      expect(state.repositories[0]?.open?.pulls.total).toBe(1);
      expect(state.next.map(({ number }) => number)).toEqual([100]);
    });
  });

  it.each([
    ['/api/look', { id: 404 }, 404, 'not listed'],
    ['/api/confirm', { id: 7, seen: 'made-up', choices: CHOICES }, 409, 'look again'],
  ])('is refused by %s with a reason: %o', async (path, body, status, refused) => {
    const answer = await (await ready()).post(path, body);
    expect(answer.status).toBe(status);
    expect(JSON.parse(answer.body)).toEqual({ refused });
  });

  it('is not added over a file that cannot be read, and the state says where it is', async () => {
    const path = join(dataDir, 'profiles.json');
    await writeFile(path, 'made up');
    const { post, state } = await ready();
    expect(await state()).toEqual({ ...NOTHING, unreadable: path });
    const answer = await post('/api/remove', { id: 7 });
    expect([answer.status, answer.body]).toEqual([409, '{"refused":"unreadable"}']);
    await rm(path);
    expect(await state()).toEqual(NOTHING);
  });

  it.each([
    ['/api/look', {}],
    ['/api/look', { id: '7' }],
    ['/api/look', { id: 7, base: 1 }],
    ['/api/look', { id: 7, more: 1 }],
    ['/api/look', null],
    ['/api/confirm', { id: 7, seen: 'made-up', choices: { ...CHOICES, way: 'other' } }],
    ['/api/confirm', { id: 7, choices: CHOICES }],
    ['/api/remove', { id: -7 }],
  ])('is not asked for with another shape: %s %o', async (path, body) => {
    const { post } = await ready();
    gh.ask.mockClear();
    expect(await post(path, body)).toMatchObject({ status: 400, body: '' });
    expect(gh.ask).not.toHaveBeenCalled();
  });

  it('is not asked for with what is not JSON, or is too long, and the engine goes on', async () => {
    const { engine, state } = await ready();
    const send = (body: string) => ask(engine, 'POST', '/api/look', withSecret(engine), body);
    expect((await send('{"id":')).status).toBe(400);
    const exact = JSON.stringify({ id: 7 }).padEnd(1_048_576);
    expect((await send(exact)).status).toBe(200);
    expect(await send(`${exact} `)).toMatchObject({ status: 413, body: '' });
    expect(await state()).toEqual(NOTHING);
  });

  it('is not harmed by a request that ends half way', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { engine, state } = await ready();
    const half = request({
      host: '127.0.0.1',
      port: engine.port,
      method: 'POST',
      path: '/api/look',
      headers: { ...withSecret(engine), 'content-length': '100' },
    });
    half.on('error', () => undefined);
    half.write('{');
    await waitFor(() => {
      expect(half.socket?.bytesWritten).toBeGreaterThan(0);
    });
    half.destroy();
    await waitFor(() => {
      expect(log).toHaveBeenCalled();
    });
    expect(await state()).toEqual(NOTHING);
  });
});

describe('the journal', () => {
  const DAMAGED = 'made up\n';
  const NEWER = `${seal({ ...at(begin(1)), kind: 'not-known-here' })}\n`;
  const path = () => join(dataDir, 'journal.jsonl');
  const stateOf = async (engine: Engine) =>
    JSON.parse((await ask(engine, 'GET', '/api/state', withSecret(engine))).body) as State;
  const press = async (engine: Engine, act: string, body = '{}') =>
    (await ask(engine, 'POST', `/api/journal/${act}`, withSecret(engine), body)).status;

  it.each<[State['journal'], () => Promise<unknown>, JournalOptions?]>([
    ['damaged', () => writeFile(path(), DAMAGED)],
    ['newer', () => writeFile(path(), NEWER)],
    ['unavailable', () => mkdir(path())],
    [
      'unavailable',
      () => Promise.resolve(),
      { takeLead: () => Promise.reject(new Error('made up')) },
    ],
    ['led elsewhere', () => Promise.resolve(), { takeLead: () => Promise.resolve(undefined) }],
  ])('tells the page that it is %s, and nothing else of it', async (journal, prepare, options) => {
    await prepare();
    const engine = await start(options);
    expect(await stateOf(engine)).toEqual({ ...NOTHING, journal });
    expect((await ask(engine, 'GET', '/')).status).toBe(200);
  });

  it('is set aside when it is damaged, and is kept whole', async () => {
    await writeFile(path(), DAMAGED);
    const engine = await start();
    expect(await press(engine, 'set-aside')).toBe(204);
    expect(await stateOf(engine)).toEqual(NOTHING);
    const [kept = '', ...others] = await readdir(dataDir);
    expect([kept, others]).toEqual([expect.stringMatching(/^journal-damaged-\d+\.jsonl$/), []]);
    expect(await readFile(join(dataDir, kept), 'utf8')).toBe(DAMAGED);
    expect(await press(engine, 'set-aside')).toBe(409);
  });

  it('is not touched when it is newer, or is asked for in another shape', async () => {
    await writeFile(path(), NEWER);
    const engine = await start();
    expect(await press(engine, 'set-aside')).toBe(409);
    expect(await press(engine, 'set-aside', '{"file":"made-up"}')).toBe(400);
    expect(await press(engine, 'retry')).toBe(409);
    expect(await readdir(dataDir)).toEqual(['journal.jsonl']);
    expect(await readFile(path(), 'utf8')).toBe(NEWER);
  });

  it('is tried again when it is asked for, with no new start', async () => {
    await mkdir(path());
    const engine = await start();
    expect(await press(engine, 'retry')).toBe(409);
    expect((await stateOf(engine)).journal).toBe('unavailable');
    await rm(path(), { recursive: true });
    expect(await press(engine, 'retry')).toBe(204);
    expect(await stateOf(engine)).toEqual(NOTHING);
    expect(await readdir(dataDir)).toEqual([]);
  });

  it('is left to another engine at the stop', async () => {
    const engine = await start();
    expect(await takeLead(dataDir)).toBeUndefined();
    await ask(engine, 'POST', '/api/stop', withSecret(engine));
    await engine.stopped;
    const lead = await takeLead(dataDir);
    expect(lead).toBeDefined();
    await lead?.release();
  });
});

describe('gh', () => {
  it('is started by no other route, and is closed at the stop', async () => {
    const engine = await start();
    for (const [method, path] of [
      ['GET', '/'],
      ['GET', '/api/state'],
      ['GET', '/not-there'],
    ] as const) {
      await ask(engine, method, path, withSecret(engine));
    }
    expect(gh.close).not.toHaveBeenCalled();
    await ask(engine, 'POST', '/api/stop', withSecret(engine));
    await engine.stopped;
    expect(gh.ask).not.toHaveBeenCalled();
    expect(gh.close).toHaveBeenCalledOnce();
  });
});

describe('what the engine tells', () => {
  it.each([
    ['GET', '/api/state', 200],
    ['GET', '/api/mine', 200],
    ['GET', '/api/not-there', 404],
    ['POST', '/api/stop', 204],
  ])('is kept by no cache: %s %s', async (method, path, status) => {
    const engine = await start();
    expect((await ask(engine, 'GET', '/')).headers['cache-control']).toBeUndefined();
    const answer = await ask(engine, method, path, withSecret(engine));
    expect(answer.status).toBe(status);
    expect(answer.headers['cache-control']).toBe('no-store');
  });
});

describe('the stop, asked rightly', () => {
  it('ends the engine, with a connection still open', async () => {
    const engine = await start();
    const idle = connect({ host: '127.0.0.1', port: engine.port });
    idle.on('error', () => undefined);
    await once(idle, 'connect');

    const answer = await ask(engine, 'POST', '/api/stop', withSecret(engine));
    expect(answer.status).toBe(204);
    await engine.stopped;
    expect(await tryToConnect('127.0.0.1', engine.port)).toBe('ECONNREFUSED');
  });
});

describe('what is being saved at the stop', () => {
  it('is saved before the engine ends, and leaves nothing beside it', async () => {
    const engine = await start();
    const { rename: really } = await vi.importActual<typeof files>('node:fs/promises');
    const go = Promise.withResolvers<undefined>();
    vi.mocked(rename).mockImplementationOnce(async (from, to) => {
      await go.promise;
      await really(from, to);
    });
    const body = JSON.stringify({ id: id(1), text: 'made-up words' });
    // Its connection is cut by the stop.
    ask(engine, 'POST', '/api/idea/keep-new', withSecret(engine), body).catch(() => undefined);
    await waitFor(async () => {
      expect(await readdir(join(dataDir, 'ideas'))).toContain('new-idea.unsent.new');
    });

    await ask(engine, 'POST', '/api/stop', withSecret(engine));
    setTimeout(go.resolve, 200, undefined);
    await engine.stopped;
    expect(await readdir(join(dataDir, 'ideas'))).toEqual(['new-idea.unsent']);
  });
});

describe('the secret', () => {
  it('is another at each start, and the old one is refused', async () => {
    const first = await start();
    const second = await start();
    expect(second.secret).not.toBe(first.secret);
    expect(Buffer.from(first.secret, 'base64url')).toHaveLength(32);
    expect((await ask(second, 'GET', '/api/state', withSecret(first))).status).toBe(403);
    expect((await ask(first, 'GET', '/api/state', withSecret(first))).status).toBe(200);
  });
});

describe('the page', () => {
  it('is served without the secret, and does not hold it', async () => {
    const engine = await start();
    const answer = await ask(engine, 'GET', '/');
    expect(answer.status).toBe(200);
    expect(answer.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(answer.body).toBe('<p>a made-up page</p>');
    expect(JSON.stringify(answer)).not.toContain(engine.secret);
  });

  it('is refused to a wrong Host', async () => {
    const engine = await start();
    const answer = await ask(engine, 'GET', '/', { host: 'example.com' });
    expect(answer.status).toBe(403);
    expect(answer.body).toBe('');
  });

  it('opens to no other site', async () => {
    const engine = await start();
    const answer = await ask(engine, 'GET', '/', { origin: 'https://example.com' });
    expect(answer.status).toBe(200);
    expect(Object.keys(answer.headers).filter((name) => name.startsWith('access-control'))).toEqual(
      [],
    );
  });

  it.each([
    ['GET', '/../package.json'],
    ['GET', '/%2e%2e/package.json'],
    ['GET', '/..%2fpackage.json'],
    ['GET', '/not-there.js'],
    ['POST', '/'],
    ['GET', '/api/stop'],
  ])('answers 404 to %s %s', async (method, path) => {
    const engine = await start();
    expect((await ask(engine, method, path, withSecret(engine))).status).toBe(404);
  });

  it('fails the start when it is missing', async () => {
    await rm(join(pageDir, 'index.html'));
    await expect(startEngine({ pageDir, dataDir, gh, work: workOf(), own: [] })).rejects.toThrow(
      'index.html',
    );
  });
});

const send = async (engine: Engine, path: string, body: object) => {
  const { status, body: said } = await ask(
    ...[engine, 'POST', `/api/${path}`, withSecret(engine), JSON.stringify(body)],
  );
  return said === '' ? status : [status, JSON.parse(said)];
};

describe('what comes next, asked rightly', () => {
  const ISSUE = { repository: 7, number: 12 };

  async function withShop() {
    const all = { mine: mineReply({ id: 7 }), ...repository({ id: 7 }), ...issueReply(7, 12) };
    gh.ask.mockImplementation(pretendGh(all).ask);
    const engine = await start();
    await ask(engine, 'GET', '/api/mine', withSecret(engine));
    const [, { seen }] = (await send(engine, 'look', { id: 7 })) as [number, Looked];
    const choices = { base: 'main', way: 'squash', checks: [], release: { how: 'never' } };
    await send(engine, 'confirm', { id: 7, seen, choices });
    const order = async () => {
      const { body } = await ask(engine, 'GET', '/api/state', withSecret(engine));
      return (JSON.parse(body) as State).next;
    };
    return { engine, order };
  }

  it('is read, marked, moved, sent back to triage, and forgotten with its repository', async () => {
    const { engine, order } = await withShop();
    const [status, { seen, body }] = (await send(engine, 'issue/read', ISSUE)) as [
      number,
      IssueToRead,
    ];
    expect([status, body]).toEqual([200, 'Made-up text']);
    const mark = { seen, size: 'short', after: null };
    expect(await send(engine, 'issue/mark', mark)).toBe(204);
    expect(await order()).toMatchObject([{ ...ISSUE, size: 'short' }]);
    expect(await send(engine, 'issue/move', { ...ISSUE, after: null })).toBe(204);
    expect(await send(engine, 'issue/to-triage', ISSUE)).toBe(204);
    expect(await order()).toEqual([]);
    await send(engine, 'issue/mark', mark);
    await send(engine, 'remove', { id: 7 });
    expect(await order()).toEqual([]);
  });

  it.each([
    ['read', { repository: 8, number: 12 }, 404, 'not listed'],
    ['read', { repository: 7, number: 13 }, 502, undefined],
    ['mark', { seen: id(1), size: 'full', after: null }, 409, 'read again'],
    ['move', { ...ISSUE, after: null }, 409, 'other order'],
  ])('is refused to "%s" %o, or what has another shape', async (name, body, status, refused) => {
    const { engine } = await withShop();
    const answer = (await send(engine, `issue/${name}`, body)) as [number, { refused?: string }];
    expect([answer[0], answer[1].refused]).toEqual([status, refused]);
    for (const wrong of [{ more: 1 }, { after: 7 }, { number: '12' }, { size: 'large' }])
      expect(await send(engine, `issue/${name}`, { ...body, ...wrong })).toBe(400);
  });
});

describe("a repository's own checks, asked rightly", () => {
  async function withShop() {
    const shop = repository({ id: 7, branches: { main: { scripts: { lint: 'made-up' } } } });
    gh.ask.mockImplementation(pretendGh({ mine: mineReply({ id: 7 }), ...shop }).ask);
    const engine = await start();
    await ask(engine, 'GET', '/api/mine', withSecret(engine));
    const [, { seen }] = (await send(engine, 'look', { id: 7 })) as [number, Looked];
    const choices = { base: 'main', way: 'squash', checks: [], release: { how: 'never' } };
    await send(engine, 'confirm', { id: 7, seen, choices });
    return engine;
  }

  it('are looked at and confirmed, and are not tried where no container can run', async () => {
    const engine = await withShop();
    expect(await send(engine, 'checks/look', { id: 7 })).toEqual([
      200,
      { is: 'there', scripts: [{ name: 'lint', runs: 'made-up' }], supposed: ['lint'] },
    ]);
    expect(await send(engine, 'checks/confirm', { id: 7, names: ['lint'] })).toBe(204);
    const { body } = await ask(engine, 'GET', '/api/state', withSecret(engine));
    expect(JSON.parse(body)).toMatchObject({ repositories: [{ id: 7, ownChecks: ['lint'] }] });
    const refused = { refused: 'no environment' };
    expect(await send(engine, 'checks/try', { id: 7 })).toEqual([409, refused]);
    expect(await send(engine, 'checks/stop', {})).toBe(204);
  });

  it.each([
    ['look', { id: 8 }, 404, 'not listed'],
    ['confirm', { id: 7, names: ['lint'] }, 409, 'other checks'],
    ['try', { id: 7 }, 409, 'no checks'],
  ])('are refused to "%s" %o, or what has another shape', async (name, body, status, refused) => {
    const engine = await withShop();
    expect(await send(engine, `checks/${name}`, body)).toEqual([status, { refused }]);
    for (const wrong of [{ more: 1 }, { id: '7' }])
      expect(await send(engine, `checks/${name}`, { ...body, ...wrong })).toBe(400);
  });
});

describe('an idea and its closed environment', () => {
  const [idea, question] = [id(1), id(2)];

  it('is looked at when it is asked for', async () => {
    const engine = await start();
    expect(await send(engine, 'environment/look', {})).toBe(204);
    await waitFor(async () => {
      const { body } = await ask(engine, 'GET', '/api/state', withSecret(engine));
      expect(JSON.parse(body)).toMatchObject({ environment: 'no containers' });
    });
    expect(await send(engine, 'environment/prepare', {})).toBe(204);
    expect(await send(engine, 'environment/sign-in', { to: 'made-up' })).toBe(400);
  });

  it.each([
    ['begin', { id: idea, repository: 7, text: 'Made up' }, 404, 'not listed'],
    ['answer', { idea, question, text: 'Made up' }, 409, 'moved on'],
    ['enough', { idea, question }, 409, 'moved on'],
    ['change', { idea, proposal: question, text: 'Made up' }, 409, 'moved on'],
    ['create', { idea, proposal: question, notPrivate: false }, 409, 'moved on'],
    ['again', { idea }, 409, 'moved on'],
    ['move', { idea, repository: 7 }, 409, 'moved on'],
  ])(
    'is refused to "%s" what is not there, or what has another shape',
    async (name, body, status, refused) => {
      const engine = await start();
      expect(await send(engine, `idea/${name}`, body)).toEqual([status, { refused }]);
      expect(await send(engine, `idea/${name}`, { ...body, more: 1 })).toBe(400);
      expect(await send(engine, `idea/${name}`, { ...body, idea: '../made-up', id: '../x' })).toBe(
        400,
      );
    },
  );

  it('is thrown away also when it is not there any more', async () => {
    expect(await send(await start(), 'idea/throw-away', { idea })).toBe(204);
  });

  it('is kept while it is written', async () => {
    const engine = await start();
    const newIdea = { id: idea, repository: 7, text: 'Made u' };
    expect(await send(engine, 'idea/keep-new', newIdea)).toBe(204);
    const { body } = await ask(engine, 'GET', '/api/state', withSecret(engine));
    expect(JSON.parse(body)).toMatchObject({ newIdea });
    expect(await send(engine, 'idea/keep-new', { ...newIdea, id: '../made-up' })).toBe(400);
    // Too long to be sent, and still not lost.
    const long = { ...newIdea, text: 'x'.repeat(200_000) };
    expect(await send(engine, 'idea/keep-new', long)).toBe(204);
    const answer = { idea, at: question, text: 'Made u', chosen: '1' };
    expect(await send(engine, 'idea/keep', answer)).toBe(204);
    expect(await send(engine, 'idea/keep', { ...answer, chosen: 1 })).toBe(400);
  });
});

describe('a conflict that Claude is asked to solve', () => {
  const body = { repository: 7, number: 12, account: 'made-up' };
  const press = (engine: Engine, what: object) =>
    ask(engine, 'POST', '/api/pull/solve', withSecret(engine), JSON.stringify(what));

  it('is of one pull request, with the account that the person saw', async () => {
    const engine = await start();
    const { account, ...others } = body;
    for (const what of [others, { ...body, number: 0 }, { ...body, account: 1 }]) {
      expect((await press(engine, what)).status).toBe(400);
    }
    expect((await press(engine, { ...others, account, branch: 'main' })).status).toBe(400);
    expect((await press(engine, body)).status).toBe(404);
  });
});

describe('a merge', () => {
  const body = {
    repository: 7,
    number: 12,
    commit: 'a'.repeat(40),
    round: false,
    account: 'made-up',
  };
  const press = (engine: Engine, headers: Record<string, string>, what: object = body) =>
    ask(engine, 'POST', '/api/pull/merge', headers, JSON.stringify(what));

  it('is only for who has the secret: no session and no container has it', async () => {
    const engine = await start();
    for (const path of ['/api/pull/merge', '/api/pull/look', '/api/pull/solve']) {
      for (const headers of [{}, { authorization: 'Bearer made-up' }]) {
        const answer = await ask(engine, 'POST', path, headers, JSON.stringify(body));
        expect(answer.status).toBe(403);
      }
    }
    const host = { ...withSecret(engine), host: 'host.docker.internal' };
    expect((await press(engine, host)).status).toBe(403);
  });

  it('is of a commit by its whole name, and says whether it goes round an approval', async () => {
    const engine = await start();
    const { commit, round, account, ...others } = body;
    const wrong = [
      ...[
        { ...others, account, round },
        { ...others, account, commit },
      ],
      { ...others, commit, round },
      ...[
        { ...body, commit: 'aaaaaaa' },
        { ...body, number: 0 },
        { ...body, force: true },
      ],
    ];
    for (const what of wrong) {
      expect((await press(engine, withSecret(engine), what)).status).toBe(400);
    }
    const answer = await press(engine, withSecret(engine));
    expect([answer.status, answer.body]).toEqual([404, '{"refused":"not listed"}']);
  });
});
