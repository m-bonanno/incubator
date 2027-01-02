import { describe, expect, it } from 'vitest';
import { canGoOn, hasPlace, whyNotStart, type RunNow, type RunTrouble } from './run.ts';
import type { RepositoryState } from './state.ts';
import type { Trial } from './trial.ts';

const repository = {
  ...{ id: 7, ownChecks: ['lint', 'test'] },
  profile: { choices: { names: 'free' } },
} as unknown as RepositoryState;
const ready = {
  size: 'short',
  repository,
  journal: 'usable',
  environment: 'ready',
} as const;

describe('an issue', () => {
  it('can start when it is short and all that it needs is there', () => {
    expect(whyNotStart(ready)).toBeUndefined();
    expect(whyNotStart({ ...ready, trial: { is: 'over' } as Trial })).toBeUndefined();
    const runs = [{ now: { is: 'held', trouble: { why: 'paused' } } }] as const;
    expect(whyNotStart({ ...ready, runs })).toBeUndefined();
  });

  it.each([
    ['full', { size: 'full' }],
    ['at work', { runs: [{ now: { is: 'held' } }, { now: { is: 'at work' } }] }],
    ['not listed', { repository: undefined }],
    ['to confirm', { repository: { ...repository, changes: [{}] } }],
    ['no names', { repository: { ...repository, profile: { choices: {} } } }],
    ['no checks', { repository: { ...repository, ownChecks: undefined } }],
    ['no checks', { repository: { ...repository, ownChecks: [] } }],
    ['no test', { repository: { ...repository, ownChecks: ['lint'] } }],
    ['already trying', { trial: { is: 'stopping' } }],
    ['no journal', { journal: 'damaged' }],
    ['not ready', { environment: 'signed out' }],
  ])('does not start: %s', (why, change) => {
    expect(whyNotStart({ ...ready, ...(change as object) })).toBe(why);
  });
});

it.each<[boolean, RunTrouble]>([
  [true, { why: 'paused' }],
  [true, { why: 'failed twice', of: 'checks red' }],
  [true, { why: 'protected', files: ['package.json'] }],
  [true, { why: 'gave up', gaveUp: { why: 'blocked', words: 'made-up' } }],
  [false, { why: 'gave up', gaveUp: { why: 'no test', words: 'made-up' } }],
  [false, { why: 'gave up', gaveUp: { why: 'larger', words: 'made-up' } }],
  [false, { why: 'change too large' }],
  [false, { why: 'already there' }],
  [true, { why: 'base moves' }],
  [true, { why: 'branch moved' }],
  [false, { why: 'pull closed' }],
  [false, { why: 'no conflict' }],
])('can go on: %s, after %o', (can, trouble) => {
  expect(canGoOn(trouble)).toBe(can);
});

it.each<[boolean, RunNow['is']]>([
  ...(['at work', 'pausing', 'stopping', 'waiting'] as const).map((is) => [true, is] as const),
  ...(['question', 'held', 'ready', 'stopped'] as const).map((is) => [false, is] as const),
] as [boolean, RunNow['is']][])('has the place at work: %s, when it is %s', (has, is) => {
  expect(hasPlace({ is } as RunNow)).toBe(has);
});
