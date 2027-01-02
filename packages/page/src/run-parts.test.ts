import type { RunNow, RunState, RunStep } from '@monster-oven/core';
import { describe, expect, it } from 'vitest';
import { runIn } from './fixtures/run.ts';
import { partsOf, type PartIs } from './run-parts.ts';

const step = (what: RunStep['what'], is: RunStep['is'] = 'green', ms?: number): RunStep => ({
  ...{ what, is },
  ...(ms !== undefined && { ms }),
});
const check = (what: 'before' | 'after' | 'last', is: RunStep['is'] = 'green', name = 'test') => ({
  ...step(what, is),
  name,
});
const AT_WORK: RunNow = { is: 'at work' };
const HELD: RunNow = { is: 'held', trouble: { why: 'failed twice', of: 'checks red' } };
const parts = (steps: readonly RunStep[], now: RunNow = AT_WORK, more: Partial<RunState> = {}) =>
  partsOf(runIn(now, { steps, ...more }));
const brief = (...of: Parameters<typeof parts>) =>
  parts(...of).map(({ name, is, steps }) => `${name} ${is}: ${steps.map((s) => s.what).join()}`);

const ALL: readonly RunStep['what'][] = [
  ...(['copy', 'packages', 'before', 'test', 'fails', 'change', 'after', 'base', 'solve'] as const),
  ...(['review', 'fails again', 'last', 'text', 'branch', 'commit', 'pull'] as const),
];

describe('the parts of a work', () => {
  it('have each step once, in the order in which it is done', () => {
    expect(brief(ALL.map((what) => step(what)))).toEqual([
      'before done: copy,packages,before',
      'test done: test,fails',
      'change done: change,after,base,solve',
      'review done: review,fails again,last',
      'text done: text',
      'sending done: branch,commit,pull',
    ]);
  });

  it('of a pull request have only its own, and begin with the two put together', () => {
    const its = ['copy', 'base', 'before', 'solve', 'after', 'review', 'last', 'update'] as const;
    const steps = its.map((what) => step(what));
    expect(brief(steps, AT_WORK, { ofPull: true })).toEqual([
      'before done: copy,base,before',
      'change done: solve,after',
      'review done: review,last',
      'sending done: update',
    ]);
  });

  it('have why it stopped as the last of the one that failed', () => {
    const before = [step('change'), check('after'), step('base', 'not run')];
    expect(
      brief([...before, step('review'), step('text', 'waiting'), step('why', 'running')]),
    ).toEqual(['change done: change,after', 'review running: review,why', 'text waiting: text']);
    expect(brief([...before, step('review'), step('text'), step('why')], HELD)).toEqual([
      ...['change done: change,after', 'review done: review', 'text failed: text,why'],
    ]);
  });

  it('leave out what was not needed, and what is not known to be needed', () => {
    const steps = [
      ...[step('change', 'running'), check('after', 'waiting')],
      ...[step('base', 'waiting'), step('solve', 'waiting')],
      ...[step('review', 'not run'), step('fails again', 'not run')],
    ];
    expect(brief(steps)).toEqual(['change running: change,after']);
    const ofPull = [step('solve', 'waiting'), check('after', 'waiting')];
    expect(brief(ofPull, AT_WORK, { ofPull: true })).toEqual(['change waiting: solve,after']);
  });

  it.each<[string, readonly RunStep[], RunNow, PartIs]>([
    ['nothing has begun', [step('test', 'waiting')], AT_WORK, 'waiting'],
    ['a step runs', [step('test'), step('fails', 'running')], AT_WORK, 'running'],
    ['all went well', [step('test'), step('fails')], AT_WORK, 'done'],
    [
      'the program looks, between two',
      [step('test'), step('fails', 'waiting')],
      AT_WORK,
      'running',
    ],
    [
      'it waits for its place',
      [step('test'), step('fails', 'waiting')],
      { is: 'waiting' },
      'waiting',
    ],
    ['it is being paused', [step('test', 'running')], { is: 'pausing' }, 'running'],
    ['a check is red', [step('change'), check('after', 'red')], HELD, 'failed'],
    ['one had no end', [step('change'), check('after', 'too long')], HELD, 'failed'],
    ['one did not say', [step('change'), check('after', 'unclear')], HELD, 'failed'],
    ['it stopped in a step', [step('test', 'stopped')], HELD, 'stopped'],
    ['it stopped between two', [step('test'), step('fails', 'waiting')], HELD, 'stopped'],
    ['the person stopped it', [step('test', 'stopped')], { is: 'stopped' }, 'stopped'],
  ])('say how it goes: %s', (_, steps, now, is) => {
    expect(parts(steps, now).map((one) => one.is)).toEqual([is]);
  });

  it('do not call broken what is tried again', () => {
    const steps = [step('change', 'running'), check('after', 'red')];
    expect(brief(steps, AT_WORK, { again: true })).toEqual(['change running: change,after']);
    const looks = [step('change'), check('after', 'red')];
    expect(brief(looks, AT_WORK, { again: true })).toEqual(['change running: change,after']);
  });

  it('have one alone that goes on', () => {
    // The base has moved: it is tried by itself once more.
    const steps = [
      ...[step('copy'), check('before', 'running'), step('change'), check('after')],
      ...[step('base'), step('solve', 'waiting'), step('review'), check('last', 'waiting')],
    ];
    expect(brief(steps)).toEqual([
      'before running: copy,before',
      'change done: change,after,base',
      'review waiting: review,last',
    ]);
  });

  it('have nothing of a sending that failed, when it waits for another yes', () => {
    const steps = [step('test'), step('text'), step('branch', 'red'), step('commit', 'waiting')];
    expect(brief(steps, HELD)).toEqual([
      'test done: test',
      'text done: text',
      'sending failed: branch,commit',
    ]);
    expect(brief(steps, { is: 'ready' })).toEqual(['test done: test', 'text done: text']);
  });

  describe('have a time', () => {
    const steps = [step('test', 'green', 70_000), step('fails', 'green', 4_000)];
    const change = step('change', 'running', 9_000);
    const times = (spent?: number) =>
      parts([...steps, change, check('after', 'waiting'), step('text', 'waiting')], AT_WORK, {
        ...(spent !== undefined && { spent }),
      }).map(({ ms }) => ms);

    it('which is that of their steps', () => {
      expect(times(83_000)).toEqual([74_000, 9_000, undefined]);
      // Each is rounded.
      expect(times(83_004)).toEqual([74_000, 9_000, undefined]);
    });

    it('but none when a step was done more than once, and only the last time is there', () => {
      expect(times(120_000)).toEqual([undefined, undefined, undefined]);
    });

    it('nor when the whole is not known', () => {
      expect(times()).toEqual([undefined, undefined, undefined]);
    });
  });
});
