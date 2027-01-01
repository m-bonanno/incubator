import type { TrialTrouble } from '@monster-oven/core';
import * as calls from './calls.ts';
import { GhFailure, type Gh } from './gh.ts';
import { failureOf } from './issues.ts';
import type { Held, TrialBox } from './trial-box.ts';

/** Why the files of a repository are not in their container. */
export class Trouble extends Error {
  readonly trouble: TrialTrouble;

  constructor(trouble: TrialTrouble) {
    super(trouble.why);
    this.trouble = trouble;
  }
}

/** Puts the files of the last commit of a base in their own container: the base can move meanwhile. */
export async function copyBase({
  gh,
  box,
  id,
  repository,
  base,
  signal,
  onCommit,
}: {
  readonly gh: Pick<Gh, 'ask' | 'fetch'>;
  readonly box: Pick<TrialBox, 'copy'>;
  readonly id: string;
  readonly repository: number;
  readonly base: string;
  readonly signal: AbortSignal;
  readonly onCommit: (commit: string) => void;
}): Promise<Held> {
  let archive: Buffer | 'too large';
  try {
    const { status, body } = await gh.ask(calls.branch(repository, base));
    if (status === 404) throw new Trouble({ why: 'no branch' });
    const { sha } = (body as { commit?: { sha?: unknown } }).commit ?? {};
    if (typeof sha !== 'string' || !/^[0-9a-f]{40,64}$/.test(sha)) {
      throw new GhFailure('unexpected');
    }
    onCommit(sha);
    archive = await gh.fetch(calls.files(repository, sha), signal);
  } catch (error) {
    if (!(error instanceof GhFailure)) throw error;
    throw new Trouble({ why: 'github', failure: failureOf(error) });
  }
  if (archive === 'too large') throw new Trouble({ why: 'too large' });
  const copied = await box.copy(id, archive, signal);
  if (copied === 'copied') return { is: 'green', printed: '' };
  if (copied === 'stopped') return { is: 'stopped', printed: '' };
  throw new Trouble({ why: copied });
}
