import type { TrialTrouble } from '@monster-oven/core';
import * as calls from './calls.ts';
import { GhFailure, type Gh } from './gh.ts';
import { failureOf } from './issues.ts';
import { isSha } from './shapes.ts';
import type { Held, TrialBox } from './trial-box.ts';

/** Why the files of a repository are not in their container. */
export class Trouble extends Error {
  readonly trouble: TrialTrouble;

  constructor(trouble: TrialTrouble) {
    super(trouble.why);
    this.trouble = trouble;
  }
}

export interface Copying {
  readonly gh: Pick<Gh, 'ask' | 'fetch'>;
  readonly box: Pick<TrialBox, 'copy'>;
  readonly id: string;
  readonly repository: number;
  readonly signal: AbortSignal;
}

/** What GitHub does not give is a trouble as the others. */
export async function ofGitHub<T>(ask: () => Promise<T>): Promise<T> {
  try {
    return await ask();
  } catch (error) {
    if (!(error instanceof GhFailure)) throw error;
    throw new Trouble({ why: 'github', failure: failureOf(error) });
  }
}

/** Puts the files of the last commit of a base in their own container: the base can move meanwhile. */
export async function copyBase({
  base,
  onCommit,
  ...copying
}: Copying & {
  readonly base: string;
  readonly onCommit: (commit: string) => void;
}): Promise<Held> {
  const { gh, repository } = copying;
  const commit = await ofGitHub(async () => {
    const { status, body } = await gh.ask(calls.branch(repository, base));
    if (status === 404) throw new Trouble({ why: 'no branch' });
    const { sha } = (body as { commit?: { sha?: unknown } }).commit ?? {};
    if (!isSha(sha)) throw new GhFailure('unexpected');
    return sha as string;
  });
  onCommit(commit);
  return copyCommit(copying, commit);
}

export async function copyCommit(
  { gh, box, id, repository, signal }: Copying,
  commit: string,
): Promise<Held> {
  const archive = await ofGitHub(() => gh.fetch(calls.files(repository, commit), signal));
  if (archive === 'too large') throw new Trouble({ why: 'too large' });
  const copied = await box.copy(id, archive, signal);
  if (copied === 'copied') return { is: 'green', printed: '' };
  if (copied === 'stopped') return { is: 'stopped', printed: '' };
  throw new Trouble({ why: copied });
}
