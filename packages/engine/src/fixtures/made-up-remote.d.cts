import type { Files } from './made-up-objects.cjs';
import type { Reply } from './made-up-github.ts';

interface Issue {
  readonly number: number;
  readonly title: string;
  readonly body: string;
}
export interface Remote {
  readonly id: number;
  readonly nodeId: string;
  /** The last commit of each branch. */
  readonly refs: Record<string, string>;
  readonly commits: Record<
    string,
    {
      readonly parents: readonly string[];
      readonly files: Record<string, { readonly mode: string; readonly sha: string }>;
      readonly message?: { readonly headline: string };
    }
  >;
  readonly pulls: {
    readonly number: number;
    readonly title: string;
    readonly body: string;
    readonly head: string;
    readonly base: string;
    state: 'open' | 'closed';
  }[];
  readonly issue?: Issue;
}
export function remoteWith(what: {
  readonly id: number;
  readonly files: Files;
  readonly issue?: Issue;
}): Remote;
export function answerOf(
  state: Remote,
  args: readonly string[],
  input: string | undefined,
): Reply | undefined;
