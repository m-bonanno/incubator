import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { isSameIssue, type Failure, type Refused, type State } from '@monster-oven/core';
import { GhFailure, type Gh } from './gh.ts';
import { hasEngineHost, isAllowed } from './guard.ts';
import { createIdeas, isWords, type Ideas } from './ideas.ts';
import { openIdeasFolder } from './ideas-file.ts';
import { createMerges, type Merges } from './merging.ts';
import { createNext, type Next } from './next.ts';
import { openNextFile } from './next-file.ts';
import { readPage } from './page-files.ts';
import { openProfilesFile } from './profiles-file.ts';
import { createRepositories, Refusal, type Confirmed } from './repositories.ts';
import {
  fields,
  flag,
  id,
  isChoices,
  isCount,
  isSha,
  list,
  oneOf,
  text,
  uuid,
  type Shape,
} from './shapes.ts';
import { openRunFile } from './run-file.ts';
import { createRuns, type Runs } from './runs.ts';
import { openTrialFile } from './trial-file.ts';
import { createTrials } from './trials.ts';
import { allWritten } from './whole-file.ts';
import type { Work } from './work.ts';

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

/** Far more than can be sent to Claude: what is too long for that is kept all the same. */
const LONGEST_BODY = 1024 * 1024;
const REFUSED: Readonly<Record<Refused, number>> = {
  'not listed': 404,
  'look again': 409,
  unreadable: 409,
  'not written': 500,
  'to confirm': 409,
  'no journal': 409,
  'not ready': 409,
  'has work': 409,
  'moved on': 409,
  private: 409,
  'not saved': 500,
  'not open': 409,
  'has pull': 409,
  full: 409,
  'at work': 409,
  'no test': 409,
  'text changed': 409,
  'read again': 409,
  'other order': 409,
  'too many': 409,
  'unreadable next': 409,
  'no environment': 409,
  'already trying': 409,
  'no names': 409,
  'no checks': 409,
  'other checks': 409,
  merging: 409,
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
const isNames = fields({ id, names: list(text) }) as Shape<{ id: number; names: string[] }>;
type Of<Name extends Exclude<keyof Ideas, 'start' | 'state' | 'takenOff' | 'stop'>> = Shape<
  Parameters<Ideas[Name]>[0]
>;
const isBegun = fields({ id: uuid, repository: id, text: isWords }) as Of<'begin'>;
const isAnswer = fields({ idea: uuid, question: uuid, text: isWords }) as Of<'answer'>;
const isEnough = fields({ idea: uuid, question: uuid }) as Of<'enough'>;
const isChange = fields({ idea: uuid, proposal: uuid, text: isWords }) as Of<'change'>;
const isCreate = fields({ idea: uuid, proposal: uuid, notPrivate: flag }) as Of<'create'>;
const isIdea = fields({ idea: uuid }) as Of<'again'>;
const isMoved = fields({ idea: uuid, repository: id }) as Of<'move'>;
const isKept = fields({ idea: uuid, at: uuid, text }, { chosen: text }) as Of<'keep'>;
const isNewIdea = fields({ id: uuid, text }, { repository: id }) as Of<'keepNew'>;

type OfRun<
  Name extends
    'begin' | 'answer' | 'ask' | 'keep' | 'hint' | 'again' | 'changes' | 'pause' | 'send' | 'solve',
> = Shape<Parameters<Runs[Name]>[0]>;
const isRun = fields({ run: uuid }) as OfRun<'pause'>;
const isAskedFor = fields({ run: uuid, text: isWords }) as OfRun<'ask'>;
const isAgain = fields({ run: uuid }, { hint: isWords }) as OfRun<'again'>;
const isHint = fields({ run: uuid, text }) as OfRun<'hint'>;
const isWritten = fields({ run: uuid, at: isCount, text }) as OfRun<'keep'>;
const isLines = fields({ run: uuid }, { since: flag }) as OfRun<'changes'>;
const isSend = fields({ run: uuid, notPrivate: flag, account: text }) as OfRun<'send'>;
const isRunAnswer = fields({ run: uuid, question: uuid, text: isWords }) as OfRun<'answer'>;

type OfNext<Name extends 'mark' | 'move' | 'toTriage'> = Shape<Parameters<Next[Name]>[0]>;
const issue = { repository: id, number: id };
const isIssue = fields(issue) as OfNext<'toTriage'>;
const isStart = fields(issue, { from: oneOf('there', 'zero') }) as OfRun<'begin'>;
/** Nothing is before the first place. */
const isAfter = (value: unknown) => value === null || isIssue(value);
const isMove = fields({ ...issue, after: isAfter }) as OfNext<'move'>;
const isMark = fields(
  { seen: uuid, size: oneOf('full', 'short'), after: isAfter },
  { allTheSame: flag },
) as OfNext<'mark'>;

const isPull = isIssue as Shape<Parameters<Merges['look']>[0]>;
const isSolve = fields({ ...issue, account: text }) as OfRun<'solve'>;
const isMerge = fields({ ...issue, commit: isSha, round: flag, account: text }) as Shape<
  Parameters<Merges['merge']>[0]
>;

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
  readonly work: Work;
  /** The names of the computer and of its person. */
  readonly own: readonly string[];
}): Promise<Engine> {
  const { gh, own } = options;
  const { journal, acts, sessions, drafts, sendings, merging, trialBox, issueBox } = options.work;
  const page = await readPage(options.pageDir);
  const next = await createNext({
    ...{ gh, journal },
    file: await openNextFile(options.dataDir),
    isInWork: (issue) =>
      runs.state().runs.some((run) => isSameIssue(run, issue) && run.now.is !== 'stopped'),
  });
  const repositories = await createRepositories({
    gh,
    file: await openProfilesFile(options.dataDir),
    watch: next,
  });
  // Before the journal starts, which asks at once whether each issue is still wanted.
  const ideas = await createIdeas({
    folder: openIdeasFolder(options.dataDir),
    ...{ gh, repositories, journal, acts, sessions, drafts, own },
  });
  const trials = createTrials({
    ...{ gh, repositories, journal, sessions, box: trialBox },
    file: await openTrialFile(options.dataDir),
    isAtWork: () => runs.isAtWork(),
  });
  const runs = await createRuns({
    file: await openRunFile(options.dataDir),
    ...{ gh, repositories, next, journal, acts, sessions, sendings, own },
    box: issueBox,
    trial: () => trials.state().trial,
  });
  const merges = createMerges({ repositories, journal, acts, merging });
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
    ideas.stop();
    const cleared = trials.close();
    runs.close();
    sessions.stop(cleared);
    acts.stop();
    gh.close();
    server.close(() => {
      void Promise.all([cleared, journal.stop()])
        .then(allWritten)
        .then(() => {
          stopped.resolve(undefined);
        });
    });
    // Chromium keeps a connection open, and close() alone would wait for it.
    server.closeAllConnections();
  }

  /** The state says what follows. */
  const then = <T>(shape: Shape<T>, act: (what: T) => Promise<void>) =>
    checked(shape, async (what) => {
      await act(what);
      return DONE;
    });
  /** It answers at once: the state says how it goes. */
  const toEnvironment = (act: () => unknown) =>
    checked(isNothing, () => {
      act();
      return Promise.resolve(DONE);
    });

  const routes: Readonly<Record<string, Act>> = {
    'GET /api/state': async () => {
      await repositories.refresh();
      const state: State = {
        ...repositories.state(),
        ...ideas.state(),
        ...next.state(),
        ...trials.state(),
        ...runs.state(),
        ...merges.state(),
        journal: journal.state(),
        environment: sessions.environment(),
      };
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
      trials.drop(what.id);
      runs.drop(what.id);
      await ideas.takenOff(what.id);
      return DONE;
    }),
    'POST /api/checks/look': checked(isOne, async (what) => ({
      status: 200,
      body: await trials.look(what.id),
    })),
    'POST /api/checks/confirm': then(isNames, trials.confirm),
    'POST /api/checks/try': then(isOne, trials.begin),
    'POST /api/checks/stop': then(isNothing, trials.stop),
    'POST /api/issue/read': checked(isIssue, async ({ repository, number }) => ({
      status: 200,
      body: await next.read(repositories.idsOf(repository), number),
    })),
    'POST /api/issue/mark': then(isMark, next.mark),
    'POST /api/issue/move': then(isMove, next.move),
    'POST /api/issue/to-triage': then(isIssue, next.toTriage),
    'POST /api/run/begin': then(isStart, runs.begin),
    'POST /api/run/answer': then(isRunAnswer, runs.answer),
    'POST /api/run/ask': then(isAskedFor, runs.ask),
    'POST /api/run/back': then(isRun, runs.back),
    'POST /api/run/keep': then(isWritten, runs.keep),
    'POST /api/run/pause': then(isRun, runs.pause),
    'POST /api/run/stop': then(isRun, runs.stop),
    'POST /api/run/again': then(isAgain, runs.again),
    'POST /api/run/hint': then(isHint, runs.hint),
    'POST /api/run/send': then(isSend, runs.send),
    'POST /api/run/accept': then(isRun, runs.accept),
    'POST /api/run/throw-away': then(isRun, runs.throwAway),
    'POST /api/run/changes': checked(isLines, (what) =>
      Promise.resolve({ status: 200, body: runs.changes(what) }),
    ),
    'POST /api/pull/solve': then(isSolve, runs.solve),
    'POST /api/pull/look': checked(isPull, async (what) => ({
      status: 200,
      body: { ...(await merges.look(what)), updated: runs.updatedOf(what) },
    })),
    'POST /api/pull/merge': then(isMerge, merges.merge),
    'POST /api/environment/look': toEnvironment(sessions.look),
    'POST /api/environment/prepare': toEnvironment(sessions.prepare),
    'POST /api/environment/sign-in': toEnvironment(sessions.signIn),
    'POST /api/idea/begin': then(isBegun, ideas.begin),
    'POST /api/idea/answer': then(isAnswer, ideas.answer),
    'POST /api/idea/enough': then(isEnough, ideas.enough),
    'POST /api/idea/change': then(isChange, ideas.change),
    'POST /api/idea/create': then(isCreate, ideas.create),
    'POST /api/idea/again': then(isIdea, ideas.again),
    'POST /api/idea/move': then(isMoved, ideas.move),
    'POST /api/idea/keep': then(isKept, ideas.keep),
    'POST /api/idea/keep-new': then(isNewIdea, ideas.keepNew),
    'POST /api/idea/throw-away': then(isIdea, ideas.throwAway),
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
  ideas.start();
  return { port, secret, stopped: stopped.promise };
}
