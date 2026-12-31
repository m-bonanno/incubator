import type { Choices, Facts, Profile, Release } from './profile.ts';

export interface RepositoryState {
  readonly id: number;
  readonly name: string;
  readonly profile: Profile;
}

/** What the page shows. */
export interface State {
  readonly repositories: readonly RepositoryState[];
  /** The path of the file of the profiles, when it cannot be read: then nothing is known of them. */
  readonly unreadable?: string;
}

/** What GitHub says of a repository now, to be confirmed as it was seen. */
export interface Looked {
  /** What the person confirms: the engine keeps the facts that it told under this name. */
  readonly seen: string;
  readonly id: number;
  readonly name: string;
  readonly facts: Facts;
  /** The base that was asked for has a new name, and the facts are those of the new one. */
  readonly renamed?: { readonly from: string; readonly to: string };
  readonly supposed: { readonly base: string; readonly release?: Release };
  /** The names of the checks that the person can add. */
  readonly offered: readonly string[];
  /** The names of the Apps that were seen, by their number. */
  readonly apps: Readonly<Record<number, string>>;
  readonly branches: readonly string[];
  /** For a repository that was added already. */
  readonly choices?: Choices;
}

/** Why the engine did not do what it was asked. */
export type Refused = 'not listed' | 'look again' | 'unreadable' | 'not written';
