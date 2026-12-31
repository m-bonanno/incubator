import { describe, expect, it } from 'vitest';
import { pullState, type CheckAnswer, type PullChecks, type PullState } from './checks.ts';
import type { RequiredCheck } from './profile.ts';

const ACTIONS = 15368;

/** An answer of a workflow started by the pull request, that passed. */
const answer = (name: string, change: Partial<CheckAnswer> = {}): CheckAnswer => ({
  name,
  app: ACTIONS,
  run: { workflow: 1, event: 'pull_request', number: 5 },
  result: 'passed',
  word: 'SUCCESS',
  ...change,
});
const run = (change: Partial<NonNullable<CheckAnswer['run']>>) => ({
  run: { workflow: 1, event: 'pull_request', number: 5, ...change },
});
const failed = { result: 'failed', word: 'FAILURE' } as const;
const pending = { result: 'pending', word: 'IN_PROGRESS' } as const;
/** A commit status, or a check of an App that GitHub does not name. */
const noApp = (name: string, change: Partial<CheckAnswer> = {}): CheckAnswer => ({
  name,
  result: 'passed',
  word: 'SUCCESS',
  ...change,
});

const checks = (...list: CheckAnswer[]): PullChecks => ({ list, whole: true, merge: 'none' });
const A: RequiredCheck = { name: 'A' };
const B: RequiredCheck = { name: 'B' };
const A_OF_ACTIONS: RequiredCheck = { name: 'A', app: ACTIONS };

const stateOf = (
  required: readonly RequiredCheck[],
  read: PullChecks | undefined,
  whole = true,
): PullState => pullState({ list: required, whole }, read);

const green: PullState = { is: 'green', skipped: [] };
const red = (...names: string[]): PullState => ({
  is: 'red',
  failed: names.map((name) => ({ name, word: 'FAILURE' })),
});
const waiting = (running: string[], notStarted: string[] = []): PullState => ({
  is: 'waiting',
  running,
  notStarted,
});
const unknown = (why: string, ...names: string[]) =>
  ({ is: 'unknown', why, ...(names.length > 0 ? { names } : {}) }) as PullState;

describe('the state of a pull request', () => {
  it.each<[string, readonly RequiredCheck[], readonly CheckAnswer[], PullState]>([
    ['is green when every required check passed', [A, B], [answer('A'), answer('B')], green],
    [
      'names a required check that was skipped',
      [A],
      [answer('A', { result: 'skipped', word: 'SKIPPED' })],
      { is: 'green', skipped: ['A'] },
    ],
    [
      'does not look at a check that is not required',
      [A],
      [answer('A'), answer('C', failed)],
      green,
    ],
    [
      'is red with each one that failed',
      [A, B],
      [answer('A', failed), answer('B', failed)],
      red('A', 'B'),
    ],
    [
      'is red while another still runs',
      [A, B],
      [answer('A', failed), answer('B', pending)],
      red('A'),
    ],
    ['waits for one that runs', [A, B], [answer('A'), answer('B', pending)], waiting(['B'])],
    ['waits for one that has not started, and names it', [A, B], [answer('A')], waiting([], ['B'])],
    ['waits when nothing has answered', [A], [], waiting([], ['A'])],
    ['has no required check', [], [answer('A', failed)], { is: 'no required check' }],
  ])('%s', (_, required, list, state) => {
    expect(stateOf(required, checks(...list))).toEqual(state);
  });
});

describe('the same check more than once', () => {
  it.each<[string, readonly CheckAnswer[], PullState]>([
    [
      'counts the latest run of a workflow, that passed',
      [answer('A', { ...failed, ...run({ number: 4 }) }), answer('A')],
      green,
    ],
    [
      'counts the latest run of a workflow, that failed',
      [answer('A', failed), answer('A', run({ number: 4 }))],
      red('A'),
    ],
    [
      'waits for the latest run, that has given other answers and not this one',
      [answer('A', run({ number: 4 })), answer('Other', pending)],
      waiting(['A']),
    ],
    [
      'has not started when the latest run ended without it',
      [answer('A', run({ number: 4 })), answer('Other')],
      waiting([], ['A']),
    ],
    [
      'needs both a push and its pull request',
      [answer('A'), answer('A', { ...failed, ...run({ event: 'push' }) })],
      red('A'),
    ],
    [
      'waits for the pull request when the push has passed',
      [answer('A', run({ event: 'push' })), answer('Other', pending)],
      waiting(['A']),
    ],
    [
      'does not wait for a workflow that never gives it',
      [answer('A'), answer('Other', { ...pending, ...run({ workflow: 2 }) })],
      green,
    ],
    [
      'needs both of two workflows',
      [answer('A'), answer('A', { ...failed, ...run({ workflow: 2, number: 1 }) })],
      red('A'),
    ],
    ['needs both of two jobs of one run', [answer('A'), answer('A', failed)], red('A')],
    ['needs both a check and a commit status', [answer('A'), noApp('A', failed)], red('A')],
  ])('%s', (_, list, state) => {
    expect(stateOf([A], checks(...list))).toEqual(state);
  });
});

describe('who gave the answer', () => {
  it.each<[string, readonly RequiredCheck[], readonly CheckAnswer[], PullState]>([
    ['counts that of the App asked for', [A_OF_ACTIONS], [answer('A')], green],
    [
      'does not count that of another App',
      [A_OF_ACTIONS],
      [answer('A', { app: 9 })],
      waiting([], ['A']),
    ],
    [
      'is not known when no App is told',
      [A_OF_ACTIONS],
      [noApp('A')],
      unknown('app not told', 'A'),
    ],
    [
      'is not known when the one with no App told did not pass',
      [A_OF_ACTIONS],
      [answer('A'), noApp('A', failed)],
      unknown('app not told', 'A'),
    ],
    ['is green when both passed', [A_OF_ACTIONS], [answer('A'), noApp('A')], green],
    ['counts any App when none is asked for', [A], [noApp('A')], green],
    [
      'does not count a run by hand',
      [A],
      [answer('A', run({ event: 'workflow_dispatch' }))],
      waiting([], ['A']),
    ],
    [
      'does not know whether GitHub counts a run that it started by itself',
      [A],
      [answer('A', run({ event: 'dynamic' }))],
      unknown('not counted', 'A'),
    ],
    [
      'says what failed before what is not known',
      [A_OF_ACTIONS, B],
      [noApp('A'), answer('B', failed)],
      red('B'),
    ],
    [
      'names a check once, asked of one App and of any',
      [A_OF_ACTIONS, A],
      [answer('A', failed)],
      red('A'),
    ],
  ])('%s', (_, required, list, state) => {
    expect(stateOf(required, checks(...list))).toEqual(state);
  });
});

describe('what is not wholly told is never green', () => {
  const passed = checks(answer('A'));

  it.each<[string, PullChecks | undefined, PullState]>([
    ['the checks were not read', undefined, unknown('not read')],
    ['the list of the checks is not whole', { ...passed, whole: false }, unknown('not whole')],
    [
      'the test merge has checks of its own',
      { ...passed, merge: 'has checks' },
      unknown('merge has checks'),
    ],
    [
      'the test merge is still being made',
      { ...passed, merge: 'not ready' },
      unknown('merge not ready'),
    ],
  ])('%s', (_, read, state) => {
    expect(stateOf([A], read)).toEqual(state);
  });

  it('says what failed, or what is missing, while the test merge is being made', () => {
    const merge = 'not ready';
    expect(stateOf([A], { ...checks(answer('A', failed)), merge })).toEqual(red('A'));
    expect(stateOf([A], { ...checks(), merge })).toEqual(waiting([], ['A']));
  });

  it('does not know which checks GitHub requires', () => {
    const why = unknown('required not told');
    expect(stateOf([A], passed, false)).toEqual(why);
    expect(stateOf([], passed, false)).toEqual(why);
    expect(stateOf([A], checks(answer('A', failed)), false)).toEqual(red('A'));
    expect(stateOf([A], checks(), false)).toEqual(waiting([], ['A']));
  });

  it('has no required check, whatever was not read', () => {
    expect(stateOf([], undefined)).toEqual({ is: 'no required check' });
  });
});
