import { describe, expect, it } from 'vitest';
import { canGoOn, whyNotStart, type RunTrouble } from './run.ts';
import type { RepositoryState } from './state.ts';
import type { Trial } from './trial.ts';

const repository = { id: 7, ownChecks: ['lint', 'test'] } as unknown as RepositoryState;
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
  });

  it.each([
    ['full', { size: 'full' }],
    ['at work', { run: {} }],
    ['not listed', { repository: undefined }],
    ['to confirm', { repository: { ...repository, changes: [{}] } }],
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
  [true, { why: 'stopped' }],
  [true, { why: 'failed twice', of: 'checks red' }],
  [true, { why: 'protected', files: ['package.json'] }],
  [true, { why: 'gave up', gaveUp: { why: 'blocked', words: 'made-up' } }],
  [false, { why: 'gave up', gaveUp: { why: 'no test', words: 'made-up' } }],
  [false, { why: 'gave up', gaveUp: { why: 'larger', words: 'made-up' } }],
  [false, { why: 'change too large' }],
])('can go on: %s, after %o', (can, trouble) => {
  expect(canGoOn(trouble)).toBe(can);
});
