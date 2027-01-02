import { join } from 'node:path';
import { SEND_STEPS, UPDATE_STEPS } from '@monster-oven/core';
import type {
  Answered,
  Back,
  ChangedFile,
  IdeaQuestion,
  OpenIssue,
  IssueRef,
  Names,
  PullText,
  Review,
  RunStep,
  RunTrouble,
  Solved,
  Updated,
} from '@monster-oven/core';
import { isAnswered, isReview } from './from-lead.ts';
import type { KeptOut } from './run-sending.ts';
import { fields, flag, id, list, oneOf, text, time, uuid, type Shape } from './shapes.ts';
import { isReadChange, isTree } from './trial-box.ts';
import { openWhole, type WholeFile } from './whole-file.ts';

/** What the person wanted changed in the finished work. */
export interface KeptRequest {
  readonly text: string;
  readonly answer?: Answered;
  /** What is different since they read it. None when nothing is. */
  readonly files?: readonly ChangedFile[];
}

/** What is there of a finished work, and is another with the next change of it. */
export const OF_WORK = [
  ...['commit', 'copied', 'tree', 'tests', 'files', 'review', 'accepted', 'solved', 'pull'],
  'steps',
] as const;
export type Work = Pick<KeptRun, (typeof OF_WORK)[number]>;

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
  /** As they were confirmed when it began. */
  readonly names?: Names;
  /**
   * `before`: nothing is changed yet. Then Claude's two tasks, and two sessions of their own.
   * `base`: whether the base has moved is to be seen. On a new one the change is `moved`, with the
   * checks still to run, or Claude has to `solve` what does not go together. `asked`: it was ready,
   * and the person wants something of it changed.
   */
  readonly at:
    | 'before'
    | 'test'
    | 'change'
    | 'base'
    | 'solve'
    | 'asked'
    | 'review'
    | 'text'
    | 'ready'
    | 'moved';
  /** That of a conflict, of the review, or of the text. That of the two tasks has the run's name. */
  readonly session?: string;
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
  /** The review was told once already that its change is too large. */
  readonly cut?: true;
  /** The files with the tests that were seen to fail. */
  readonly tests?: string;
  readonly files: readonly ChangedFile[];
  /** The person had sent it, as it was before the base moved. */
  readonly wasRead?: true;
  /** Claude was at work after they were read. */
  readonly isOld?: true;
  /** In ms, for how long its steps ran. None of one that was begun before this was counted. */
  readonly spent?: number;
  readonly review?: Review;
  /** The person goes on with what the review left. */
  readonly accepted?: true;
  readonly pull?: PullText;
  /** The files with both, for who solves them. None when it is only the checks that are red. */
  readonly conflicts?: readonly string[];
  /** Those of them where git could put no marks, and whether the base as it is now has them. */
  readonly apart?: readonly { readonly path: string; readonly inBase: boolean }[];
  /** What Claude says that it kept of each, before the program has looked at it. */
  readonly solution?: string;
  /** Those that were solved, and seen to be. */
  readonly solved?: readonly Solved[];
  /**
   * It is a pull request that is open, and no issue: the number, the title and the text are its own.
   * What is done goes in its branch, after `head`, the last commit there when it was copied.
   */
  readonly onto?: { readonly branch: string; readonly head: string };
  /** It goes to GitHub by itself once it is on the new base, if it is still what the person read. */
  readonly press?: Press;
  /** Of the files as they came, by the name that they had before any code of theirs ran. */
  readonly copied?: string;
  /** Of the change that was seen to pass, or that the review has left. */
  readonly tree?: string;
  readonly out?: KeptOut;
  readonly asked?: readonly KeptRequest[];
  /** What Claude answers to the last one, before the program has looked at what it did. */
  readonly answer?: Answered;
  /** The work as the person had read it, before the last request: with that of now, two of them. */
  readonly before?: readonly Work[];
  /** They wanted that back, and have asked for nothing since. */
  readonly wentBack?: Back;
  /** What they write of a change, and have not asked for. */
  readonly unsent?: string;
  /** The same of a hint, as long as it has stopped. */
  readonly hint?: string;
  readonly question?: IdeaQuestion;
  readonly trouble?: RunTrouble;
  /** By the person, for good. `leaving`: its issue has still to go back to triage. */
  readonly stopped?: 'leaving' | 'kept';
}

/** The yes of a person, which the program could not follow yet: the base had moved. */
export interface Press {
  readonly account: string;
  readonly notPrivate: boolean;
  /** How many times the change was put on a new base for it. */
  readonly times: number;
}

/** A pull request that was put on its base again, for who reads it before it is merged. */
export type KeptUpdate = IssueRef & Updated;

export interface KeptRuns {
  readonly version: 1;
  readonly runs: readonly KeptRun[];
  /** Thrown away: what is theirs is still to be deleted. */
  readonly gone: readonly { readonly id: string; readonly repository: number }[];
  /** As long as they are open. */
  readonly updated?: readonly KeptUpdate[];
}

export const NO_RUNS: KeptRuns = { version: 1, runs: [], gone: [] };

const names = list(text);
const isStep = fields(
  {
    what: oneOf(
      ...['copy', 'packages', 'before', 'test', 'fails', 'change', 'asked', 'after', 'base'],
      ...['solve', 'why'],
      ...['review', 'fails again', 'last', 'text', ...SEND_STEPS, ...UPDATE_STEPS],
    ),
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
  {
    yes: uuid,
    account: text,
    made: oneOf('branch', 'commit'),
    opened: fields({ number: id, at: time }),
  },
);

const areSolved = list(
  fields(
    { files: names, words: text },
    { apart: list(fields({ path: text, stays: flag })), fixed: names },
  ),
);
const PLACES = [
  ...['before', 'test', 'change', 'asked', 'base', 'solve', 'review', 'text', 'ready', 'moved'],
];
const OF_ANY_WORK = {
  ...{ commit: isTree, tests: isTree, tree: isTree, copied: isTree, accepted: flag },
  ...{ review: isReview, pull: fields({ title: text, body: text }), solved: areSolved },
};
const isWork = fields({ steps: list(isStep), files: areFiles }, OF_ANY_WORK);
const isRequest = fields({ text }, { answer: isAnswered, files: areFiles });
const isRun = fields(
  {
    ...{ id: uuid, repository: id, number: id, title: text, url: text, name: text, body: text },
    ...{ base: text, checks: names, at: oneOf(...PLACES) },
    ...{ steps: list(isStep), filled: flag, begun: flag, told: flag, files: areFiles },
    missed: (value) => value === 0 || value === 1,
  },
  {
    ...{ ...OF_ANY_WORK, owed: text, out: isOut, conflicts: names, session: uuid },
    wasRead: flag,
    ...{ stopped: oneOf('leaving', 'kept'), isOld: flag, cut: flag },
    ...{ names: oneOf('conventional', 'free'), answer: isAnswered, unsent: text },
    hint: text,
    ...{ asked: list(isRequest), before: list(isWork) },
    wentBack: oneOf('as it was', 'on the new base'),
    spent: (value) => value === 0 || time(value),
    ...{ apart: list(fields({ path: text, inBase: flag })) },
    ...{ solution: text, onto: fields({ branch: text, head: isTree }) },
    press: fields({
      account: text,
      notPrivate: flag,
      times: (value) => value === 1 || value === 2,
    }),
    question: fields({
      ...{ id: uuid, title: text, question: text, why: text },
      options: list(fields({ label: text, description: text })),
    }),
    trouble: fields(
      { why: text },
      {
        ...{ until: time, names, files: names, of: text, said: text, than: text, account: text },
        failure: fields({ kind: text }, { until: time }),
        gaveUp: fields({ why: text, words: text }),
        words: text,
      },
    ),
  },
);
const isUpdate = fields({
  ...{ repository: id, number: id, at: time, solved: areSolved, left: names },
});
const isOurs = fields(
  {
    version: oneOf(NO_RUNS.version),
    runs: list(isRun),
    gone: list(fields({ id: uuid, repository: id })),
  },
  { updated: list(isUpdate) },
) as Shape<KeptRuns>;

/** Apart from the journal, which never holds a text. */
export const openRunFile = (dataDir: string): Promise<WholeFile<KeptRuns>> =>
  openWhole(join(dataDir, 'run.json'), isOurs, NO_RUNS);
