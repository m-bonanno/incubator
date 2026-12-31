import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Failure, Refused, State } from '@monster-oven/core';
import { GhFailure, type Gh } from './gh.ts';
import { hasEngineHost, isAllowed } from './guard.ts';
import type { Journal } from './journal.ts';
import { readPage } from './page-files.ts';
import { openProfilesFile } from './profiles-file.ts';
import { createRepositories, Refusal, type Confirmed } from './repositories.ts';
import { fields, id, isChoices, text, type Shape } from './shapes.ts';

export interface Engine {
  readonly port: number;
  readonly secret: string;
  readonly stopped: Promise<void>;
}

interface Reply {
  readonly status: number;
  readonly body?: unknown;
}

type Act = (body: unknown) => Reply | Promise<Reply>;

const LONGEST_BODY = 64 * 1024;
const REFUSED: Readonly<Record<Refused, number>> = {
  'not listed': 404,
  'look again': 409,
  unreadable: 409,
  'not written': 500,
};
const DONE: Reply = { status: 204 };
/** The state says why. */
const NOT_DONE: Reply = { status: 409 };

/** Checks what the page sent before it is used. */
function checked<T>(shape: Shape<T>, act: (body: T) => Promise<Reply>): Act {
  return (body) => (shape(body) ? act(body) : { status: 400 });
}

const isLook = fields({ id }, { base: text }) as Shape<{ id: number; base?: string }>;
const isConfirmed = fields({ id, seen: text, choices: isChoices }) as Shape<Confirmed>;
const isOne = fields({ id }) as Shape<{ id: number }>;
const isNothing = fields({}) as Shape<object>;

/** The body as JSON, or the status that refuses it. */
async function jsonOf(
  request: IncomingMessage,
): Promise<{ readonly body: unknown } | { readonly status: number }> {
  const parts: Buffer[] = [];
  let length = 0;
  // Without the option a request that is not read to its end closes the answer's way too.
  for await (const part of request.iterator({ destroyOnReturn: false })) {
    parts.push(part as Buffer);
    length += (part as Buffer).length;
    if (length > LONGEST_BODY) return { status: 413 };
  }
  try {
    return { body: JSON.parse(Buffer.concat(parts).toString()) };
  } catch {
    return { status: 400 };
  }
}

function failed({ kind, until }: Failure): Reply {
  return { status: 502, body: { failure: { kind, ...(until === undefined ? {} : { until }) } } };
}

export async function startEngine(options: {
  readonly pageDir: string;
  readonly dataDir: string;
  readonly gh: Gh;
  readonly journal: Journal;
}): Promise<Engine> {
  const { gh, journal } = options;
  const page = await readPage(options.pageDir);
  const repositories = await createRepositories({
    gh,
    file: await openProfilesFile(options.dataDir),
  });
  const secret = randomBytes(32).toString('base64url');
  const stopped = Promise.withResolvers<undefined>();

  // Before the first answer, which so says how it is. It never fails: its state says why.
  await journal.start();
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;

  function stop(): void {
    repositories.stop();
    gh.close();
    server.close(() => {
      void journal.stop().then(() => {
        stopped.resolve(undefined);
      });
    });
    // Chromium keeps a connection open, and close() alone would wait for it.
    server.closeAllConnections();
  }

  const routes: Readonly<Record<string, Act>> = {
    'GET /api/state': async () => {
      await repositories.refresh();
      const state: State = { ...repositories.state(), journal: journal.state() };
      return { status: 200, body: state };
    },
    'GET /api/mine': async () => {
      await repositories.refresh();
      return { status: 200, body: await repositories.mine() };
    },
    'POST /api/look': checked(isLook, async (what) => ({
      status: 200,
      body: await repositories.look(what.id, what.base),
    })),
    'POST /api/confirm': checked(isConfirmed, async (what) => {
      await repositories.confirm(what);
      return DONE;
    }),
    'POST /api/remove': checked(isOne, async (what) => {
      await repositories.remove(what.id);
      return DONE;
    }),
    'POST /api/journal/set-aside': checked(isNothing, () =>
      Promise.resolve(journal.setAside() ? DONE : NOT_DONE),
    ),
    'POST /api/journal/retry': checked(isNothing, async () =>
      (await journal.retry()) ? DONE : NOT_DONE,
    ),
  };

  async function reply(asked: string, request: IncomingMessage): Promise<Reply> {
    try {
      const sent = request.method === 'POST' ? await jsonOf(request) : { body: undefined };
      if ('status' in sent) return sent;
      return (await routes[asked]?.(sent.body)) ?? { status: 404 };
    } catch (error) {
      if (error instanceof GhFailure) return failed(error);
      if (error instanceof Refusal) {
        return { status: REFUSED[error.kind], body: { refused: error.kind } };
      }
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
        const { status, body } = await reply(asked, request);
        if (status === 413) response.setHeader('connection', 'close');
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
  repositories.start();
  return { port, secret, stopped: stopped.promise };
}
