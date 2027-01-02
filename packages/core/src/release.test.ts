import { describe, expect, it } from 'vitest';
import { facts, workflow } from './fixtures/facts.ts';
import type { Facts, Workflow } from './profile.ts';
import {
  canRelease,
  comesOut,
  isBeta,
  makesOf,
  releaseOf,
  supposeRelease,
  type ReleaseState,
} from './release.ts';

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

it('looks at a name of many numbers in no time', () => {
  const before = Date.now();
  expect(isBeta('9'.repeat(200_000))).toBe(false);
  expect(Date.now() - before).toBeLessThan(500);
});

describe('the release of a change that was merged', () => {
  const byItself = { how: 'by itself', workflow: release.path } as const;
  const url = 'https://github.com/acme/made-up/actions/runs/1';
  const run = (is: 'running' | 'ended' | 'failed' | 'cancelled' | 'skipped') => ({
    ...{ is, url, began: 10, ended: 20 },
  });
  const all = { whole: true, versionKnown: true };
  const version = { name: 'v1.2.0-beta.3', url: 'https://github.com/acme/made-up/releases' };

  it('is out when a version has it, whatever its own run says', () => {
    for (const one of [run('running'), run('cancelled'), undefined]) {
      expect(releaseOf(byItself, { version, run: one, ...all })).toEqual({
        is: 'out',
        version,
      });
    }
    expect(releaseOf({ how: 'never' }, { version, ...all })).toEqual({ is: 'out', version });
  });

  it('came out with a later one, when its own run failed before that version', () => {
    const later = { ...version, at: 21 };
    const told = { version: later, tagCommitAt: 9, run: run('failed'), ...all };
    expect(releaseOf(byItself, told)).toEqual({
      ...{ is: 'out', version: later, hadFailed: true },
    });
  });

  it.each([undefined, 15, 20])(
    'failed, when nothing says that the version is a later one: %s',
    (at) => {
      // The tag is pushed before the rest of a release, which can still fail.
      const half = { ...version, ...(at !== undefined && { at }) };
      expect(releaseOf(byItself, { version: half, run: run('failed'), ...all })).toEqual({
        ...{ is: 'failed', url, at: 20, version: half },
      });
    },
  );

  it.each([
    ['a later commit', 21, { is: 'out', hadFailed: true }],
    ['its own commit, which is from before its run', 9, { is: 'failed', at: 20 }],
  ] as const)(
    'failed or came out later by the commit of the tag, with no release on GitHub: %s',
    (_, tagCommitAt, is) => {
      const told = { version, tagCommitAt, run: run('failed'), ...all };
      expect(releaseOf(byItself, told)).toMatchObject({ ...is, version });
    },
  );

  it.each([
    ['during it', 'ended', 15, true],
    ['at its end', 'ended', 20, true],
    ['while it is still at work', 'running', 99, true],
    ['before it', 'ended', 9, undefined],
    ['after it', 'ended', 21, undefined],
    ['after it, when it was cancelled', 'cancelled', 21, undefined],
  ] as const)('is of its own run when the version came out %s', (_, is, at, byItsRun) => {
    const told = releaseOf(byItself, { version: { ...version, at }, run: run(is), ...all });
    expect(told).toEqual({
      ...{ is: 'out', version: { ...version, at } },
      ...(byItsRun && { byItsRun }),
    });
  });

  it('is what its run says, when no version has it', () => {
    const is = (one: ReturnType<typeof run> | undefined) =>
      releaseOf(byItself, { run: one, ...all });
    expect(is(run('running'))).toEqual({ is: 'at work', url, since: 10 });
    expect(is(run('failed'))).toEqual({ is: 'failed', url, at: 20 });
    expect(is(run('cancelled'))).toEqual({ is: 'cancelled', url });
    expect(is(run('ended'))).toEqual({ is: 'nothing', url });
    expect(is(undefined)).toEqual({ is: 'not started' });
  });

  it('is not known when GitHub did not tell all', () => {
    const some = { ...all, whole: false };
    expect(releaseOf(byItself, some)).toEqual({ is: 'not known' });
    expect(releaseOf(byItself, { run: run('ended'), ...some })).toEqual({ is: 'not known' });
    expect(releaseOf(byItself, { run: run('failed'), ...some })).toMatchObject({ is: 'failed' });
  });

  it('is not known when the version is not, unless it is still at work', () => {
    const some = { ...all, versionKnown: false };
    for (const one of [run('failed'), run('cancelled'), run('ended'), undefined]) {
      expect(releaseOf(byItself, { run: one, ...some })).toEqual({ is: 'not known' });
    }
    for (const how of ['by hand', 'never'] as const) {
      expect(releaseOf({ how }, some)).toEqual({ is: 'not known' });
    }
    expect(releaseOf(byItself, { run: run('running'), ...some })).toMatchObject({ is: 'at work' });
  });

  it('is not known when its only run was skipped', () => {
    expect(releaseOf(byItself, { run: run('skipped'), ...all })).toEqual({ is: 'not known' });
  });

  it('is made by hand, or is none, as the profile says', () => {
    expect(releaseOf({ how: 'by hand' }, all)).toEqual({ is: 'by hand' });
    expect(releaseOf({ how: 'never' }, all)).toEqual({ is: 'never' });
  });
});

describe('what a branch makes', () => {
  const out = (name: string, more: object = {}): ReleaseState => ({
    ...{ is: 'out', version: { name, url: 'https://made.up' }, ...more },
  });
  const own = { byItsRun: true } as const;
  const failed = (name: string): ReleaseState => ({
    ...{ is: 'failed', url: 'https://made.up', at: 1, version: { name, url: 'https://made.up' } },
  });

  it.each<[string, readonly ReleaseState[], string | undefined]>([
    ['betas, when a run of its own made one', [out('v1.0.0'), out('v1.0.0-beta.3', own)], 'beta'],
    // Main released them all, and the last one had waited for it.
    ['betas, when nothing else says it', [out('v1.0.0'), out('v1.0.0-beta.3')], 'beta'],
    ['betas, when one was half done', [out('v1.0.0'), failed('v1.1.0-beta.1')], 'beta'],
    // The betas are of another branch.
    [
      'versions, also when a beta of another branch held one first',
      [out('v1.1.1', own), out('v1.1.0', own), out('v2.0.0-beta.1')],
      'version',
    ],
    ['versions, when a run of its own made one', [out('v1.1.0'), out('v1.0.0', own)], 'version'],
    // One of another branch can hold it too.
    [
      'not known, when no run of its own did',
      [out('v1.0.0'), { is: 'nothing', url: '' }],
      undefined,
    ],
    ['not known, with nothing out', [{ is: 'not known' }], undefined],
  ])('is %s', (_, releases, makes) => {
    expect(makesOf(releases.map((release) => ({ release })))).toBe(makes);
  });
});

describe('what comes out of a merge, before it', () => {
  const byItself = { how: 'by itself', workflow: release.path } as const;
  const told = (title: string | undefined, releaseFiles = ['.releaserc.json']) =>
    comesOut(byItself, { releaseFiles, title, makes: 'beta' });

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
    ['a version', 'version', 'fix: a', 'version'],
    ['not known', undefined, 'fix: a', 'not known'],
    ['nothing', undefined, 'docs: a', 'nothing'],
  ] as const)('is %s when the branch makes: %s, for %s', (_, makes, title, what) => {
    expect(comesOut(byItself, { releaseFiles: ['.releaserc'], title, makes })).toBe(what);
  });

  it('is not known when nothing says how the title is read', () => {
    expect(told('fix: made up', [])).toBe('not known');
    expect(told('fix: made up', ['.goreleaser.yml'])).toBe('not known');
    expect(told('Made up')).toBe('not known');
    expect(told(undefined)).toBe('not known');
  });

  it('is by hand, or never, as the profile says', () => {
    const any = { releaseFiles: [], title: 'fix: a', makes: undefined };
    expect(comesOut({ how: 'by hand' }, any)).toBe('by hand');
    expect(comesOut({ how: 'never' }, any)).toBe('never');
  });
});
