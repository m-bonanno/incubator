import { randomUUID } from 'node:crypto';
import {
  isSameIssue,
  placed,
  sizeOf,
  type IssueRef,
  type IssueToRead,
  type Size,
  type State,
} from '@monster-oven/core';
import { MOST_NEXT } from './calls.ts';
import type { Gh } from './gh.ts';
import type { Journal } from './journal.ts';
import { NO_ORDER, type KeptNext, type KeptOrder } from './next-file.ts';
import { readIssue, type ReadIssue } from './read-issue.ts';
import type { Ids } from './read-profile.ts';
import { Refusal } from './repositories.ts';
import type { WholeFile } from './whole-file.ts';

/** How an issue is on GitHub now. `gone`: closed, deleted or moved to another repository. */
export type ToldIssue =
  | { readonly nodeId: string; readonly is: 'gone' }
  | {
      readonly nodeId: string;
      readonly is: 'open';
      readonly title: string;
      readonly body: string;
      /** The open pull requests that close it. */
      readonly closedBy?: readonly number[];
    };

/** What the reads of GitHub do for the issues that wait. */
export interface Watch {
  /** To be called before the read: what it tells is then not older than what the person read. */
  readonly ask: (repository: number) => {
    readonly ids: readonly string[];
    readonly told: (issues: readonly ToldIssue[]) => void;
  };
  /** The repositories that there are: what was marked in any other is forgotten. */
  readonly only: (repositories: readonly number[]) => Promise<void>;
}

export interface Next extends Watch {
  readonly state: () => Pick<State, 'next' | 'changedIssues' | 'unreadableNext'>;
  readonly read: (repository: Ids, number: number) => Promise<IssueToRead>;
  /** Marks what was read, or changes the size and the place of one that is marked. */
  readonly mark: (what: {
    readonly seen: string;
    readonly size: Size;
    readonly after: IssueRef | null;
    /** They know that an open pull request closes it. */
    readonly allTheSame?: boolean;
  }) => Promise<void>;
  readonly move: (what: IssueRef & { readonly after: IssueRef | null }) => Promise<void>;
  readonly toTriage: (what: IssueRef) => Promise<void>;
  /** One that is there, once GitHub has said that its text is still the one that was read. */
  readonly toStart: (repository: Ids, number: number) => Promise<KeptNext>;
  /** With the text that the person read. */
  readonly marked: (what: IssueRef) => KeptNext | undefined;
  /** GitHub has another text than the one that the person read. */
  readonly hasChanged: (what: IssueRef) => boolean;
}

/** What the person was given to read. */
interface Seen {
  readonly repository: number;
  readonly issue: ReadIssue;
  readonly turn: number;
}

/** Those that the person did not know of when they chose it. */
const othersThan = ({ despite = [] }: Pick<KeptNext, 'despite'>, pulls: readonly number[] = []) =>
  pulls.filter((one) => !despite.includes(one));

/** More than a person can have open. */
const MOST_SEEN = 50;

export async function createNext(options: {
  readonly gh: Gh;
  readonly file: WholeFile<KeptOrder>;
  readonly journal: Pick<Journal, 'state'>;
  /** Claude is at work on it: its text is followed here, also when it has a pull request. */
  readonly isInWork: (issue: IssueRef) => boolean;
}): Promise<Next> {
  const { gh, file, journal, isInWork } = options;
  const first = await file.read();
  const unreadable = first.readable ? undefined : first.path;
  let kept = first.readable ? first.content : NO_ORDER;
  let listed: ReadonlySet<number> = new Set();
  const seen = new Map<string, Seen>();
  /** Each read of GitHub has its place among all of them. */
  let turns = 0;
  /** The read that the person marked, for each issue. */
  const markedAt = new Map<string, number>();

  let last: Promise<unknown> = Promise.resolve();
  function inTurn(act: () => Promise<void>): Promise<void> {
    const done = last.then(act);
    last = done.catch(() => undefined);
    return done;
  }

  const write = (next: KeptOrder) =>
    file.write(next).catch((error: unknown) => {
      const { code = 'no code' } = error as NodeJS.ErrnoException;
      console.error(`What comes next was not written: ${code}`);
      throw new Refusal('not saved');
    });

  /** What the person chooses. It is not taken until it is on the disk. */
  const choose = (change: (now: KeptOrder) => KeptOrder) =>
    inTurn(async () => {
      if (unreadable !== undefined) throw new Refusal('unreadable next');
      // It is a yes of theirs, like those that the journal will have.
      if (journal.state() !== 'usable') throw new Refusal('no journal');
      const next = change(kept);
      await write(next);
      kept = next;
    });

  /** What GitHub says holds, also when the disk refuses it: the next start reads it again. */
  const note = (change: (now: KeptOrder) => KeptOrder) =>
    inTurn(async () => {
      const next = change(kept);
      if (JSON.stringify(next) === JSON.stringify(kept)) return;
      kept = next;
      // The file is another engine's for now: what is known here goes with the next choice.
      if (journal.state() === 'led elsewhere') return;
      await write(next).catch(() => undefined);
    });

  function follow(turn: number, issues: readonly ToldIssue[]): Promise<void> {
    const now = new Map(issues.map((issue) => [issue.nodeId, issue]));
    return note(({ next, changed, ...rest }) => {
      const of = (nodeId: string) =>
        turn > (markedAt.get(nodeId) ?? 0) ? now.get(nodeId) : undefined;
      const isThere = ({ nodeId }: { readonly nodeId: string }) => of(nodeId)?.is !== 'gone';
      const otherOf = (one: KeptOrder['next'][number]) => {
        const told = of(one.nodeId);
        const isSame = told?.is !== 'open' || (told.title === one.title && told.body === one.body);
        return isSame ? undefined : told;
      };
      const hasPull = (one: KeptNext) => {
        const told = of(one.nodeId);
        return told?.is === 'open' && !isInWork(one) && othersThan(one, told.closedBy).length > 0;
      };
      const titled = (one: KeptOrder['changed'][number]) => {
        const told = of(one.nodeId);
        return told?.is === 'open' ? { ...one, title: told.title } : one;
      };
      const open = next.filter(isThere);
      const others = open.flatMap((one) => {
        const { repository, number, nodeId, url, size } = one;
        const other = otherOf(one);
        return other ? [{ repository, number, nodeId, title: other.title, url, size }] : [];
      });
      return {
        ...rest,
        next: open.filter((one) => !otherOf(one) && !hasPull(one)),
        changed: [...changed.filter(isThere).map(titled), ...others],
      };
    });
  }

  async function read(ids: Ids, number: number): Promise<IssueToRead> {
    turns += 1;
    const turn = turns;
    const issue = await readIssue(gh, ids, number);
    if (!issue) {
      const known = [...kept.next, ...kept.changed].find((one) =>
        isSameIssue(one, { repository: ids.id, number }),
      );
      if (known) await follow(turn, [{ nodeId: known.nodeId, is: 'gone' }]);
      throw new Refusal('not open');
    }
    await follow(turn, [{ ...issue, is: 'open' }]);
    const key = randomUUID();
    seen.set(key, { repository: ids.id, issue, turn });
    const [oldest] = seen.keys();
    if (seen.size > MOST_SEEN && oldest !== undefined) seen.delete(oldest);
    const { title, body, url, mine, author, closedBy } = issue;
    return {
      ...{ repository: ids.id, number, title, body, url, mine, seen: key },
      ...(author === undefined ? {} : { author }),
      ...(closedBy && { closedBy }),
    };
  }

  const marked = (what: IssueRef) => kept.next.find((one) => isSameIssue(one, what));
  const hasChanged = (what: IssueRef) => kept.changed.some((one) => isSameIssue(one, what));

  return {
    state: () => ({
      next: kept.next.map(({ repository, number, title, url, size }) => ({
        ...{ repository, number, title, url, size },
      })),
      // Never lower than what the person chose, also when it is not known any more.
      changedIssues: kept.changed.map(({ repository, number, title, url, size = 'full' }) => ({
        ...{ repository, number, title, url, size },
      })),
      ...(unreadable === undefined ? {} : { unreadableNext: unreadable }),
    }),

    ask(repository) {
      turns += 1;
      const turn = turns;
      const own = [...kept.next, ...kept.changed].filter((one) => one.repository === repository);
      return {
        ids: own.map(({ nodeId }) => nodeId),
        told: (issues) => void follow(turn, issues),
      };
    },

    only(repositories) {
      listed = new Set(repositories);
      const isListed = ({ repository }: IssueRef) => listed.has(repository);
      return note(({ next, changed, ...rest }) => ({
        ...rest,
        next: next.filter(isListed),
        changed: changed.filter(isListed),
      }));
    },

    read,

    mark: ({ seen: key, size, after, allTheSame = false }) =>
      choose(({ next, changed, ...rest }) => {
        const told = seen.get(key);
        if (!told) throw new Refusal('read again');
        const { repository, issue, turn } = told;
        if (!listed.has(repository)) throw new Refusal('not listed');
        const { nodeId, number, title, url, body, mine, closedBy } = issue;
        const before = next.find((other) => isSameIssue(other, { repository, number }));
        if (!allTheSame && othersThan(before ?? {}, closedBy).length > 0) {
          throw new Refusal('has pull');
        }
        const one = {
          ...{ repository, number, nodeId, title, url, body, mine },
          size: sizeOf(size, mine),
          ...(closedBy && { despite: closedBy }),
        };
        const others = [...next, ...changed].filter(
          (other) => other.repository === repository && !isSameIssue(other, one),
        );
        if (others.length >= MOST_NEXT) throw new Refusal('too many');
        const order = placed(next, one, after);
        if (!order) throw new Refusal('other order');
        markedAt.set(nodeId, turn);
        return { ...rest, next: order, changed: changed.filter((was) => !isSameIssue(was, one)) };
      }),

    move: ({ after, ...what }) =>
      choose((now) => {
        const one = now.next.find((other) => isSameIssue(other, what));
        const next = one && placed(now.next, one, after);
        if (!next) throw new Refusal('other order');
        return { ...now, next };
      }),

    async toStart(ids, number) {
      const { closedBy } = await read(ids, number);
      const what = { repository: ids.id, number };
      const one = marked(what);
      if (!one) throw new Refusal(closedBy && !hasChanged(what) ? 'has pull' : 'text changed');
      return one;
    },

    marked,
    hasChanged,

    toTriage: (what) =>
      choose((now) => ({ ...now, next: now.next.filter((one) => !isSameIssue(one, what)) })),
  };
}
