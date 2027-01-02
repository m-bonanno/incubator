import type { Files } from './made-up-objects.cjs';
import type { Reply } from './made-up-github.ts';

interface Issue {
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly state?: 'OPEN' | 'CLOSED';
}
export interface Remote {
  /** Who is signed in, when it is not `made-up-person`. */
  account?: string;
  /** Its files are too many for one answer. */
  isLarge?: boolean;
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
    /** Whether it goes together with its base. Without it nobody can read it alone. */
    conflict?: boolean;
  }[];
  /** It takes no commit that comes after two. */
  isLinear?: boolean;
  issue?: Issue;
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
