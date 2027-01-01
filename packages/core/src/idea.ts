import type { Failure } from './failure.ts';
import type { PrivateFound } from './private-data.ts';
import type { Ended } from './session.ts';

export interface Option {
  readonly label: string;
  readonly description: string;
}

/** A question of the interview. The first option is the one that Claude recommends. */
export interface Asked {
  /** A short name for the idea. */
  readonly title: string;
  readonly question: string;
  /** Why the first option is recommended. */
  readonly why: string;
  readonly options: readonly Option[];
}

export interface DraftIssue {
  readonly title: string;
  /** `#{1}` is the first issue of the same idea: it has no number yet. */
  readonly body: string;
  /** The places, from 1, of the issues that it comes after. They are all before it. */
  readonly after: readonly number[];
}

/** How the interview ends. */
export interface Proposed {
  readonly title: string;
  readonly issues: readonly DraftIssue[];
  /** Issues of the repository that cover the idea already, or a part of it. */
  readonly existing: readonly { readonly number: number; readonly why: string }[];
  /** Why there is nothing to create, when there is not. */
  readonly none: string;
}

export interface IdeaQuestion extends Asked {
  readonly id: string;
}

export interface IdeaIssue extends DraftIssue {
  readonly id: string;
  readonly created?: { readonly number: number; readonly url: string };
}

export interface Covering {
  readonly number: number;
  readonly title: string;
  readonly url: string;
  readonly open: boolean;
  readonly why: string;
}

export interface Proposal {
  readonly id: string;
  readonly issues: readonly IdeaIssue[];
  readonly existing: readonly Covering[];
  readonly none: string;
}

export interface Decided {
  readonly question: string;
  readonly answer: string;
}

/** Why an idea does not go on by itself. */
export type IdeaTrouble =
  | {
      readonly why:
        | Exclude<Ended, 'done' | 'stopped'>
        | 'no skill'
        | 'not ready'
        | 'not written'
        | 'not filled'
        | 'too large'
        /** Claude ended twice with neither a question nor the issues. */
        | 'no question'
        /** GitHub answered that it does not create an issue. */
        | 'not created'
        | 'not listed';
      /** For a limit: when it ends, in milliseconds. */
      readonly until?: number;
    }
  /** GitHub was not reached. */
  | { readonly why: 'github'; readonly failure: Failure };

export type IdeaNow =
  /** Claude is at work on it, or it waits for the place of another session. */
  | { readonly is: 'working'; readonly waits: boolean; readonly first: boolean }
  /** Something is owed to Claude, and `trouble` says why it was not done. */
  | { readonly is: 'held' }
  | { readonly is: 'question'; readonly question: IdeaQuestion }
  | {
      readonly is: 'to read';
      readonly proposal: Proposal;
      /** In each issue, by its id. */
      readonly found: Readonly<Record<string, readonly PrivateFound[]>>;
    }
  | { readonly is: 'creating' | 'created'; readonly proposal: Proposal };

export interface IdeaState {
  readonly id: string;
  /** GitHub's number of the repository. */
  readonly repository: number;
  readonly text: string;
  /** Not there before the first question. */
  readonly title?: string;
  readonly decided: readonly Decided[];
  readonly now: IdeaNow;
  readonly trouble?: IdeaTrouble;
}

/** More than anybody writes by hand in one go. */
export const LONGEST_TEXT = 10_000;

/** The text as it goes to GitHub. `all` are the issues of the same idea, in their order. */
export function bodyOf(
  { body, after }: DraftIssue,
  all: readonly Pick<IdeaIssue, 'title' | 'created'>[],
): string {
  const nameOf = (place: number) => {
    const one = all[place - 1];
    return one && (one.created ? `#${String(one.created.number)}` : `«${one.title}»`);
  };
  const named = new Set<number>();
  const text = body.replaceAll(/#\{(\d{1,3})\}/g, (whole, place: string) => {
    named.add(Number(place));
    return nameOf(Number(place)) ?? whole;
  });
  const missing = after.filter((place) => !named.has(place)).map(nameOf);
  return missing.length === 0 ? text : `${text}\n\nAfter ${missing.join(', ')}.`;
}
