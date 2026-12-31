import { describe, expect, it } from 'vitest';
import { changesBetween, isToConfirm, settled, type Change } from './changes.ts';
import { facts, workflow } from './fixtures/facts.ts';
import type { Facts, Profile, Release, Unhandled } from './profile.ts';

const profile = (confirmed: Facts, release: Release = { how: 'never' }): Profile => ({
  facts: confirmed,
  choices: { base: 'main', way: 'squash', checks: [], release },
});
const points = (changes: readonly Change[]) => changes.map(({ point }) => point);

const queue: Unhandled = { source: 'ruleset', rule: 'merge_queue', value: { size: 5 } };
const signed: Unhandled = { source: 'classic', rule: 'required_signatures', value: true };
const confirmed = facts({ unhandled: { list: [queue], whole: true } });
const of = (change: Partial<Facts>) => ({ ...confirmed, ...change });
const rules = (...list: Unhandled[]) => of({ unhandled: { list, whole: true } });

describe('what changed since the profile was confirmed', () => {
  it('is nothing when GitHub says the same, in another order too', () => {
    const now = of({
      ways: { list: ['merge', 'squash'], whole: true },
      checks: { list: [{ name: 'Build', app: 15368 }, { name: 'Tests' }], whole: true },
    });
    expect(changesBetween(profile(confirmed), now)).toEqual([]);
    const actors = (...list: string[]): Unhandled => ({ ...queue, value: { b: 1, list } });
    const turned: Unhandled = { ...queue, value: { list: ['two', 'one'], b: 1 } };
    expect(changesBetween(profile(rules(actors('one', 'two'))), rules(turned))).toEqual([]);
  });

  it.each<[string, Partial<Facts>]>([
    ['defaultBranch', { defaultBranch: 'next' }],
    ['ways', { ways: { list: ['squash'], whole: true } }],
    ['ways', { ways: { list: ['squash', 'merge', 'rebase'], whole: true } }],
    ['checks', { checks: { list: [{ name: 'Tests' }], whole: true } }],
    ['checks', { checks: { list: [{ name: 'Tests' }, { name: 'Build' }], whole: true } }],
    ['approvals', { approvals: { count: 2, whole: true } }],
    ['approvals', { approvals: { count: 0, whole: true } }],
    ['upToDate', { upToDate: { told: true, value: true } }],
    ['account', { account: 'write' }],
    ['unhandled', { unhandled: { list: [queue, signed], whole: true } }],
    ['unhandled', { unhandled: { list: [], whole: true } }],
    ['unhandled', { unhandled: { list: [{ ...queue, value: { size: 6 } }], whole: true } }],
  ])('is %s, with before and after, and the other way round', (point, change) => {
    const now = of(change);
    const [before, after] = [confirmed, now].map((one) => one[point as keyof Facts]);
    expect(changesBetween(profile(confirmed), now)).toEqual([{ point, before, after }]);
    expect(changesBetween(profile(now), confirmed)).toEqual([
      { point, before: after, after: before },
    ]);
  });

  it('is never a tag, a release or a word on the protection', () => {
    const now = of({ tags: 1, releases: 1, protection: 'partly hidden' });
    expect(changesBetween(profile(confirmed), now)).toEqual([]);
  });

  it('is what is told now and was not: nobody confirmed it', () => {
    const before = of({
      checks: { ...confirmed.checks, whole: false },
      approvals: { ...confirmed.approvals, whole: false },
      upToDate: { told: false },
    });
    expect(points(changesBetween(profile(before), confirmed))).toEqual([
      'checks',
      'approvals',
      'upToDate',
    ]);
  });

  it('is the base alone when it is gone: nothing else of it was read', () => {
    const base = { name: 'main', is: 'gone' } as const;
    const now = of({ base, defaultBranch: 'trunk', approvals: { count: 0, whole: false } });
    expect(changesBetween(profile(confirmed), now)).toEqual([
      { point: 'base', before: confirmed.base, after: base },
    ]);
  });
});

it('of a base that was renamed is also what changed under its new name', () => {
  const base = { name: 'main', is: 'renamed', to: 'trunk' } as const;
  const release = workflow('release.yml', { sign: true, afterMerge: true });
  const now = settled(
    facts(),
    facts({ base, defaultBranch: 'trunk', workflows: { told: true, value: [release] } }),
  );
  expect(changesBetween(profile(facts(), { how: 'never' }), now)).toEqual([
    { point: 'base', before: facts().base, after: base },
    { point: 'release', before: { how: 'never' }, after: { is: 'possible', by: [release.path] } },
  ]);
  const other = { ...now, defaultBranch: 'next' };
  expect(changesBetween(profile(facts(), { how: 'by hand' }), other)).toContainEqual({
    point: 'defaultBranch',
    before: 'main',
    after: 'next',
  });
});

describe('a release that changed', () => {
  const flows = (...value: ReturnType<typeof workflow>[]) =>
    facts({ workflows: { told: true, value } });
  const release = workflow('release.yml', { sign: true, afterMerge: true });
  const byHand = workflow('release.yml', { sign: true });
  const byItself: Release = { how: 'by itself', workflow: release.path };
  const changed = (before: Facts, now: Facts, how: Release) =>
    changesBetween(profile(before, how), now);

  it.each<[string, Facts, object]>([
    ['gone', flows(), { is: 'gone' }],
    ['off', flows({ ...release, off: true }), { is: 'off' }],
  ])('is a workflow that is %s where it was confirmed', (_, now, after) => {
    expect(changed(flows(release), now, byItself)).toEqual([
      { point: 'release', before: byItself, after },
    ]);
  });

  it('is not another workflow beside the confirmed one', () => {
    const other = workflow('publish.yml', { sign: true, afterMerge: true });
    expect(changed(flows(release), flows(release, other), byItself)).toEqual([]);
  });

  describe.each<Release>([{ how: 'never' }, { how: 'by hand' }])('where it was $how', (how) => {
    const now = (by: string) => [
      { point: 'release', before: how, after: { is: 'possible', by: [by] } },
    ];

    it.each<[string, Facts, Facts]>([
      ['is new', flows(), flows(byHand)],
      ['gained a sign', flows(workflow('release.yml')), flows(byHand)],
      ['was off', flows({ ...release, off: true }), flows(release)],
      ['was started by hand', flows(byHand), flows(release)],
      ['was not told', facts({ workflows: { told: false } }), flows(release)],
    ])('is a release workflow that %s', (_, before, after) => {
      expect(changed(before, after, how)).toEqual(now(release.path));
    });

    it('is the file of a release tool', () => {
      const after = facts({ releaseFiles: ['.releaserc.json'] });
      expect(changed(facts(), after, how)).toEqual(now('.releaserc.json'));
    });

    it('is neither one that was there, nor one with no sign, nor one that went away', () => {
      const lint = workflow('lint.yml', { afterMerge: true });
      expect(changed(flows(release), flows(release, lint), how)).toEqual([]);
      expect(changed(flows(release), flows(), how)).toEqual([]);
    });
  });
});

describe('what GitHub says now, when it does not say it all', () => {
  const hidden: Partial<Facts> = {
    protection: 'unknown',
    ways: { list: ['squash', 'merge', 'rebase'], whole: false },
    checks: { list: [], whole: false },
    approvals: { count: 0, whole: false },
    upToDate: { told: false },
    unhandled: { list: [], whole: false },
    workflows: { told: false },
  };
  const release = workflow('release.yml', { sign: true, afterMerge: true });

  it('is no change', () => {
    const now = settled(confirmed, of(hidden));
    expect(changesBetween(profile(confirmed), now)).toEqual([]);
  });

  it('does not take away what had changed before', () => {
    const before = facts({
      ways: { list: ['squash'], whole: true },
      checks: { list: [{ name: 'New' }], whole: true },
      approvals: { count: 2, whole: true },
      upToDate: { told: true, value: true },
      unhandled: { list: [signed], whole: true },
      workflows: { told: true, value: [release] },
    });
    const now = settled(confirmed, of(hidden), before);
    expect(changesBetween(profile(confirmed), now)).toEqual(
      changesBetween(profile(confirmed), before).map((change) => ({
        ...change,
        after:
          typeof change.after === 'object' && 'whole' in change.after
            ? { ...change.after, whole: false }
            : change.after,
      })),
    );
  });

  it('is still a change where it is sure', () => {
    const now = settled(
      confirmed,
      of({
        ...hidden,
        ways: { list: ['squash'], whole: false },
        checks: { list: [{ name: 'New' }], whole: false },
        approvals: { count: 2, whole: false },
        unhandled: { list: [signed], whole: false },
      }),
    );
    expect(points(changesBetween(profile(confirmed), now))).toEqual([
      'ways',
      'checks',
      'approvals',
      'unhandled',
    ]);
    expect(now.checks).toEqual({ list: [...confirmed.checks.list, { name: 'New' }], whole: false });
  });

  it('goes back by itself, for who never sees it all', () => {
    const partly = of(hidden);
    const more = of({ ...hidden, checks: { list: [{ name: 'New' }], whole: false } });
    const now = settled(partly, more);
    expect(points(changesBetween(profile(partly), now))).toEqual(['checks']);
    expect(changesBetween(profile(partly), settled(partly, partly, now))).toEqual([]);
  });

  it('keeps what was known of a base that is gone', () => {
    const now = settled(confirmed, of({ ...hidden, base: { name: 'main', is: 'gone' } }));
    expect(now).toEqual({ ...confirmed, base: { name: 'main', is: 'gone' } });
  });
});

it('a repository is to confirm again while something is changed', () => {
  const changes: Change[] = [{ point: 'account', before: 'write', after: 'none' }];
  expect(isToConfirm({ changes })).toBe(true);
  expect(isToConfirm({})).toBe(false);
});
