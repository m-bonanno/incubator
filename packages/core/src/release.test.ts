import { describe, expect, it } from 'vitest';
import { facts, workflow } from './fixtures/facts.ts';
import type { Facts, Workflow } from './profile.ts';
import { canRelease, comesOut, isBeta, releaseOf, supposeRelease } from './release.ts';

const having = (workflows: Workflow[], change: Partial<Facts> = {}) =>
  facts({ workflows: { told: true, value: workflows }, ...change });

const gates = workflow('gates.yml', { name: 'Gates', afterMerge: true });
const release = workflow('release.yml', { name: 'Release', sign: true, afterMerge: true });
const ci = workflow('ci.yml', { name: 'CI', sign: true, afterMerge: true });

describe('what can release', () => {
  it('is each workflow with a sign that is on, and each file of a tool', () => {
    expect(
      canRelease(
        having([gates, release, { ...ci, off: true }], { releaseFiles: ['.releaserc.json'] }),
      ),
    ).toEqual(new Set([release.path, '.releaserc.json']));
  });

  it('is only the files when the workflows are not told', () => {
    const untold = facts({ workflows: { told: false }, releaseFiles: ['.changeset'] });
    expect(canRelease(untold)).toEqual(new Set(['.changeset']));
  });
});

describe('the release that is supposed', () => {
  it.each<[string, Facts, ReturnType<typeof supposeRelease>]>([
    [
      'by itself, with the workflow that says so in its name before the others',
      having([gates, ci, release]),
      { how: 'by itself', workflow: release.path },
    ],
    [
      'by itself, with the one that says so in the name of its file',
      having([ci, workflow('publish.yml', { name: 'Ship', sign: true, afterMerge: true })]),
      { how: 'by itself', workflow: '.github/workflows/publish.yml' },
    ],
    ['by itself, with any other', having([gates, ci]), { how: 'by itself', workflow: ci.path }],
    ['by hand, when it is off', having([{ ...release, off: true }]), { how: 'by hand' }],
    [
      'by hand, when no merge starts it',
      having([{ ...ci, afterMerge: false }]),
      { how: 'by hand' },
    ],
    ['by hand, with a file only', having([gates], { releaseFiles: ['.x'] }), { how: 'by hand' }],
    ['by hand, with a tag only', having([gates], { tags: 1 }), { how: 'by hand' }],
    ['by hand, with a release only', having([], { releases: 1 }), { how: 'by hand' }],
    ['never, with no sign', having([gates]), { how: 'never' }],
    ['nothing, when the workflows are not told', facts({ workflows: { told: false } }), undefined],
  ])('is %s', (_, told, supposed) => {
    expect(supposeRelease(told)).toEqual(supposed);
  });
});

it.each([
  ['v1.5.0-beta.2', true],
  ['my-shop-v1.5.0-rc.1', true],
  ['1.5-beta', true],
  ['v1.5.0', false],
  ['my-shop-v1.5.0', false],
  ['my-shop@1.5.0', false],
])('knows a beta by what is after its numbers: %s', (name, is) => {
  expect(isBeta(name)).toBe(is);
});

describe('the release of a change that was merged', () => {
  const byItself = { how: 'by itself', workflow: release.path } as const;
  const url = 'https://github.com/acme/made-up/actions/runs/1';
  const run = (is: 'running' | 'ended' | 'failed' | 'cancelled') => ({
    is,
    url,
    began: 1,
    ended: 2,
  });
  const version = { name: 'v1.2.0-beta.3', url: 'https://github.com/acme/made-up/releases' };

  it('is out when a version has it, whatever its own run says', () => {
    for (const one of [run('running'), run('cancelled'), undefined]) {
      expect(releaseOf(byItself, { version, run: one, whole: true })).toEqual({
        is: 'out',
        version,
      });
    }
    expect(releaseOf(byItself, { version, run: run('failed'), whole: true })).toEqual({
      ...{ is: 'out', version, hadFailed: true },
    });
    expect(releaseOf({ how: 'never' }, { version, whole: true })).toEqual({ is: 'out', version });
  });

  it('is what its run says, when no version has it', () => {
    const is = (one: ReturnType<typeof run> | undefined, whole = true) =>
      releaseOf(byItself, { run: one, whole });
    expect(is(run('running'))).toEqual({ is: 'at work', url, since: 1 });
    expect(is(run('failed'))).toEqual({ is: 'failed', url, at: 2 });
    expect(is(run('cancelled'))).toEqual({ is: 'cancelled', url });
    expect(is(run('ended'))).toEqual({ is: 'nothing', url });
    expect(is(undefined)).toEqual({ is: 'not started' });
  });

  it('is not known when GitHub did not tell all', () => {
    expect(releaseOf(byItself, { whole: false })).toEqual({ is: 'not known' });
    expect(releaseOf(byItself, { run: run('ended'), whole: false })).toEqual({ is: 'not known' });
    expect(releaseOf(byItself, { run: run('failed'), whole: false })).toEqual({
      ...{ is: 'failed', url, at: 2 },
    });
  });

  it('is made by hand, or is none, as the profile says', () => {
    expect(releaseOf({ how: 'by hand' }, { whole: true })).toEqual({ is: 'by hand' });
    expect(releaseOf({ how: 'never' }, { whole: true })).toEqual({ is: 'never' });
  });
});

describe('what comes out of a merge, before it', () => {
  const byItself = { how: 'by itself', workflow: release.path } as const;
  const told = (title: string | undefined, releaseFiles = ['.releaserc.json']) =>
    comesOut(byItself, { releaseFiles, title, last: 'v1.0.0-beta.2' });

  it.each([
    ['feat: made up', 'beta'],
    ['fix(shop): made up', 'beta'],
    ['perf: made up', 'beta'],
    ['docs!: made up', 'beta'],
    ['docs: made up', 'nothing'],
    ['chore(deps): made up', 'nothing'],
  ])('is told by the title, for one that reads it: %s', (title, what) => {
    expect(told(title)).toBe(what);
  });

  it.each([
    ['a version', 'v1.0.0', 'fix: a', 'version'],
    ['not known', undefined, 'fix: a', 'not known'],
    ['nothing', undefined, 'docs: a', 'nothing'],
  ])('is %s when the last one was %s, for %s', (_, last, title, what) => {
    expect(comesOut(byItself, { releaseFiles: ['.releaserc'], title, last })).toBe(what);
  });

  it('is not known when nothing says how the title is read', () => {
    expect(told('fix: made up', [])).toBe('not known');
    expect(told('fix: made up', ['.goreleaser.yml'])).toBe('not known');
    expect(told('Made up')).toBe('not known');
    expect(told(undefined)).toBe('not known');
  });

  it('is by hand, or never, as the profile says', () => {
    const any = { releaseFiles: [], title: 'fix: a', last: undefined };
    expect(comesOut({ how: 'by hand' }, any)).toBe('by hand');
    expect(comesOut({ how: 'never' }, any)).toBe('never');
  });
});
