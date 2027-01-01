import { join } from 'node:path';
import { SEND_STEPS } from '@monster-oven/core';
import type {
  ChangedFile,
  IdeaQuestion,
  OpenIssue,
  PullText,
  IssueRef,
  RunStep,
  RunTrouble,
} from '@monster-oven/core';
import type { KeptOut } from './run-sending.ts';
import { fields, flag, id, list, oneOf, text, time, uuid, type Shape } from './shapes.ts';
import { isReadChange, isTree } from './trial-box.ts';
import { openWhole, type WholeFile } from './whole-file.ts';

/** An issue that Claude does, as it is kept to be taken up again. */
export interface KeptRun extends OpenIssue, IssueRef {
  /** Of its copies and of its session too. */
  readonly id: string;
  /** Of its repository. */
  readonly name: string;
  /** The text that the person read. */
  readonly body: string;
  readonly base: string;
  readonly commit?: string;
  /** The checks of the repository that run, as they were confirmed when it began. */
  readonly checks: readonly string[];
  /** `before`: nothing is changed yet. Then Claude's two tasks. */
  readonly at: 'before' | 'test' | 'change' | 'ready';
  /** Never with what a step printed. */
  readonly steps: readonly Omit<RunStep, 'printed'>[];
  /** Claude's copy is there: it is not filled again. */
  readonly filled: boolean;
  /** Something was said to the session: it can be taken up again. */
  readonly begun: boolean;
  /** What is still to be done by Claude. Without it the program has to look. */
  readonly owed?: string;
  /** What is owed was said already. */
  readonly told: boolean;
  /** The attempts at the task of now that were not good. */
  readonly missed: number;
  /** The files with the tests that were seen to fail. */
  readonly tests?: string;
  readonly files: readonly ChangedFile[];
  /** Claude was at work after they were read. */
  readonly isOld?: true;
  /** Of the change that is ready. */
  readonly tree?: string;
  /** What its pull request says. */
  readonly pull?: PullText;
  readonly out?: KeptOut;
  readonly question?: IdeaQuestion;
  readonly trouble?: RunTrouble;
  /** By the person, for good. `leaving`: its issue has still to go back to triage. */
  readonly stopped?: 'leaving' | 'kept';
}

export interface KeptRuns {
  readonly version: 1;
  readonly runs: readonly KeptRun[];
  /** Thrown away: what is theirs is still to be deleted. */
  readonly gone: readonly { readonly id: string; readonly repository: number }[];
}

export const NO_RUNS: KeptRuns = { version: 1, runs: [], gone: [] };

const names = list(text);
const isStep = fields(
  {
    what: oneOf('copy', 'packages', 'before', 'test', 'fails', 'change', 'after', ...SEND_STEPS),
    is: oneOf(
      ...['waiting', 'running', 'green', 'red', 'too long', 'stopped', 'unclear', 'not run'],
    ),
  },
  { name: text, ms: (value) => value === 0 || time(value) },
);
const areFiles = (files: unknown) => isReadChange({ tree: 'a'.repeat(40), files });

const isOut = fields(
  {
    branch: text,
    files: list(fields({ path: text }, { blob: isTree })),
    found: list(
      fields(
        {
          where: oneOf('title', 'text', 'branch', 'file'),
          found: list(fields({ kind: text, text })),
        },
        { path: text },
      ),
    ),
  },
  { yes: uuid, opened: fields({ number: id, at: time }) },
);

const isRun = fields(
  {
    ...{ id: uuid, repository: id, number: id, title: text, url: text, name: text, body: text },
    ...{ base: text, checks: names, at: oneOf('before', 'test', 'change', 'ready') },
    ...{ steps: list(isStep), filled: flag, begun: flag, told: flag, files: areFiles },
    missed: (value) => value === 0 || value === 1,
  },
  {
    ...{ commit: isTree, owed: text, tests: isTree, tree: isTree },
    ...{ stopped: oneOf('leaving', 'kept'), isOld: flag },
    ...{ pull: fields({ title: text, body: text }), out: isOut },
    question: fields({
      ...{ id: uuid, title: text, question: text, why: text },
      options: list(fields({ label: text, description: text })),
    }),
    trouble: fields(
      { why: text },
      {
        ...{ until: time, names, files: names, of: text, said: text, than: text },
        failure: fields({ kind: text }, { until: time }),
        gaveUp: fields({ why: text, words: text }),
      },
    ),
  },
);
const isOurs = fields({
  version: oneOf(NO_RUNS.version),
  runs: list(isRun),
  gone: list(fields({ id: uuid, repository: id })),
}) as Shape<KeptRuns>;

/** Apart from the journal, which never holds a text. */
export const openRunFile = (dataDir: string): Promise<WholeFile<KeptRuns>> =>
  openWhole(join(dataDir, 'run.json'), isOurs, NO_RUNS);
