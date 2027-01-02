import type {
  ChangedFile,
  Choices,
  Failure,
  IssueRef,
  IssueToRead,
  Looked,
  NewIdea,
  OwnChecks,
  Press,
  PullLook,
  Refused,
  Size,
  StartFrom,
  Unsent,
} from '@monster-oven/core';
import type { Mine } from './choose-repository.tsx';
import type { Problem } from './words.ts';

export type Answer<T> = { readonly value: T } | { readonly problem: Problem };

/** The window adds the secret: the page never holds it. */
async function ask<T>(path: string, body?: object): Promise<Answer<T>> {
  try {
    const sent = body && { method: 'POST', body: JSON.stringify(body) };
    const response = await fetch(path, sent);
    if (response.status === 204) return { value: undefined as T };
    const answer: unknown = await response.json();
    if (response.ok) return { value: answer as T };
    const { failure, refused } = answer as { failure?: Failure; refused?: Refused };
    if (failure) return { problem: failure };
    return { problem: { kind: refused ?? 'broken' } };
  } catch {
    return { problem: { kind: 'broken' } };
  }
}

export const askMine = () => ask<Mine>('/api/mine');

export const look = (id: number, base?: string) =>
  ask<Looked>('/api/look', { id, ...(base === undefined ? {} : { base }) });

export const confirm = (what: {
  readonly id: number;
  readonly seen: string;
  readonly choices: Choices;
}) => ask<undefined>('/api/confirm', what);

export const remove = (id: number) => ask<undefined>('/api/remove', { id });

/** What the repository has written to check itself. */
export const lookAtChecks = (id: number) => ask<OwnChecks>('/api/checks/look', { id });

export const confirmChecks = (id: number, names: readonly string[]) =>
  ask<undefined>('/api/checks/confirm', { id, names });

export const tryChecks = (id: number) => ask<undefined>('/api/checks/try', { id });

export const stopChecks = () => ask<undefined>('/api/checks/stop', {});

export type EnvironmentAct = 'look' | 'prepare' | 'sign-in';
export const toEnvironment = (act: EnvironmentAct) => ask<undefined>(`/api/environment/${act}`, {});

export const beginIdea = (what: {
  readonly id: string;
  readonly repository: number;
  readonly text: string;
}) => ask<undefined>('/api/idea/begin', what);

/** What the person does with an idea that has begun. */
export type IdeaAct =
  | { readonly act: 'answer'; readonly question: string; readonly text: string }
  | { readonly act: 'enough'; readonly question: string }
  | { readonly act: 'change'; readonly proposal: string; readonly text: string }
  | { readonly act: 'create'; readonly proposal: string; readonly notPrivate: boolean }
  | { readonly act: 'move'; readonly repository: number }
  | { readonly act: 'again' | 'throw-away' };
export const toIdea = (idea: string, { act, ...what }: IdeaAct) =>
  ask<undefined>(`/api/idea/${act}`, { idea, ...what });

export const keepUnsent = (idea: string, unsent: Unsent) =>
  ask<undefined>('/api/idea/keep', { idea, ...unsent });
export const keepNewIdea = (idea: NewIdea) => ask<undefined>('/api/idea/keep-new', idea);

export const readIssue = ({ repository, number }: IssueRef) =>
  ask<IssueToRead>('/api/issue/read', { repository, number });

const refOf = (one: IssueRef | null) => one && { repository: one.repository, number: one.number };

/** After no other is first. */
export const markIssue = (what: {
  readonly seen: string;
  readonly size: Size;
  readonly after: IssueRef | null;
  readonly allTheSame: boolean;
}) => ask<undefined>('/api/issue/mark', { ...what, after: refOf(what.after) });

export const moveIssue = (issue: IssueRef, after: IssueRef | null) =>
  ask<undefined>('/api/issue/move', { ...refOf(issue), after: refOf(after) });

export const issueToTriage = (issue: IssueRef) =>
  ask<undefined>('/api/issue/to-triage', { ...refOf(issue) });

/** `from` only when there is work already. */
export const beginRun = ({ repository, number }: IssueRef, from?: StartFrom) =>
  ask<undefined>('/api/run/begin', { repository, number, ...(from && { from }) });

/** What the person does with the issue that Claude does. */
export type RunAct =
  | { readonly act: 'answer'; readonly question: string; readonly text: string }
  | { readonly act: 'send'; readonly notPrivate: boolean; readonly account: string }
  | { readonly act: 'ask'; readonly text: string }
  | { readonly act: 'again'; readonly hint?: string }
  | { readonly act: 'back' | 'pause' | 'stop' | 'accept' | 'throw-away' };
export const toRun = (run: string, { act, ...what }: RunAct) =>
  ask<undefined>(`/api/run/${act}`, { run, ...what });

/** What the person is writing of a change. `at`: how many they had asked for before it. */
export const keepWritten = (run: string, what: { readonly at: number; readonly text: string }) =>
  ask<undefined>('/api/run/keep', { run, ...what });

/** What they are writing to help Claude, which has stopped. */
export const keepHint = (run: string, text: string) =>
  ask<undefined>('/api/run/hint', { run, text });

/** A pull request as GitHub has it now, to be read before the yes. */
export const lookAtPull = ({ repository, number }: IssueRef) =>
  ask<PullLook>('/api/pull/look', { repository, number });

/** The yes of the person, for that commit alone. */
export const mergePull = ({ repository, number }: IssueRef, press: Press) =>
  ask<undefined>('/api/pull/merge', { repository, number, ...press });

/** The press that has Claude solve its conflict. `account`: that the person saw. */
export const solvePull = ({ repository, number }: IssueRef, account: string) =>
  ask<undefined>('/api/pull/solve', { repository, number, account });

/** What it changed, with the lines. `since`: only for the last request. */
export const changesOf = (run: string, since = false) =>
  ask<readonly ChangedFile[]>('/api/run/changes', { run, since });

export const setJournalAside = () => ask<undefined>('/api/journal/set-aside', {});

export const retryJournal = () => ask<undefined>('/api/journal/retry', {});
