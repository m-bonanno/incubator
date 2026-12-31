import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request, type IncomingHttpHeaders } from 'node:http';
import { connect, Server, type AddressInfo } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startEngine, type Engine } from './engine.ts';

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
): Promise<Answer> {
  return new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port: engine.port, method, path, headers }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (part: string) => (body += part));
      response.on('end', () => {
        resolve({ status: response.statusCode, headers: response.headers, body });
      });
    })
      .on('error', reject)
      .end();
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
let engines: Engine[];

async function start(): Promise<Engine> {
  const engine = await startEngine({ pageDir });
  engines.push(engine);
  return engine;
}

beforeEach(async () => {
  engines = [];
  pageDir = await mkdtemp(join(tmpdir(), 'monster-oven-engine-'));
  await writeFile(join(pageDir, 'index.html'), '<p>a made-up page</p>');
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const engine of engines) {
    await ask(engine, 'POST', '/api/stop', withSecret(engine)).catch(() => undefined);
    await engine.stopped;
  }
  await rm(pageDir, { recursive: true, force: true });
});

describe('where the engine listens', () => {
  const addresses = Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter(({ family, internal }) => family === 'IPv4' && !internal)
    .map(({ address }) => address);

  it('holds a socket on 127.0.0.1', async () => {
    const listen = vi.spyOn(Server.prototype, 'listen');
    const engine = await start();
    const server = listen.mock.contexts[0] as Server;
    expect(server.address() as AddressInfo).toMatchObject({
      address: '127.0.0.1',
      port: engine.port,
    });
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

    const answer = await ask(engine, 'GET', '/api/state', withSecret(engine));
    expect(answer.status).toBe(200);
    expect(JSON.parse(answer.body)).toEqual({ repositories: [] });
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
    await expect(startEngine({ pageDir })).rejects.toThrow('index.html');
  });
});
