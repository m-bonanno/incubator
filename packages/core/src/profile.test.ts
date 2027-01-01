import { describe, expect, it } from 'vitest';
import { facts, workflow } from './fixtures/facts.ts';
import {
  originOf,
  requiredOf,
  stillHolds,
  supposeBase,
  wayOf,
  whyNotConfirm,
  type Draft,
  type Facts,
} from './profile.ts';

const release = workflow('release.yml', { sign: true, afterMerge: true });
const old = workflow('old.yml', { sign: true, off: true });
const told = facts({ workflows: { told: true, value: [release, old] } });
const draft: Draft = {
  base: 'main',
  way: 'squash',
  checks: ['Lint'],
  release: { how: 'by itself', workflow: release.path },
};
const offered = ['Lint', 'CodeQL'];

describe('why a profile cannot be confirmed', () => {
  it('is nothing when all is chosen and holds', () => {
    expect(whyNotConfirm(told, draft, offered)).toEqual([]);
    expect(whyNotConfirm(told, { ...draft, release: { how: 'by hand' } }, offered)).toEqual([]);
    expect(whyNotConfirm(told, { ...draft, checks: [] }, [])).toEqual([]);
  });

  it('is not that one way alone is left, and nobody chose it', () => {
    const one = { ...told, ways: { list: ['rebase'], whole: true } } satisfies Facts;
    const none: Draft = { base: 'main', checks: [], release: { how: 'never' } };
    expect(whyNotConfirm(one, none, offered)).toEqual([]);
    expect(
      wayOf({ facts: one, choices: { base: 'main', checks: [], release: { how: 'never' } } }),
    ).toBe('rebase');
  });

  it('is not that a part of the protection is not told', () => {
    const unknown: Facts = {
      ...told,
      protection: 'unknown',
      ways: { ...told.ways, whole: false },
      checks: { list: [], whole: false },
      approvals: { count: 0, whole: false },
    };
    expect(whyNotConfirm(unknown, draft, offered)).toEqual([]);
  });

  it.each<[string, Partial<Facts>, Partial<Draft> | 'no way' | 'no base' | 'no release']>([
    ['no base', {}, 'no base'],
    ['no base', { base: { name: 'main', is: 'gone' } }, {}],
    ['cannot write', { account: 'none' }, {}],
    ['no way left', { ways: { list: [], whole: true } }, 'no way'],
    ['no way chosen', {}, 'no way'],
    ['way not allowed', {}, { way: 'rebase' }],
    ['check not offered', {}, { checks: ['Lint', 'Analyze (actions)'] }],
    ['no release', {}, 'no release'],
    ['no workflow', {}, { release: { how: 'by itself' } }],
    ['no workflow', {}, { release: { how: 'by itself', workflow: old.path } }],
    ['no workflow', {}, { release: { how: 'by itself', workflow: 'made-up.yml' } }],
    ['no workflow', { workflows: { told: false } }, {}],
  ])('is "%s"', (why, change, chosen) => {
    const { base, way, release: how, ...rest } = draft;
    const next: Draft =
      typeof chosen === 'object'
        ? { ...draft, ...chosen }
        : {
            ...rest,
            ...(chosen === 'no base' || base === undefined ? {} : { base }),
            ...(chosen === 'no way' || way === undefined ? {} : { way }),
            ...(chosen === 'no release' || how === undefined ? {} : { release: how }),
          };
    expect(whyNotConfirm({ ...told, ...change }, next, offered)).toEqual([why]);
  });

  it('is all of them, in their order', () => {
    expect(
      whyNotConfirm(
        { ...told, account: 'none', ways: { list: [], whole: true } },
        { way: 'squash', checks: ['made up'], release: { how: 'by itself' } },
        offered,
      ),
    ).toEqual([
      'no base',
      'cannot write',
      'no way left',
      'way not allowed',
      'check not offered',
      'no workflow',
    ]);
  });
});

describe('what still holds of the choices on another base', () => {
  it('is all, when the facts are the same', () => {
    expect(stillHolds(draft, told, offered)).toEqual(draft);
  });

  it('is not a way, a check or a workflow that is not there', () => {
    const other = facts({
      ways: { list: ['merge', 'rebase'], whole: true },
      workflows: { told: true, value: [{ ...release, off: true }] },
    });
    expect(stillHolds({ ...draft, checks: ['Lint', 'CodeQL'] }, other, ['CodeQL'])).toEqual({
      base: 'main',
      checks: ['CodeQL'],
      release: { how: 'by itself' },
    });
  });

  it('leaves alone what was not chosen, and a release by hand', () => {
    expect(stillHolds({ checks: [] }, told, [])).toEqual({ checks: [] });
    const byHand: Draft = { checks: [], release: { how: 'by hand' } };
    expect(stillHolds(byHand, facts(), [])).toEqual(byHand);
  });
});

describe('where a value comes from', () => {
  it('is supposed while it is what is supposed, chosen otherwise', () => {
    expect(originOf(undefined, 'main')).toBe('to choose');
    expect(originOf('main', 'main')).toBe('supposed');
    expect(originOf('next', 'main')).toBe('chosen');
    const byItself = { how: 'by itself', workflow: 'a.yml' };
    expect(originOf({ workflow: 'a.yml', how: 'by itself' }, byItself)).toBe('supposed');
    expect(originOf({ how: 'by itself' }, byItself)).toBe('chosen');
    expect(originOf('squash', undefined)).toBe('chosen');
    expect(originOf('main', 'main', 'main')).toBe('confirmed');
    expect(originOf('main', 'main', 'dev')).toBe('supposed');
    expect(originOf({ workflow: 'a.yml', how: 'by itself' }, undefined, byItself)).toBe(
      'confirmed',
    );
  });

  it('supposes the default branch, or the new name of one renamed', () => {
    expect(supposeBase(facts({ base: { name: 'next', is: 'there' } }))).toBe('main');
    expect(supposeBase(facts({ base: { name: 'master', is: 'renamed', to: 'trunk' } }))).toBe(
      'trunk',
    );
  });
});

describe('the checks that count', () => {
  const profile = {
    facts: facts(),
    choices: { base: 'main', checks: ['Lint', 'Build'], release: { how: 'never' as const } },
  };

  it("are GitHub's and those that the person added", () => {
    expect(requiredOf(profile)).toEqual({
      list: [
        { name: 'Tests', byGitHub: true },
        { name: 'Build', app: 15368, byGitHub: true },
        { name: 'Lint', byGitHub: false },
        // The same name with no App is another check.
        { name: 'Build', byGitHub: false },
      ],
      whole: true,
    });
  });

  it('are also those that GitHub requires now, before the person confirms', () => {
    const now = facts({ checks: { list: [{ name: 'New' }, { name: 'Lint' }], whole: false } });
    expect(requiredOf(profile, now)).toEqual({
      list: [
        { name: 'Tests', byGitHub: true },
        { name: 'Build', app: 15368, byGitHub: true },
        { name: 'New', byGitHub: true },
        { name: 'Lint', byGitHub: true },
        { name: 'Build', byGitHub: false },
      ],
      whole: false,
    });
  });
});
