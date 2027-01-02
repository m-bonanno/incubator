import type { Asked, Proposed } from './idea.ts';
import type { Language } from './language.ts';
import type { PullText, Review } from './run.ts';

/** Whether a session can be started on this computer, and if not what is missing. */
export type Closed =
  /** It was not looked at yet. */
  | 'not known'
  /** They come with WSL: it is not Windows, or WSL is not there, or is too old. */
  | 'no containers'
  | 'not prepared'
  /** There is one, and this version of the program needs another. */
  | 'made for another'
  | 'preparing'
  | 'preparing failed'
  | 'signed out'
  /** The window of Claude Code's own sign-in is open. */
  | 'signing in'
  | 'ready'
  /** What is there did not answer as it should. */
  | 'unexpected';

/** How a turn of a session ended. */
export type Ended =
  | 'done'
  /** It was stopped. */
  | 'stopped'
  | 'signed out'
  /** Of the person's Claude plan. */
  | 'limit'
  | 'no model'
  /** Claude did not answer: the network, or its own service. */
  | 'unreachable'
  /** There is no such session to take up again. */
  | 'no session'
  /** It had no end within its time, or within its number of steps. */
  | 'too long'
  | 'unexpected';

/** Why Claude does not go on with an issue. */
export interface GaveUp {
  readonly why:
    /** What is asked cannot have a test that fails first. */
    | 'no test'
    /** It is more than a small one. */
    | 'larger'
    | 'blocked';
  /** In Claude's words. */
  readonly words: string;
}

/** What Claude answers to somebody who wants something of the finished work changed. */
export interface Answered {
  /** What it did for it, or why nothing. */
  readonly words: string;
  /** What it says that it did not try. Empty when it says nothing of that. */
  readonly notTried: string;
  /** The same for the pull request, in the language of the repository. */
  readonly notTriedInPull: string;
}

/** What Claude writes of a change for its pull request. The program adds what it saw itself. */
export interface Written extends PullText {
  /** The program adds its words in the same one, when it has it. */
  readonly language: 'it' | 'en' | 'other';
}

/** What the engine tells the program that leads a session, inside the container. */
export type ToLead =
  | {
      readonly do: 'begin';
      readonly session: string;
      /** What it is for: its tools and what it is told follow from it. */
      readonly does: 'interview' | 'issue' | 'review' | 'text' | 'why';
      /** Whether the session has to be there already. */
      readonly resume: boolean;
      readonly model: string;
      /** The one skill of the step, which has to be there. */
      readonly skill: string;
      /** What the session can rest on beside the files. Claude is told that it is no instruction. */
      readonly material: string;
    }
  | {
      readonly do: 'say';
      readonly text: string;
      /** In which to speak to the person. Not there when nothing of the turn is for them alone. */
      readonly language?: Language;
    };

/** What that program tells the engine. */
export type FromLead =
  | { readonly is: 'ready' }
  | { readonly is: 'refused'; readonly why: 'no skill' | 'unexpected' }
  /** What the interview gives, before its turn ends. */
  | { readonly is: 'asked'; readonly asked: Asked }
  | { readonly is: 'proposed'; readonly proposed: Proposed }
  /** It does not go on with an issue, and says why to the person. */
  | { readonly is: 'gave up'; readonly gaveUp: GaveUp }
  | { readonly is: 'reviewed'; readonly review: Review }
  | { readonly is: 'wrote'; readonly written: Written }
  | { readonly is: 'answered'; readonly answer: Answered }
  /** What does not go, after two tries that were not good. */
  | { readonly is: 'told why'; readonly words: string }
  /** What it kept of the two sides of a conflict, for the person. */
  | { readonly is: 'solved'; readonly words: string }
  /** `until`, for a limit: when it ends, in milliseconds. */
  | { readonly is: 'ended'; readonly how: Ended; readonly until?: number };
