import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { State } from '@monster-oven/core';
import { hasEngineHost, isAllowed } from './guard.ts';
import { readPage } from './page-files.ts';

export interface Engine {
  readonly port: number;
  readonly secret: string;
  readonly stopped: Promise<void>;
}

export async function startEngine(options: { readonly pageDir: string }): Promise<Engine> {
  const page = await readPage(options.pageDir);
  const state: State = { repositories: [] };
  const secret = randomBytes(32).toString('base64url');
  const stopped = Promise.withResolvers<undefined>();

  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;

  function stop(): void {
    server.close(() => {
      stopped.resolve(undefined);
    });
    // Chromium keeps a connection open, and close() alone would wait for it.
    server.closeAllConnections();
  }

  function answer(request: IncomingMessage, response: ServerResponse): void {
    if (!hasEngineHost(request.headers, port)) {
      response.writeHead(403).end();
      return;
    }
    const address = request.url?.split('?', 1)[0] ?? '';
    const asked = `${request.method ?? ''} ${address}`;

    if (asked === 'GET /api/state' || asked === 'POST /api/stop') {
      if (!isAllowed(request.headers, { port, secret })) {
        response.writeHead(403).end();
      } else if (asked === 'GET /api/state') {
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(state));
      } else {
        response.writeHead(204, { connection: 'close' }).end(stop);
      }
      return;
    }

    const file = request.method === 'GET' ? page.get(address) : undefined;
    if (file) response.writeHead(200, { 'content-type': file.type }).end(file.body);
    else response.writeHead(404).end();
  }

  server.on('request', answer);
  return { port, secret, stopped: stopped.promise };
}
