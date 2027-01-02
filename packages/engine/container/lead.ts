import type { Ended, FromLead, ToLead } from '@monster-oven/core';
import { spokenIn } from './language.ts';

/** What is read of the messages of the Agent SDK. */
export interface Message {
  readonly type: string;
  readonly error?: string;
  readonly is_error?: boolean;
  readonly terminal_reason?: string;
  readonly startup_failure_reason?: string;
  readonly rate_limit_info?: {
    readonly status: string;
    /** In seconds. */
    readonly resetsAt?: number;
    readonly isUsingOverage?: boolean;
    readonly overageInUse?: boolean;
  };
}

export interface Run extends AsyncIterable<Message> {
  supportedCommands(): Promise<readonly { readonly name: string }[]>;
  interrupt(): Promise<unknown>;
}

export interface Said {
  readonly type: 'user';
  readonly message: { readonly role: 'user'; readonly content: string };
  readonly parent_tool_use_id: null;
}

type Begin = Extract<ToLead, { do: 'begin' }>;

const PROBLEMS: Readonly<Record<string, Ended>> = {
  authentication_failed: 'signed out',
  oauth_org_not_allowed: 'signed out',
  rate_limit: 'limit',
  billing_error: 'limit',
  model_not_found: 'no model',
  server_error: 'unreachable',
  overloaded: 'unreachable',
};

/** Leads one session of Claude Code, as the engine says on its lines. */
export function createLead(options: {
  readonly start: (begin: Begin, said: AsyncIterable<Said>) => Run;
  readonly tell: (what: FromLead) => void;
}): { readonly hear: (what: ToLead) => void } {
  const { start, tell } = options;
  const waiting: string[] = [];
  let wake: () => void = () => undefined;
  let run: Run | undefined;

  async function* said(): AsyncGenerator<Said> {
    for (;;) {
      for (const content of waiting.splice(0)) {
        yield { type: 'user', message: { role: 'user', content }, parent_tool_use_id: null };
      }
      await new Promise<void>((resolve) => (wake = resolve));
    }
  }

  async function follow(one: Run): Promise<void> {
    let problem: Ended | undefined;
    let until: number | undefined;
    for await (const message of one) {
      if (message.type === 'assistant' && message.error !== undefined) {
        problem ??= PROBLEMS[message.error] ?? 'unexpected';
      }
      const limit = message.type === 'rate_limit_event' ? message.rate_limit_info : undefined;
      if (limit) {
        // What is paid beside the plan is never used, also by who has turned it on.
        const isPaid = limit.isUsingOverage === true || limit.overageInUse === true;
        if (isPaid) void one.interrupt().catch(() => undefined);
        if (isPaid || limit.status === 'rejected') {
          problem = 'limit';
          until = limit.resetsAt === undefined ? undefined : limit.resetsAt * 1000;
        }
      }
      if (message.type !== 'result') continue;
      const how = problem ?? outcomeOf(message);
      tell({ is: 'ended', how, ...(how === 'limit' && until !== undefined ? { until } : {}) });
      problem = undefined;
      until = undefined;
    }
  }

  async function begin(what: Begin): Promise<void> {
    run = start(what, said());
    // Before the first message it can end only with an error.
    const ended = follow(run).then(
      () => false as const,
      () => false as const,
    );
    const commands = run.supportedCommands().then((all) => all.map(({ name }) => name));
    const names = await Promise.race([commands.catch(() => false as const), ended]);
    if (names === false) tell({ is: 'refused', why: 'unexpected' });
    // Claude Code does not refuse a command that it does not know: it works on without the skill.
    else if (!names.includes(what.skill)) tell({ is: 'refused', why: 'no skill' });
    else {
      tell({ is: 'ready' });
      await ended;
      tell({ is: 'ended', how: 'unexpected' });
    }
  }

  return {
    hear(what) {
      if (what.do === 'say') {
        const { text, language } = what;
        waiting.push(language ? spokenIn(text, language) : text);
        wake();
      } else if (!run) void begin(what);
    },
  };
}

function outcomeOf(message: Message): Ended {
  // `subtype` alone is not enough: a sign-out, a missing model and no network all say "success".
  const { is_error: isError, terminal_reason: reason, startup_failure_reason: startup } = message;
  if (startup === 'resume_target_not_found') return 'no session';
  if (reason?.startsWith('aborted') === true) return 'stopped';
  if (reason === 'max_turns') return 'too long';
  return isError === false && (reason === undefined || reason === 'completed')
    ? 'done'
    : 'unexpected';
}
