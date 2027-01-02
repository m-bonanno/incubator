import type { Failure } from '@monster-oven/core';
import type { ActKind, Did } from './acts.ts';
import * as calls from './calls.ts';
import { GhFailure, type Gh } from './gh.ts';
import type { Drafts } from './ideas.ts';
import { fields, id, list, oneOf, text } from './shapes.ts';

export interface Issue {
  readonly number: number;
  readonly title: string;
  readonly open: boolean;
  readonly url: string;
  readonly body: string;
}

interface Node {
  readonly number: number;
  readonly title: string;
  readonly state: string;
  readonly html_url: string;
  readonly body: string | null;
  readonly pull_request?: object;
}

const isNode = (value: unknown): value is Node => {
  const { number, title, state, html_url: url } = (value ?? {}) as Partial<Node>;
  return fields({ number: id, title: text, state: oneOf('open', 'closed'), url: text })({
    ...{ number, title, state, url },
  });
};

function issuesOf(status: number, body: unknown): readonly Issue[] {
  if (status === 404) throw new GhFailure('not found');
  if (status !== 200 || !list(isNode)(body)) throw new GhFailure('unexpected');
  return (body as readonly Node[])
    .filter((one) => one.pull_request === undefined)
    .map(({ number, title, state, html_url: url, body: words }) => ({
      ...{ number, title, url, open: state === 'open', body: words ?? '' },
    }));
}

export async function newestIssues(gh: Gh, repository: number): Promise<readonly Issue[]> {
  const { status, body } = await gh.ask(calls.newestIssues(repository));
  return issuesOf(status, body);
}

/** What an issue of an idea is, when it goes to GitHub. */
export interface ToCreate {
  readonly title: string;
  readonly body: string;
  /** A fingerprint of what the person read, as their yes has it. */
  readonly text: string;
  /** When the person said yes, in milliseconds. */
  readonly since: number;
  /** Whether it is still to be created. Its repository can have been taken off meanwhile. */
  readonly isWanted: boolean | 'unreachable';
}

interface Input {
  readonly repository: number;
  /** Our own id for the issue, before it has a number. */
  readonly draft: string;
}

export const CREATE_ISSUE = 'create issue';

/** GitHub cannot be told "the same request as before": so the issue itself says which one it is. */
const markOf = (draft: string) => `<!-- monster-oven: ${draft} -->`;

/** The clocks of the computer and of GitHub can disagree. */
const MARGIN_MS = 60 * 60_000;
/** With these GitHub did not get the request, or did not take it. */
export const NOT_DONE: ReadonlySet<Failure['kind']> = new Set([
  ...(['missing', 'signed out', 'refused', 'bad configuration', 'limit', 'not found'] as const),
]);

/** An issue on GitHub, as an act of the journal. It follows the person's yes to that one issue. */
export function issueKind(options: { readonly gh: Gh; readonly drafts: Drafts }): ActKind<Input> {
  const { gh, drafts } = options;

  async function find(repository: number, draft: string): Promise<number | undefined> {
    const since = (drafts.of(draft)?.since ?? MARGIN_MS) - MARGIN_MS;
    const { status, body } = await gh.ask(calls.issuesSince(repository, since));
    return issuesOf(status, body).find((one) => one.body.includes(markOf(draft)))?.number;
  }

  function failed(draft: string, failure: Failure | 'not created') {
    drafts.failures.set(draft, failure);
    return { outcome: 'failed', reason: 'refused' } as const;
  }

  async function create({ repository, draft }: Input): Promise<Did> {
    try {
      // Also before the first try: a journal that was set aside has lost what was done.
      const there = await find(repository, draft);
      if (there !== undefined) return { outcome: 'done', found: { issue: there } };
    } catch (error) {
      if (error instanceof GhFailure) return failed(draft, failureOf(error));
      throw error;
    }
    // Asked only now: GitHub can have taken long to answer.
    const what = drafts.of(draft);
    if (what?.isWanted !== true) return failed(draft, 'not created');
    const body = `${what.body}\n\n${markOf(draft)}\n`;
    try {
      const answer = await gh.ask(calls.createIssue(repository, what.title, body));
      const { number } = (answer.body ?? {}) as { number?: unknown };
      if (answer.status === 201 && id(number)) {
        return { outcome: 'done', found: { issue: number } };
      }
      return answer.status >= 400 && answer.status < 500 ? failed(draft, 'not created') : 'unclear';
    } catch (error) {
      return error instanceof GhFailure && NOT_DONE.has(error.kind)
        ? failed(draft, failureOf(error))
        : 'unclear';
    }
  }

  return {
    name: CREATE_ISSUE,
    after: CREATE_ISSUE,
    on: ({ repository, draft }) => ({ repository, what: 'task', id: draft }),
    inputOf: ({ on }) => ({ repository: on.repository, draft: String(on.id) }),
    stillMeant({ on, text: read }) {
      const what = drafts.of(String(on.id));
      const isMeant = what !== undefined && what.text === read && what.isWanted;
      return Promise.resolve(isMeant === false ? 'never' : isMeant);
    },

    async do(input) {
      drafts.underWay.set(input.draft, performance.now());
      try {
        return await create(input);
      } finally {
        drafts.underWay.delete(input.draft);
      }
    },

    async ask({ on }) {
      const draft = String(on.id);
      try {
        const issue = await find(on.repository, draft);
        drafts.unanswered.delete(draft);
        return issue === undefined ? { happened: false } : { happened: true, found: { issue } };
      } catch (error) {
        if (error instanceof GhFailure) drafts.unanswered.set(draft, failureOf(error));
        throw error;
      }
    },
  };
}

export const failureOf = ({ kind, until }: GhFailure): Failure => ({
  kind,
  ...(until === undefined ? {} : { until }),
});
