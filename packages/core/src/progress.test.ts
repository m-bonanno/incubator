import { describe, expect, it } from 'vitest';
import { progressOf, stepsAfter, type PlanChange, type Step } from './progress.ts';

const after = (...changes: PlanChange[]) =>
  changes.reduce<Step[] | undefined>((steps, change) => stepsAfter(steps, change), undefined);
const list: PlanChange = { kind: 'list', steps: ['in_progress', 'pending', 'pending'] };

describe('the steps of a session', () => {
  it('knows none before the session writes its list', () => {
    expect(after({ kind: 'advance' })).toBeUndefined();
  });

  it('completes the step in progress and starts the next', () => {
    expect(after(list, { kind: 'advance' })).toEqual(['completed', 'in_progress', 'pending']);
  });

  it('completes the last step with none to start', () => {
    const one: PlanChange = { kind: 'list', steps: ['in_progress'] };
    expect(after(one, { kind: 'advance' })).toEqual(['completed']);
  });

  it('takes steps done and started out of order, counted from 1', () => {
    expect(after(list, { kind: 'mark', done: [1, 3], start: 2 })).toEqual([
      'completed',
      'in_progress',
      'completed',
    ]);
  });

  it('leaves out a number no step has', () => {
    expect(after(list, { kind: 'mark', done: [9] })).toEqual(list.steps);
  });

  it('forgets the old list when a new one is written', () => {
    expect(after(list, { kind: 'advance' }, list)).toEqual(list.steps);
  });

  it('completes every step when the session wraps up', () => {
    expect(after(list, { kind: 'wrap-up' })).toEqual(['completed', 'completed', 'completed']);
  });
});

describe('what the bar shows', () => {
  it('shows the steps while no pull request is open', () => {
    expect(progressOf({ steps: ['completed', 'in_progress'] })).toEqual({
      of: 'steps',
      done: 1,
      total: 2,
    });
  });

  it('shows the finished checks once a pull request is open', () => {
    expect(progressOf({ steps: ['completed'], checks: { done: 8, total: 12 } })).toEqual({
      of: 'checks',
      done: 8,
      total: 12,
    });
  });

  it('shows nothing rather than a made-up number', () => {
    expect(progressOf({})).toBeUndefined();
    expect(progressOf({ steps: [] })).toBeUndefined();
    expect(progressOf({ checks: { done: 0, total: 0 } })).toBeUndefined();
  });
});
