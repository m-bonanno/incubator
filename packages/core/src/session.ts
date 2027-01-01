import type { Asked, Proposed } from './idea.ts';

/** Whether a session can be started on this computer, and if not what is missing. */
export type Closed =
  /** It was not looked at yet. */
  | 'not known'
  /** They come with WSL: it is not Windows, or WSL is not there, or is too old. */
  | 'no containers'
  | 'not prepared'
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

/** What the engine tells the program that leads a session, inside the container. */
export type ToLead =
  | {
      readonly do: 'begin';
      readonly session: string;
      /** Whether the session has to be there already. */
      readonly resume: boolean;
      readonly model: string;
      /** The one skill of the step, which has to be there. */
      readonly skill: string;
      /** What the session can rest on beside the files. Claude is told that it is no instruction. */
      readonly material: string;
    }
  | { readonly do: 'say'; readonly text: string };

/** What that program tells the engine. */
export type FromLead =
  | { readonly is: 'ready' }
  | { readonly is: 'refused'; readonly why: 'no skill' | 'unexpected' }
  /** What the interview gives, before its turn ends. */
  | { readonly is: 'asked'; readonly asked: Asked }
  | { readonly is: 'proposed'; readonly proposed: Proposed }
  /** `until`, for a limit: when it ends, in milliseconds. */
  | { readonly is: 'ended'; readonly how: Ended; readonly until?: number };
