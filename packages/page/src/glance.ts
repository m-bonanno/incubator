import {
  isForYou,
  isSameIssue,
  isToConfirm,
  type IdeaState,
  type MergedPull,
  type MergeState,
  type OpenPull,
  type PullState,
  type RepositoryState,
  type RunState,
  type State,
  type Trial,
} from '@monster-oven/core';
import { lastFailed } from './releases.ts';
import { needsLook, pullsOf } from './shown-repositories.ts';
import type { StationName } from './stations.ts';
import { solvingOf, type Solving } from './stop-words.ts';

/**
 * How each thing goes and whose turn it is. All of the first page asks it here, so that two places
 * never say two things.
 */

/** Its colour. `still`: nothing moves, or it is not known that something does. */
export type How = 'broken' | 'going' | 'well' | 'still';

/** What the person is to do, in the order in which it is shown. */
const TURNS = ['question', 'broke', 'ready'] as const;
export type Turn = (typeof TURNS)[number];

export interface Look {
  readonly how: How;
  /** Not there when it does not wait for the person. */
  readonly turn?: Turn;
}

/** With its repository, and what the person has asked for it. */
export type Pull = OpenPull & {
  readonly in: RepositoryState;
  readonly merge?: MergeState | undefined;
};
export type Merged = MergedPull & { readonly in: RepositoryState };

export function lookOfRun({ now }: Pick<RunState, 'now'>): Look {
  switch (now.is) {
    case 'at work':
    case 'pausing':
    case 'stopping':
    case 'sending':
      return { how: 'going' };
    case 'question':
      return { how: 'still', turn: 'question' };
    case 'held':
      // The person wanted it so.
      if (now.trouble.why === 'paused') return { how: 'still' };
      return { how: 'broken', turn: 'broke' };
    case 'ready':
      return { how: 'well', turn: 'ready' };
    case 'waiting':
    case 'opened':
    case 'stopped':
      return { how: 'still' };
  }
}

export function lookOfIdea({ now, trouble }: Pick<IdeaState, 'now' | 'trouble'>): Look {
  if (now.is === 'created') return { how: 'still' };
  if (now.is === 'held' || trouble?.why === 'not listed') return { how: 'broken', turn: 'broke' };
  switch (now.is) {
    case 'working':
      return { how: now.waits ? 'still' : 'going' };
    case 'question':
      return { how: 'still', turn: 'question' };
    case 'to read':
      return { how: 'well', turn: 'ready' };
    case 'creating':
      return { how: 'going' };
  }
}

/** By its checks alone. */
export function howOf(state: PullState | undefined): How {
  switch (state?.is) {
    case 'green':
      return 'well';
    case 'red':
      return 'broken';
    case 'waiting':
      // One that has not begun may never begin.
      return state.running.length > 0 ? 'going' : 'still';
    default:
      return 'still';
  }
}

const canWrite = ({ profile }: RepositoryState) => profile.facts.account !== 'none';

export function lookOfPull(pull: Pull, solving: Solving): Look {
  const { merge, in: its, conflict, waits, draft, mine, state } = pull;
  if (merge && merge.is !== 'not merged') return { how: merge.is === 'merging' ? 'going' : 'well' };
  // Its work has a card of its own, or what the list says is from before.
  if (solving === 'just updated' || (solving === 'at work' && conflict === 'yes')) {
    return { how: 'still' };
  }
  const toConfirm = isToConfirm(its);
  if (merge && !toConfirm) return { how: 'broken', turn: 'broke' };
  if (needsLook(pull)) {
    const isTheirs = canWrite(its) && (!draft || mine === true);
    return { how: 'broken', ...(isTheirs && { turn: 'broke' }) };
  }
  // Until the rules are confirmed nothing can be merged: they are what waits.
  return { how: howOf(state), ...(isForYou(waits) && !toConfirm && { turn: 'ready' }) };
}

export function lookOfMerged({ release, in: its, number }: Merged): Look {
  switch (release.is) {
    case 'out':
    case 'nothing':
    case 'never':
      return { how: 'well' };
    case 'at work':
      return { how: 'going' };
    case 'failed': {
      const isLast = lastFailed(its)?.number === number;
      return { how: 'broken', ...(isLast && canWrite(its) && { turn: 'broke' }) };
    }
    case 'cancelled':
    case 'not started':
    case 'by hand':
    case 'not known':
      return { how: 'still' };
  }
}

const isUnderWay = (merge: MergeState | undefined) =>
  merge !== undefined && merge.is !== 'not merged';

/** One that is being merged stays where the yes was given. */
export const isAtYourOk = ({ waits, merge }: Pull): boolean => isForYou(waits) || isUnderWay(merge);

export const pullsIn = (
  merges: readonly MergeState[],
  repository: RepositoryState,
): readonly Pull[] =>
  pullsOf(repository).map((pull) => {
    const its = { repository: repository.id, number: pull.number };
    return { ...pull, in: repository, merge: merges.find((one) => isSameIssue(one, its)) };
  });

export const mergedIn = (repository: RepositoryState): readonly Merged[] =>
  (repository.merged ?? []).map((pull) => ({ ...pull, in: repository }));

/** One thing that waits for the person. */
export type Yours =
  | { readonly what: 'run'; readonly run: RunState }
  | { readonly what: 'pull'; readonly pull: Pull; readonly solving: Solving }
  | { readonly what: 'release'; readonly pull: Merged }
  /** They are confirmed once for a repository, and not for each of its pull requests. */
  | { readonly what: 'rules'; readonly repository: RepositoryState }
  | { readonly what: 'idea'; readonly idea: IdeaState };

/** The cards of a station. Each is in one of the counts at the most. */
export interface Counts {
  readonly yours: number;
  /** Not for the person. */
  readonly broken: number;
  readonly going: number;
  readonly well: number;
  /** Of the worst card. None when all that it says is that it waits for the person. */
  readonly colour?: Exclude<How, 'still'>;
}

export interface Glance {
  readonly turns: readonly Yours[];
  readonly stations: Readonly<Record<Exclude<StationName, 'issues' | 'preparation'>, Counts>>;
  /** What goes on by itself, and has no number in a station. */
  readonly meanwhile: {
    readonly runs: readonly RunState[];
    readonly ideas: readonly IdeaState[];
    readonly trial?: Trial;
  };
  /** Nothing that could wait for the person was left unread. */
  readonly isWhole: boolean;
}

function countsOf(looks: readonly Look[]): Counts {
  const many = (how: How) => looks.filter((one) => !one.turn && one.how === how).length;
  const yours = looks.filter(({ turn }) => turn).length;
  const has = (how: How) => looks.some((one) => one.how === how);
  const colour = has('broken')
    ? 'broken'
    : has('going')
      ? 'going'
      : yours === 0 && has('well')
        ? 'well'
        : undefined;
  return {
    ...{ yours, broken: many('broken'), going: many('going'), well: many('well') },
    ...(colour && { colour }),
  };
}

const isWholeIn = ({ open, merged, failure, rulesNotRead }: RepositoryState) =>
  open !== undefined &&
  merged !== undefined &&
  !failure &&
  !rulesNotRead &&
  open.pulls.list.length >= open.pulls.total;

/** First a merge that did not go, then a conflict that one press solves. */
const placeOf = ({ pull: { merge }, solving }: Extract<Yours, { what: 'pull' }>) =>
  merge ? 0 : solving === 'can' ? 1 : 2;

export function glanceOf({
  state,
  repositories,
  runs,
  ideas,
}: {
  readonly state: State;
  /** These three are those that are shown. */
  readonly repositories: readonly RepositoryState[];
  readonly runs: readonly RunState[];
  readonly ideas: readonly IdeaState[];
}): Glance {
  const ofRuns = runs
    .filter(({ now }) => now.is !== 'stopped' && now.is !== 'opened')
    .map((run) => ({ what: 'run', run, look: lookOfRun(run) }) as const);
  const ofPulls = repositories
    .flatMap((one) => pullsIn(state.merges, one))
    .map((pull) => {
      const solving = solvingOf(state, { repository: pull.in.id, number: pull.number });
      return { what: 'pull', pull, solving, look: lookOfPull(pull, solving) } as const;
    });
  const ofMerged = repositories
    .flatMap(mergedIn)
    .map((pull) => ({ what: 'release', pull, look: lookOfMerged(pull) }) as const);
  const ofRules = repositories.filter(isToConfirm).map((repository) => {
    const look: Look = { how: 'broken', turn: 'broke' };
    return { what: 'rules', repository, look } as const;
  });
  const ofIdeas = ideas.map((idea) => ({ what: 'idea', idea, look: lookOfIdea(idea) }) as const);

  const all = [
    ...ofRuns,
    ...ofPulls.toSorted((a, b) => placeOf(a) - placeOf(b)),
    ...ofMerged,
    ...ofRules,
    ...ofIdeas,
  ];
  const looks = (list: readonly { readonly look: Look }[]) =>
    countsOf(list.map(({ look }) => look));
  const isGoing = ({ look }: { readonly look: Look }) => look.how === 'going';
  const { trial } = state;
  return {
    turns: TURNS.flatMap((turn) =>
      all.filter(({ look }) => look.turn === turn).map(({ look: _, ...one }) => one),
    ),
    stations: {
      work: looks(ofRuns),
      checks: looks(ofPulls.filter(({ pull }) => !isAtYourOk(pull))),
      'your ok': looks(ofPulls.filter(({ pull }) => isAtYourOk(pull))),
      merged: looks(ofMerged),
    },
    meanwhile: {
      runs: ofRuns.filter(isGoing).map(({ run }) => run),
      ideas: ofIdeas.filter(isGoing).map(({ idea }) => idea),
      ...(trial && trial.is !== 'over' && { trial }),
    },
    isWhole:
      state.failure === undefined &&
      state.restsUntil === undefined &&
      state.unreadable === undefined &&
      state.unreadableIdeas === undefined &&
      state.unreadableRun === undefined &&
      state.journal === 'usable' &&
      repositories.every(isWholeIn),
  };
}
