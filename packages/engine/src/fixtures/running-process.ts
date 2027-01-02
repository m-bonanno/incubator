import { existsSync, readFileSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import type { RunNow } from '@monster-oven/core';
import { createBox } from '../box.ts';
import { createNext } from '../next.ts';
import { openNextFile } from '../next-file.ts';
import { openRunFile } from '../run-file.ts';
import { createRuns } from '../runs.ts';
import { createWork } from '../work.ts';
import { baseReplies, issueReply, pullReply, repository, SHA } from './made-up-github.ts';
import { openedByUs, PULL } from './opened-by-us.ts';
import { pretendAsk } from './pretend-ask.ts';

// Has an issue done by a made-up Claude, and stops for good at the step that it is told, to be
// killed there. Each step is before something that stays: what it asks of the containers, and the
// writing. Started again it goes on as a person would: with one press. With `then` the steps are
// those of a pause or a stop, and of what the person does next. A pause is at what Claude is told.
// With `solve` it is a pull request in conflict, from the press of the person, each time that it starts.
// With `asks` the person wants something of it changed, and with `back` they want that away again:
// with `back-moved` once the base has moved, and the change is on the new one.
// With `hint` the change is red twice, and the person gives Claude a hint.
// With `moves` they begin when the base is seen to have moved, and with `press` the person sends it.
const [dataDir = '', step = '', then = '', heard = ''] = process.argv.slice(2);

const say = (line: string) => writeSync(1, `${line}\n`);
let steps = 0;
/** What was asked again because it had failed is no step of its own. */
let again = 0;
let counts = then === '' || then === 'solve';
function stepHere(what: string): void {
  if (!counts) return;
  steps += 1;
  if (process.env.STEPS === 'say') say(`${String(steps)} ${what}`);
  if (String(steps) !== step) return;
  say(`stopped before: ${what}`);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
}
/** The same, with a step before each of these. */
const stepping = <T extends object>(one: T, ...names: readonly (keyof T)[]): T =>
  new Proxy(one, {
    get: (_, name) => {
      if (names.includes(name as keyof T)) stepHere(String(name));
      return Reflect.get(one, name) as unknown;
    },
  });

const real = createBox({ env: {}, cwd: dataDir, program: process.execPath });
const issues = stepping(
  real.issues,
  ...([
    'copy',
    'keep',
    'packages',
    'keepPackages',
    'check',
    'read',
    'put',
    'only',
    'bring',
    'between',
  ] as const),
);
const end = (session: string) =>
  real.end(session).catch((error: unknown) => {
    if (counts) again += 1;
    throw error;
  });
const box = stepping({ ...real, issues, end }, 'fill', 'end');
const first = { ...repository({ id: 7 }), ...issueReply(7, 12) };
const LATER = 'b'.repeat(40);
const later = {
  ...{ ...first, ...baseReplies(7, 'main', SHA, LATER) },
  'repositories/7/branches/main': { body: { commit: { sha: LATER } } },
};
const open = {
  ...{ ...later, ...pullReply({ id: 7 }, PULL, { title: 'Made up', mergeable: 'CONFLICTING' }) },
  [`repositories/7/compare/refs%2Fheads%2Fmain...${SHA}?per_page=1`]: {
    body: { status: 'diverged', merge_base_commit: { sha: SHA }, files: [] },
  },
};
/** It is there once the base has moved, for the programs that are started after this one too. */
const moved = join(dataDir, 'moved');
const ask: ReturnType<typeof pretendAsk> = (call) => {
  if (then === 'moves' && call.name === 'compare') {
    writeFileSync(moved, '');
    counts = true;
  }
  if (then === 'solve') return pretendAsk(open)(call);
  return pretendAsk(existsSync(moved) ? later : first)(call);
};
const gh = { ask, fetch: () => Promise.resolve(Buffer.from('x')), close: () => undefined };
const work = createWork({ dataDir, gh, box, language: () => 'en', quietMs: 50, log: say });
const { journal } = work;
const forgotten = new Set<string>();
const sessions: typeof work.sessions = {
  ...work.sessions,
  forget(thing) {
    if (counts && forgotten.has(thing.session)) again += 1;
    forgotten.add(thing.session);
    return work.sessions.forget(thing);
  },
};
const order = await openNextFile(dataDir);
const nextFile = then === '' ? order : stepping(order, 'write');
const next = await createNext({ gh, file: nextFile, journal, isInWork: () => false });
await next.only([7]);
const file = await openRunFile(dataDir);
const shop = {
  ...{ id: 7, name: 'acme/made-up-7', ownChecks: ['test'] },
  profile: { choices: { base: 'main', names: 'free' } },
};
const runs = await createRuns({
  file: stepping(file, 'write'),
  ...{ gh, next, ...work, sessions, box: box.issues, againMs: 50, own: [], trial: () => undefined },
  repositories: {
    idsOf: () => ({ id: 7, nodeId: 'R_7' }),
    readSoon: () => undefined,
    state: () => ({ repositories: [shop] }) as never,
  },
});
await journal.start();
await sessions.look();
const SHOP = { id: 7, nodeId: 'R_7' };
const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
const ISSUE = { repository: 7, number: 12 };
const mark = async () => {
  const { seen } = await next.read(SHOP, 12);
  await next.mark({ seen, size: 'short', after: null });
};
const only = () => runs.state().runs[0];
async function until(is: RunNow['is']): Promise<string> {
  for (;;) {
    const run = only();
    if (run?.now.is === is && (is !== 'stopped' || next.state().next.length === 0)) return run.id;
    await pause();
  }
}

/** From what is there, whatever it is, to a change that is ready. */
async function toReady(): Promise<boolean> {
  for (;;) {
    const run = only();
    if (!run && then === 'solve') {
      await runs.solve({ repository: 7, number: PULL, account: 'made-up-person' });
    } else if (!run || run.now.is === 'stopped') {
      if (next.state().next.length === 0) await mark();
      // A stop that was cut can still be on its way to its end.
      await runs.begin({ ...ISSUE, ...(run && { from: 'there' }) }).catch(() => undefined);
    } else if (run.now.is === 'held') {
      const { why } = run.now.trouble;
      say(`held: ${why}`);
      if (why !== 'interrupted' && why !== 'paused') return false;
      await runs.again({ run: run.id });
    } else if (run.now.is === 'ready' && then === 'solve') {
      await runs.send({ run: run.id, notPrivate: false, account: 'made-up-person' });
    } else if (run.now.is === 'ready') {
      say(`ready: ${run.files.map(({ path }) => path).join(' ')}`);
      return true;
    }
    await pause();
  }
}

/** What is of no use any more goes away on its own, and is counted too. */
async function untilClean(): Promise<void> {
  while (!readFileSync(join(dataDir, 'run.json'), 'utf8').includes('"gone":[]')) await pause();
}

if (then.startsWith('/')) {
  await mark();
  await runs.begin(ISSUE);
  while (!readFileSync(heard, 'utf8').includes(then)) await pause();
  counts = true;
  await runs.pause({ run: await until('at work') });
  await runs.again({ run: await until('held') });
} else if (then === 'press') {
  await toReady();
  await untilClean();
  writeFileSync(moved, '');
  counts = true;
  await runs.send({ run: await until('ready'), notPrivate: false, account: 'made-up-person' });
  // Its files are not proven here: that is why it stops.
  await until('held');
  say(`steps: ${String(steps - again)}`);
} else if (then === 'asks' || then.startsWith('back')) {
  await toReady();
  const run = await until('ready');
  await runs.keep({ run, at: 0, text: 'Made-up wish' });
  await untilClean();
  counts = then === 'asks';
  await runs.ask({ run, text: 'Made-up wish' });
  if (then !== 'asks') {
    await toReady();
    await untilClean();
    if (then === 'back-moved') {
      writeFileSync(moved, '');
      await runs.send({ run, notPrivate: false, account: 'made-up-person' });
      while (only()?.commit !== LATER) await pause();
      await until('ready');
    }
    counts = true;
    await runs.back({ run });
  }
} else if (then === 'hint') {
  if (!only()) {
    await mark();
    await runs.begin(ISSUE);
  }
  while (!['held', 'ready'].includes(only()?.now.is ?? '')) await pause();
  await untilClean();
  counts = true;
  const { id = '', now, hint } = only() ?? {};
  if (now?.is === 'held' && now.trouble.why === 'failed twice') {
    say(`words: ${now.trouble.words ?? 'none'}`);
    if (hint === undefined) await runs.hint({ run: id, text: 'Made-up hint' });
    await runs.again({ run: id, hint: 'Made-up hint' });
  }
} else if (then === 'solve') {
  const isNew = journal.memory().decisions().length === 0;
  if (isNew) for (const said of openedByUs()) journal.write(said);
} else if (then !== '' && then !== 'moves') {
  await toReady();
  await untilClean();
  counts = true;
  await runs.stop({ run: await until('ready') });
  await until('stopped');
  await mark();
  await runs.begin({ ...ISSUE, from: then === 'zero' ? 'zero' : 'there' });
}
await toReady();
await untilClean();
say(`steps: ${String(steps - again)}`);
setInterval(() => undefined, 1_000);
