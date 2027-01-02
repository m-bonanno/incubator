import type { ChangedFile, Finding, FromLead, ReadChange, RunNow, State } from '@monster-oven/core';
import type { Gh } from '../gh.ts';
import { createNext } from '../next.ts';
import { openNextFile } from '../next-file.ts';
import { openRunFile } from '../run-file.ts';
import { createRuns } from '../runs.ts';
import { allWritten } from '../whole-file.ts';
import { createWork } from '../work.ts';
import { issueReply, repository, type MadeUpIssue } from './made-up-github.ts';
import type { pretendBox, PretendRun } from './pretend-box.ts';

export const SHOP = repository({ id: 7, name: 'acme/made-up-shop' });
export const ISSUE = { repository: 7, number: 12 };
export const onGitHub = (one: MadeUpIssue = {}) => ({ ...SHOP, ...issueReply(7, 12, one) });

const listed = (more: object = {}) =>
  ({
    ...{ id: 7, name: 'acme/made-up-shop', facts: {}, ownChecks: ['lint', 'test'] },
    profile: { choices: { base: 'main', names: 'free' } },
    ...more,
  }) as unknown as State['repositories'][number];

/** One issue at work, with all that it stands on: made up are only the containers and GitHub. */
export async function openRuns(options: {
  readonly dataDir: string;
  readonly made: ReturnType<typeof pretendBox>;
  readonly gh: Gh;
  readonly own?: readonly string[];
  /** What its repository has from the start. */
  readonly has?: object;
}) {
  const { dataDir, made, gh } = options;
  /** What the test changes. */
  const now: { repositories: State['repositories']; trial: State['trial'] } = {
    repositories: [listed(options.has)],
    trial: undefined,
  };
  const work = createWork({
    dataDir,
    gh,
    box: made.box,
    language: () => 'en',
    quietMs: 30,
    log: () => undefined,
  });
  const { journal, acts, sessions } = work;
  const next = await createNext({
    gh,
    file: await openNextFile(dataDir),
    journal,
    isInWork: () => false,
  });
  await next.only([7]);
  const file = await openRunFile(dataDir);
  /** The disk takes nothing more while it is true. */
  const refuses = { write: false };
  const runs = await createRuns({
    file: {
      ...file,
      write: (what) => (refuses.write ? Promise.reject(new Error('made up')) : file.write(what)),
    },
    ...{ gh, next, ...work, box: made.box.issues, againMs: 20 },
    own: options.own ?? [],
    repositories: {
      state: () => ({ repositories: now.repositories, mine: [] }) as never,
      idsOf: (id) => ({ id, nodeId: `R_${String(id)}` }),
      readSoon: () => undefined,
    },
    trial: () => now.trial,
  });
  await journal.start();
  return {
    ...{ runs, next, journal, sessions, now, refuses, sendings: work.sendings },
    has: (more: object) => (now.repositories = [listed(more)]),
    async close() {
      runs.close();
      sessions.stop();
      acts.stop();
      await journal.stop();
      // The next one has the same files: a write that is still on its way would go over its own.
      await allWritten();
    },
  };
}

export const changed = (path: string, more: Partial<ChangedFile> = {}): ChangedFile => ({
  ...{ path, is: 'changed', added: 1, removed: 1, lines: '@@ -1 +1 @@\n-one\n+two' },
  ...more,
});
/** Another content is another tree. */
export const change = (n: number, ...files: readonly ChangedFile[]): ReadChange => ({
  tree: String(n).repeat(40),
  files,
});
export const TEST = change(1, changed('src/seed.test.ts'));
export const WHOLE = change(2, changed('src/seed.test.ts'), changed('src/seed.ts'));

export interface Turn {
  /** What its copy has from now on. */
  readonly does?: ReadChange;
  readonly says?: readonly FromLead[];
  /** Nothing ends it. */
  readonly stays?: boolean;
}
export const REVIEWED: FromLead = { is: 'reviewed', review: { findings: [], notTried: '' } };
export const WROTE: FromLead = {
  is: 'wrote',
  written: { title: 'fix: made-up title', body: 'Made-up words', language: 'en' },
};
/** What who solves a conflict says of it. */
export const KEPT: FromLead = { is: 'solved', words: 'Made up: both are kept' };
/** What a review says of one thing. */
export const found = (more: Partial<Finding> = {}): Finding => ({
  ...{ where: 'src/seed.ts:3', what: 'Made-up fault', serious: false, is: 'fixed' },
  ...{ why: 'Made-up reason', ...more },
});
export const reviewed = (...findings: readonly Finding[]): FromLead => ({
  is: 'reviewed',
  review: { findings, notTried: '' },
});
/** Why it stops after two tries. */
const WHY: FromLead = {
  is: 'told why',
  words: 'Made up: the lint asks for a sign that the code does not have',
};
const ENDED: FromLead = { is: 'ended', how: 'done' };

/** A made-up Claude, its copy, and checks that are red with a test and no change. */
export function pretendWork(made: ReturnType<typeof pretendBox>) {
  const turns: Turn[] = [];
  const heard: string[] = [];
  /** Those of the others. With none given nothing is found, a text is written, and it says why. */
  const others = {
    review: { turns: [] as Turn[], heard: [] as string[], says: REVIEWED },
    text: { turns: [] as Turn[], heard: [] as string[], says: WROTE },
    why: { turns: [] as Turn[], heard: [] as string[], says: WHY },
  };
  /** The tree with the tests alone. */
  const only = { is: TEST.tree };
  const doing = new WeakMap<PretendRun, string>();
  const copy = { is: change(0) };
  let put = '';
  /** The checks that are red for each content. */
  const red: Record<string, readonly string[]> = { [TEST.tree]: ['test'] };
  const { issues } = made.box;
  issues.read.mockImplementation(() => Promise.resolve(copy.is));
  issues.only.mockImplementation(() => Promise.resolve(only.is));
  issues.put.mockImplementation((_, tree) => {
    put = tree;
    return Promise.resolve();
  });
  issues.check.mockImplementation((_, name) => {
    const isRed = red[put]?.includes(name) === true;
    return Promise.resolve({ is: isRed ? 'red' : 'green', printed: `${name} printed` });
  });
  made.settings.answer = (told, run) => {
    if (told.do === 'begin') {
      doing.set(run, told.does);
      run.says({ is: 'ready' });
      return;
    }
    const does = doing.get(run);
    const other =
      does !== undefined && does in others ? others[does as keyof typeof others] : undefined;
    (other?.heard ?? heard).push(told.text);
    const turn = other
      ? (other.turns.shift() ?? { says: [other.says] })
      : (turns.shift() ?? { stays: true });
    if (turn.does) copy.is = turn.does;
    for (const said of turn.says ?? []) run.says(said);
    if (turn.stays !== true) run.says(ENDED);
  };
  return {
    ...{ heard, red, copy, only, others },
    gives: (...more: readonly Turn[]) => turns.push(...more),
    reviews: (...more: readonly Turn[]) => others.review.turns.push(...more),
    writes: (...more: readonly Turn[]) => others.text.turns.push(...more),
    whys: (...more: readonly Turn[]) => others.why.turns.push(...more),
  };
}

export type Now<Is extends RunNow['is']> = Extract<RunNow, { readonly is: Is }>;
