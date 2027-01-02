import type {
  IdeaNow,
  IdeaState,
  MergeState,
  PullState,
  ReleaseState,
  RunNow,
  RunState,
  State,
  WaitsFor,
} from '@monster-oven/core';
import { describe, expect, it } from 'vitest';
import { facts } from '../../core/src/fixtures/facts.ts';
import { allCreated, ideaIn, proposal, question } from './fixtures/idea.ts';
import { added, AT, merged, NOTHING, open, pull } from './fixtures/open.ts';
import { runIn } from './fixtures/run.ts';
import {
  glanceOf,
  lookOfIdea,
  lookOfMerged,
  lookOfPull,
  lookOfRun,
  type How,
  type Look,
  type Turn,
} from './glance.ts';
import type { Solving } from './stop-words.ts';

const look = (how: How, turn?: Turn): Look => ({ how, ...(turn && { turn }) });
const GOING = look('going');
const WELL = look('well');
const STILL = look('still');
const BROKE = look('broken', 'broke');
const READY = look('well', 'ready');

const failure = { kind: 'no network' } as const;
const url = 'https://github.com/acme/shop/actions/runs/1';
const change = { point: 'account', before: 'administrator', after: 'write' } as const;
const shop = added(1, 'acme/shop');
const toConfirm = { ...shop, changes: [change] };
const only = (account: 'none' | 'write') => ({
  ...shop,
  profile: { ...shop.profile, facts: facts({ account }) },
});

const RED: PullState = { is: 'red', failed: [{ name: 'Tests', word: 'FAILURE' }] };
const RUNS: PullState = { is: 'waiting', running: ['Tests'], notStarted: [] };
const NOT_MERGED = { is: 'not merged', trouble: { why: 'unexpected' } } as const;

describe('an issue at work', () => {
  it.each<[string, RunNow, Look]>([
    ['at work', { is: 'at work' }, GOING],
    ['being paused', { is: 'pausing' }, GOING],
    ['being stopped', { is: 'stopping' }, GOING],
    ['on its way to GitHub', { is: 'sending' }, GOING],
    ['on its way, and GitHub does not answer', { is: 'sending', waits: failure }, GOING],
    ['waiting for the place', { is: 'waiting' }, STILL],
    ['with a question', { is: 'question', question }, look('still', 'question')],
    ['held', { is: 'held', trouble: { why: 'unexpected' } }, BROKE],
    ['held by a limit', { is: 'held', trouble: { why: 'limit', until: AT } }, BROKE],
    ['with something serious left', { is: 'held', trouble: { why: 'serious' } }, BROKE],
    ['paused by the person', { is: 'held', trouble: { why: 'paused' } }, STILL],
    ['ready', { is: 'ready' }, READY],
    ['on GitHub, and not in its list yet', { is: 'opened', number: 3, url }, STILL],
    ['stopped', { is: 'stopped' }, STILL],
  ])('%s', (_, now, expected) => {
    expect(lookOfRun(runIn(now))).toEqual(expected);
  });
});

describe('an idea', () => {
  const working = { is: 'working', first: true } as const;
  it.each<[string, IdeaNow, Look, Partial<IdeaState>?]>([
    ['that Claude reads', { ...working, waits: false }, GOING],
    ['that waits for the place', { ...working, waits: true }, STILL],
    ['held', { is: 'held' }, BROKE, { trouble: { why: 'unexpected' } }],
    ['with a question', { is: 'question', question }, look('still', 'question')],
    ['to read', { is: 'to read', proposal, found: {} }, READY],
    ['that is being created', { is: 'creating', proposal }, GOING],
    ['whose creation waits', { is: 'creating', proposal, waits: { for: 'answer' } }, GOING],
    ['created', { is: 'created', proposal: allCreated }, STILL],
    [
      'of a repository that was taken off',
      { is: 'question', question },
      BROKE,
      { trouble: { why: 'not listed' } },
    ],
  ])('%s', (_, now, expected, more = {}) => {
    expect(lookOfIdea(ideaIn(now, more))).toEqual(expected);
  });
});

describe('a pull request', () => {
  const of = (
    more: Parameters<typeof pull>[1] = {},
    { solving = 'cannot', merge, its = shop }: Partial<Case> = {},
  ) =>
    lookOfPull(
      {
        ...pull(5, more),
        in: its,
        merge: merge && ({ repository: 1, number: 5, commit: 'c', ...merge } as MergeState),
      },
      solving,
    );
  interface Case {
    readonly solving: Solving;
    readonly merge: object;
    readonly its: typeof shop;
  }

  it.each<[string, PullState | undefined, Look]>([
    ['green', { is: 'green', skipped: [] }, READY],
    ['red', RED, BROKE],
    ['with a check that runs', RUNS, GOING],
    [
      'with one that runs and one that has not begun',
      { is: 'waiting', running: ['a'], notStarted: ['b'] },
      GOING,
    ],
    // It may never begin: nothing is known to go on.
    ['with none that has begun', { is: 'waiting', running: [], notStarted: ['b'] }, STILL],
    ['with no required check', { is: 'no required check' }, look('still', 'ready')],
    ['not known', { is: 'unknown', why: 'not read' }, STILL],
    ['into another branch', undefined, STILL],
  ])('by its checks: %s', (_, state, expected) => {
    expect(of({ state })).toEqual(expected);
  });

  it.each<[WaitsFor, Look]>([
    ['your ok', READY],
    ['your approval', READY],
    ['your ok, with no approval', READY],
    ['its state', WELL],
    ['its author', WELL],
    ['a change', WELL],
    ['another approval', WELL],
    ['an update', WELL],
    ['other rules', WELL],
    ['GitHub', WELL],
    ['an answer of GitHub', WELL],
    ['who can write', WELL],
  ])('green, by what it waits for: %s', (waits, expected) => {
    expect(of({ waits })).toEqual(expected);
  });

  it.each<[Solving, Look]>([
    ['can', BROKE],
    ['cannot', BROKE],
    // Its work has a card of its own, which is the one that counts.
    ['at work', STILL],
    ['just updated', STILL],
  ])('in conflict, which Claude %s', (solving, expected) => {
    expect(of({ conflict: 'yes' }, { solving })).toEqual(expected);
  });

  it('is not known once it was updated, whatever the list still says', () => {
    expect(of({ state: RED }, { solving: 'just updated' })).toEqual(STILL);
    expect(of({}, { solving: 'just updated' })).toEqual(STILL);
  });

  it('by its merge', () => {
    expect(of({}, { merge: { is: 'merging' } })).toEqual(GOING);
    expect(of({}, { merge: { is: 'merging', unanswered: failure } })).toEqual(GOING);
    expect(of({}, { merge: { is: 'merged' } })).toEqual(WELL);
    expect(of({}, { merge: NOT_MERGED })).toEqual(BROKE);
    expect(of({ state: RUNS }, { merge: NOT_MERGED })).toEqual(BROKE);
    const solved = { solving: 'at work', merge: NOT_MERGED } as const;
    expect(of({ conflict: 'yes' }, solved)).toEqual(STILL);
  });

  it('is broken, and not for the person, where they cannot put it right', () => {
    const broken = look('broken');
    for (const more of [{ state: RED }, { conflict: 'yes' }] as const) {
      expect(of(more, { its: only('none') })).toEqual(broken);
      expect(of(more, { its: only('write') })).toEqual(BROKE);
      // Who writes a draft is still at it.
      expect(of({ ...more, draft: true })).toEqual(broken);
      expect(of({ ...more, draft: true, mine: true })).toEqual(BROKE);
    }
  });

  it('does not wait for a yes while the rules are to confirm: that comes first', () => {
    expect(of({}, { its: toConfirm })).toEqual(WELL);
    expect(of({}, { its: toConfirm, merge: NOT_MERGED })).toEqual(WELL);
    expect(of({ state: RED }, { its: toConfirm })).toEqual(BROKE);
  });
});

const version = { name: 'v1.0.0', url, at: AT };
const FAILED: ReleaseState = { is: 'failed', url, at: AT };
const AT_WORK: ReleaseState = { is: 'at work', url, since: AT };

describe('one that was merged', () => {
  const of = (
    release: ReleaseState,
    { its = shop, after = [] as readonly ReleaseState[] } = {},
  ) => {
    const all = [...after, release].map((one, at) => merged(9 - at, one));
    const repository = { ...its, merged: all };
    const last = all.at(-1);
    if (!last) throw new Error('none');
    return lookOfMerged({ ...last, in: repository });
  };

  it.each<[string, ReleaseState, Look]>([
    ['out', { is: 'out', version }, WELL],
    ['out with a later one', { is: 'out', version, hadFailed: true }, WELL],
    ['at work', AT_WORK, GOING],
    ['failed', FAILED, BROKE],
    ['failed half way', { ...FAILED, version }, BROKE],
    ['cancelled', { is: 'cancelled', url }, STILL],
    ['ended with nothing', { is: 'nothing', url }, WELL],
    ['not started', { is: 'not started' }, STILL],
    ['by hand', { is: 'by hand' }, STILL],
    ['never', { is: 'never' }, WELL],
    ['not known', { is: 'not known' }, STILL],
  ])('its release: %s', (_, release, expected) => {
    expect(of(release)).toEqual(expected);
  });

  it('failed, and not for the person: with a newer release, or where they cannot write', () => {
    expect(of(FAILED, { after: [AT_WORK] })).toEqual(look('broken'));
    expect(of(FAILED, { its: only('none') })).toEqual(look('broken'));
  });
});

const QUESTION = runIn({ is: 'question', question }, { id: 'q', number: 1 });
const HELD = runIn({ is: 'held', trouble: { why: 'unexpected' } }, { id: 'h', number: 2 });
const DONE = runIn({ is: 'ready' }, { id: 'r', number: 3 });
const WORKS = runIn({ is: 'at work' }, { id: 'w', number: 4 });

const glance = (told: Partial<State>, shown = told.repositories ?? []) => {
  const state = { ...NOTHING, ...told };
  return glanceOf({ state, repositories: shown, runs: state.runs, ideas: state.ideas });
};
const namesOf = ({ turns }: ReturnType<typeof glanceOf>) =>
  turns.map((one) => {
    switch (one.what) {
      case 'run':
        return `run ${one.run.id}`;
      case 'idea':
        return `idea ${one.idea.id}`;
      case 'rules':
        return `rules ${String(one.repository.id)}`;
      default:
        return `${one.what} ${String(one.pull.number)}`;
    }
  });

describe('what waits for the person', () => {
  const all: Partial<State> = {
    repositories: [
      added(1, 'acme/shop', {
        open: open(
          [],
          [
            pull(20, { state: RED }),
            pull(21, { conflict: 'yes' }),
            pull(22),
            pull(23),
            pull(24, { state: RUNS }),
          ],
        ),
        merged: [merged(19, FAILED), merged(18, { is: 'out', version })],
      }),
      { ...added(2, 'acme/site', { open: open([], [pull(30)]), merged: [] }), changes: [change] },
    ],
    runs: [DONE, WORKS, HELD, QUESTION],
    ideas: [
      ideaIn({ is: 'to read', proposal, found: {} }, { id: 'read' }),
      ideaIn({ is: 'held' }, { id: 'held' }),
      ideaIn({ is: 'question', question }, { id: 'asks' }),
      ideaIn({ is: 'working', waits: false, first: true }, { id: 'works' }),
    ],
    toSolve: [{ repository: 1, number: 21 }],
    merges: [{ repository: 1, number: 23, commit: 'c', ...NOT_MERGED }],
  };

  it('is the questions, then what broke, then what is ready, each once', () => {
    expect(namesOf(glance(all))).toEqual([
      ...['run q', 'idea asks'],
      ...['run h', 'pull 23', 'pull 21', 'pull 20', 'release 19', 'rules 2', 'idea held'],
      ...['run r', 'pull 22', 'idea read'],
    ]);
  });

  it('is counted in its station, where the rest is counted apart', () => {
    const { stations } = glance(all);
    expect(stations.work).toEqual({ yours: 3, broken: 0, going: 1, well: 0, colour: 'broken' });
    expect(stations.checks).toEqual({ yours: 2, broken: 0, going: 1, well: 0, colour: 'broken' });
    expect(stations['your ok']).toEqual({
      ...{ yours: 2, broken: 0, going: 0, well: 1, colour: 'broken' },
    });
    expect(stations.merged).toEqual({ yours: 1, broken: 0, going: 0, well: 1, colour: 'broken' });
  });

  it('is of the repositories that are shown', () => {
    expect(namesOf(glance({ ...all, runs: [], ideas: [] }, all.repositories?.slice(1)))).toEqual([
      'rules 2',
    ]);
  });
});

describe('the colour of a station', () => {
  const checks = (...pulls: Parameters<typeof pull>[1][]) =>
    glance({
      repositories: [
        added(1, 'acme/shop', {
          open: open(
            [],
            pulls.map((one, at) => pull(at + 1, one)),
          ),
        }),
      ],
    }).stations;
  const green = { waits: 'another approval' } as const;

  it('is that of its worst card', () => {
    expect(checks(green, { state: RUNS }, { state: RED }).checks.colour).toBe('broken');
    expect(checks(green, { state: RUNS }).checks.colour).toBe('going');
    expect(checks(green).checks.colour).toBe('well');
  });

  it('is none when it only waits for the person, or has nothing that is known', () => {
    expect(checks({}).checks.colour).toBeUndefined();
    expect(checks({})['your ok']).toEqual({ yours: 1, broken: 0, going: 0, well: 0 });
    expect(checks({ state: undefined }).checks.colour).toBeUndefined();
    expect(checks().checks).toEqual({ yours: 0, broken: 0, going: 0, well: 0 });
  });

  it('is red for what is broken and not for the person, which is counted', () => {
    const draft = { draft: true, state: RED } as const;
    expect(checks(draft).checks).toEqual({
      ...{ yours: 0, broken: 1, going: 0, well: 0, colour: 'broken' },
    });
  });

  it('does not count a pull request twice, when its work is at Work', () => {
    const back: RunState = runIn({ is: 'at work' }, { number: 1, ofPull: true });
    const { stations, turns, meanwhile } = glance({
      repositories: [added(1, 'acme/shop', { open: open([], [pull(1, { conflict: 'yes' })]) })],
      runs: [back],
    });
    expect(turns).toEqual([]);
    expect(stations.checks).toEqual({ yours: 0, broken: 0, going: 0, well: 0 });
    expect(stations.work).toMatchObject({ going: 1, colour: 'going' });
    expect(meanwhile.runs).toEqual([back]);
  });

  it('leaves out of Work those that were stopped, and those that are open on GitHub', () => {
    const runs = [runIn({ is: 'stopped' }), runIn({ is: 'opened', number: 3, url })];
    expect(glance({ runs }).stations.work).toEqual({ yours: 0, broken: 0, going: 0, well: 0 });
  });
});

describe('what goes on by itself', () => {
  const trial = { repository: 1, base: 'main', at: AT, steps: [] } as const;

  it('is what Claude is at, and a trial that runs', () => {
    const works = ideaIn({ is: 'working', waits: false, first: true });
    const waits = ideaIn({ is: 'working', waits: true, first: true }, { id: 'b' });
    const { meanwhile } = glance({
      repositories: [shop],
      runs: [WORKS, DONE],
      ideas: [works, waits],
      trial: { ...trial, is: 'running' },
    });
    expect(meanwhile).toEqual({
      ...{ runs: [WORKS], ideas: [works] },
      trial: { ...trial, is: 'running' },
    });
  });

  it('is not a trial that is over, or nothing', () => {
    expect(glance({ trial: { ...trial, is: 'over' } }).meanwhile).toEqual({ runs: [], ideas: [] });
    expect(glance({}).meanwhile).toEqual({ runs: [], ideas: [] });
  });
});

describe('whether all was read', () => {
  const whole = added(1, 'acme/shop', { open: open(), merged: [] });
  const isWhole = (told: Partial<State>) => glance({ repositories: [whole], ...told }).isWhole;

  it('is so when nothing is missing', () => {
    expect(isWhole({})).toBe(true);
    expect(isWhole({ unreadableNext: '/made-up' })).toBe(true);
  });

  it.each<[string, Partial<State>]>([
    ['GitHub cannot be reached', { failure }],
    ['GitHub rests', { restsUntil: AT }],
    ['the profiles', { unreadable: '/made-up' }],
    ['an idea', { unreadableIdeas: '/made-up' }],
    ['the issues at work', { unreadableRun: '/made-up' }],
    ['the journal', { journal: 'damaged' }],
    ['a repository that was not read', { repositories: [whole, shop] }],
    ['a repository that fails', { repositories: [{ ...whole, failure }] }],
    ['its rules', { repositories: [{ ...whole, rulesNotRead: true }] }],
    ['what was merged', { repositories: [added(1, 'acme/shop', { open: open() })] }],
    [
      'the older pull requests',
      { repositories: [{ ...whole, open: open([], [], { pulls: { total: 1, list: [] } }) }] },
    ],
  ])('is not so with one missing: %s', (_, told) => {
    expect(isWhole(told)).toBe(false);
  });

  it('is asked only of what is shown', () => {
    expect(glance({ repositories: [whole, shop] }, [whole]).isWhole).toBe(true);
  });
});
