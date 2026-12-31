import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { whyNot, type Failure, type Offered, type State } from '@monster-oven/core';
import { GhFailure, type Gh } from './gh.ts';
import { hasEngineHost, isAllowed } from './guard.ts';
import { readPage } from './page-files.ts';
import { readMine } from './read-mine.ts';

export interface Engine {
  readonly port: number;
  readonly secret: string;
  readonly stopped: Promise<void>;
}

interface Reply {
  readonly status: number;
  readonly body?: unknown;
}

function failed({ kind, until }: Failure): Reply {
  return { status: 502, body: { failure: { kind, ...(until === undefined ? {} : { until }) } } };
}

export async function startEngine(options: {
  readonly pageDir: string;
  readonly gh: Gh;
}): Promise<Engine> {
  const { gh } = options;
  const page = await readPage(options.pageDir);
  const state: State = { repositories: [] };
  const secret = randomBytes(32).toString('base64url');
  const stopped = Promise.withResolvers<undefined>();

  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;

  function stop(): void {
    gh.close();
    server.close(() => {
      stopped.resolve(undefined);
    });
    // Chromium keeps a connection open, and close() alone would wait for it.
    server.closeAllConnections();
  }

  async function mine(): Promise<Reply> {
    const { list, whole } = await readMine(gh);
    const repositories = list.map((listed): Offered => {
      const reason = whyNot(listed, new Set());
      const { id, name } = listed;
      return { id, name, ...(reason === undefined ? {} : { whyNot: reason }) };
    });
    return { status: 200, body: { repositories, whole } };
  }

  const routes: Readonly<Record<string, () => Reply | Promise<Reply>>> = {
    'GET /api/state': () => ({ status: 200, body: state }),
    'GET /api/mine': mine,
  };

  async function reply(asked: string): Promise<Reply> {
    try {
      return (await routes[asked]?.()) ?? { status: 404 };
    } catch (error) {
      if (error instanceof GhFailure) return failed(error);
      // Its name alone: the words of an error can hold what GitHub said.
      const name = error instanceof Error ? error.name : typeof error;
      console.error(`The engine could not answer ${asked}: ${name}`);
      return { status: 500 };
    }
  }

  async function answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (!hasEngineHost(request.headers, port)) {
      response.writeHead(403).end();
      return;
    }
    const address = request.url?.split('?', 1)[0] ?? '';
    const asked = `${request.method ?? ''} ${address}`;

    if (address.startsWith('/api/')) {
      // Without it Chromium writes the answers, with the titles in them, in the app's data.
      response.setHeader('cache-control', 'no-store');
      if (asked !== 'POST /api/stop' && !Object.hasOwn(routes, asked)) {
        response.writeHead(404).end();
      } else if (!isAllowed(request.headers, { port, secret })) {
        response.writeHead(403).end();
      } else if (asked === 'POST /api/stop') {
        response.writeHead(204, { connection: 'close' }).end(stop);
      } else {
        const { status, body } = await reply(asked);
        if (body === undefined) response.writeHead(status).end();
        else {
          const headers = { 'content-type': 'application/json' };
          response.writeHead(status, headers).end(JSON.stringify(body));
        }
      }
      return;
    }

    const file = request.method === 'GET' ? page.get(address) : undefined;
    if (file) response.writeHead(200, { 'content-type': file.type }).end(file.body);
    else response.writeHead(404).end();
  }

  server.on('request', (request, response) => {
    void answer(request, response);
  });
  return { port, secret, stopped: stopped.promise };
}
