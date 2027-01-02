import { isProtected, type RunTrouble } from '@monster-oven/core';
import { copyCommit, ofGitHub, type Copying } from './base-copy.ts';
import * as calls from './calls.ts';
import { GhFailure, type Gh } from './gh.ts';
import { proven } from './outgoing.ts';
import { changedBy, isNotPlain, type CommitFile } from './sending.ts';
import { isSha } from './shapes.ts';
import type { Held, IssueBox } from './trial-box.ts';

/** What is in a branch, and in the commit of its base from which it began. */
export interface Branched {
  readonly commit: string;
  /** Git's names for the files of that commit, and for those of the branch. */
  readonly copied: string;
  readonly tree: string;
}

/**
 * Copies both, and keeps those of the base as the files that came. What the archives of GitHub leave
 * out would be undone by a commit that is made from them, so the files that change have to be those
 * that GitHub says.
 */
export async function copyBranch({
  base,
  head,
  box,
  ...others
}: Omit<Copying, 'box'> & {
  readonly box: Pick<IssueBox, 'copy' | 'keep' | 'outgoing'>;
  readonly base: string;
  /** The last commit of the branch. */
  readonly head: string;
}): Promise<Held | Branched | { readonly trouble: RunTrouble }> {
  const { gh, id, repository } = others;
  const begun = await ofGitHub(() => readBegun(gh, { repository, base, head }));
  if (begun === 'no conflict') return { trouble: { why: begun } };
  const { commit, files } = begun;
  if (files.length >= calls.MOST_FILES) return { trouble: { why: 'change too large' } };
  const last = await copyCommit({ ...others, box }, head);
  if (last.is !== 'green') return last;
  const tree = await box.keep(id);
  const first = await copyCommit({ ...others, box }, commit);
  if (first.is !== 'green') return first;
  const copied = await box.keep(id);

  const there = changedBy(files);
  const told = await box.outgoing(id, tree);
  const out = proven(told, tree);
  const here = new Map(out.map(({ path, after }) => [path, after?.blob]));
  // Here and not at the end of the work: every file goes to GitHub as a plain one.
  const odd = out.filter(isNotPlain);
  if (odd.length > 0) {
    return { trouble: { why: 'cannot send', of: 'mode', files: odd.map(({ path }) => path) } };
  }
  // In a conflict git keeps one side of such a file, with no mark, and nobody would see the other go.
  const unfit = out.filter((one) => isProtected(one) || one.after?.bytes.includes(0));
  if (unfit.length > 0) {
    return { trouble: { why: 'cannot send', of: 'unfit', files: unfit.map(({ path }) => path) } };
  }
  const other = [...new Set([...there.keys(), ...here.keys()])].filter(
    (path) => there.has(path) !== here.has(path) || there.get(path) !== here.get(path),
  );
  return other.length > 0
    ? { trouble: { why: 'cannot send', of: 'rewritten', files: other } }
    : { commit, copied, tree };
}

interface Compared {
  readonly status?: unknown;
  readonly merge_base_commit?: { readonly sha?: unknown } | null;
  readonly files?: readonly CommitFile[];
}

async function readBegun(
  gh: Pick<Gh, 'ask'>,
  { repository, base, head }: Record<'base' | 'head', string> & { readonly repository: number },
): Promise<{ readonly commit: string; readonly files: readonly CommitFile[] } | 'no conflict'> {
  const { status, body } = await gh.ask(calls.begun(repository, base, head));
  if (status === 404) throw new GhFailure('not found');
  const { status: is, merge_base_commit: from, files } = (body ?? {}) as Compared;
  // All of the base is in it.
  if (is === 'ahead' || is === 'identical') return 'no conflict';
  if (status !== 200 || !isSha(from?.sha) || !files) throw new GhFailure('unexpected');
  return { commit: from?.sha as string, files };
}
