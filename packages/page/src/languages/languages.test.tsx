import {
  LANGUAGES,
  type IdeaNow,
  type IdeaTrouble,
  type MergedPull,
  type MergeState,
  type MergeTrouble,
  type PullLook,
  type PullState,
  type ReleaseState,
  type RepositoryState,
  type RunNow,
  type RunState,
  type State,
} from '@monster-oven/core';
import type { ComponentProps, ReactElement } from 'react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { ChooseRepository } from '../choose-repository.tsx';
import { draftOf } from '../draft.ts';
import { Factory } from '../factory.tsx';
import { looked } from '../fixtures/looked.ts';
import {
  added,
  AT,
  issue,
  marked as waiting,
  merged,
  NOTHING as EMPTY,
  open,
  pull,
} from '../fixtures/open.ts';
import { allCreated, ideaIn, proposal, question } from '../fixtures/idea.ts';
import { NOT_ASKED, runIn } from '../fixtures/run.ts';
import { shown } from '../fixtures/shown.tsx';
import { IdeaList } from '../idea-list.tsx';
import { IdeaPage } from '../idea-page.tsx';
import { IssuePage } from '../issue-page.tsx';
import { NewIdea } from '../new-idea.tsx';
import { ProfileForm } from '../profile-form.tsx';
import { PullPage } from '../pull-page.tsx';
import { ReleasePage } from '../release-page.tsx';
import { RunPage } from '../run-page.tsx';
import { StartPage } from '../start-page.tsx';
import type { Solving } from '../stop-words.ts';
import { Stopped } from '../stopped.tsx';
import { TrialNotice } from '../trial-notice.tsx';
import { TrialPage, type TrialPageProps } from '../trial-page.tsx';
import { english, type Words } from './english.ts';
import { italian } from './italian.ts';
import { WORDS } from './speak.tsx';

beforeEach(() => {
  vi.useFakeTimers({ now: AT });
});
afterEach(() => {
  vi.useRealTimers();
});

const YESTERDAY = new Date(2026, 11, 30, 9, 5).getTime();

/** Each word with its path, each function called with the arguments that it could have. */
function leavesOf(value: unknown, path = ''): [path: string, words: string][] {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'function') {
    const say = value as (...given: unknown[]) => string;
    return [1, 2].map((many) => [`${path}(${String(many)})`, say(many, many + 1)]);
  }
  return Object.entries(value as object).flatMap(([key, one]) => leavesOf(one, `${path}.${key}`));
}

describe('the languages', () => {
  it.each(LANGUAGES)('call a station by its name also in a sentence: %s', (language) => {
    const { run, station } = WORDS[language];
    expect(run.openedText(300)).toContain(station.checks);
    expect(run.openedText(300)).toContain(station['your ok']);
  });

  it('say each thing, with no word left empty', () => {
    for (const language of LANGUAGES)
      for (const [path, words] of leavesOf(WORDS[language])) expect(words, path).toMatch(/\S/);
  });

  it('have no words in common but those that are the same in both', () => {
    const others = new Map(leavesOf(italian));
    const same = leavesOf(english).filter(([path, words]) => others.get(path) === words);
    expect(same.map(([, words]) => words)).toEqual(['Repository', 'No']);
  });
});

describe('the time that a step took', () => {
  it('is in words, and never more precise than it is', () => {
    const said = [0, 999, 12_999, 65_000, 120_000].map((ms) => [
      english.trial.took(ms),
      italian.trial.took(ms),
    ]);
    expect(said).toEqual([
      ['less than 1 s', 'meno di 1 s'],
      ['less than 1 s', 'meno di 1 s'],
      ['12 s', '12 s'],
      ['1 min 5 s', '1 min e 5 s'],
      ['2 min 0 s', '2 min e 0 s'],
    ]);
  });
});

describe('English', () => {
  const { page, cards, form, glance } = english;

  it('has the right words for none, one and many', () => {
    expect(page.open(0, 0)).toBe('No open issues, no open PRs');
    expect(page.open(1, 1)).toBe('1 open issue, 1 open PR');
    expect(page.open(1118, 2)).toBe('1,118 open issues, 2 open PRs');
    expect(glance.title(1)).toBe('Your turn: 1 thing');
    expect(glance.title(2)).toBe('Your turn: 2 things');
    expect(cards.rest(1)).toBe('Show the other one');
    expect(form.seeChecks(1)).toBe('See the check');
    expect(form.seeChecks(3)).toBe('See the 3 checks');
  });

  it('says how long the last release took only about right', () => {
    const took = ({ merge }: Words) => [0, 1, 4].map(merge.release.lastTook);
    expect(took(italian)).toEqual([
      "L'ultima volta ci ha messo meno di un minuto.",
      "L'ultima volta ci ha messo circa un minuto.",
      "L'ultima volta ci ha messo circa 4 minuti.",
    ]);
    expect(took(english)).toEqual([
      'The last time it took less than a minute.',
      'The last time it took about a minute.',
      'The last time it took about 4 minutes.',
    ]);
  });

  it('writes the time in 24 hours, and the month in letters', () => {
    expect(page.readToday(AT)).toBe('Updated at 14:32');
    expect(page.readOn(YESTERDAY)).toBe('Updated on 30 Dec at 09:05');
    expect(english.limitOver(AT)).toMatch(/ from 14:32\.$/);
    expect(english.limitOver()).toMatch(/ later\.$/);
    expect(english.problemLimit(AT)).toMatch(/ from 14:32\.$/);
    expect(english.problemLimit()).not.toMatch(/\d/);
  });

  it('says how many of the newest are here, and of which repository', () => {
    expect(cards.newest(100, 1118)).toBe('Here are the newest 100 of 1,118');
    expect(cards.newest(100, 1118, 'shop')).toBe('shop: here are the newest 100 of 1,118');
    expect(cards.newest(1, 1118)).toBe('Here is the newest of 1,118');
    expect(cards.newest(0, 3)).toBe('Open but not read: 3');
  });
});

/** The same words between two signs, so that what comes from anywhere else is seen. */
function marked<T>(value: T): T {
  if (typeof value === 'string') return `⟦${value}⟧` as T;
  if (typeof value === 'function') {
    const say = value as unknown as (...given: unknown[]) => string;
    return ((...given: unknown[]) => `⟦${say(...given)}⟧`) as T;
  }
  return Object.fromEntries(
    Object.entries(value as object).map(([key, one]) => [key, marked(one) as unknown]),
  ) as T;
}
const MARKED: Words = marked(english);

/** The words on a page that are not of a language, with those that only a screen reader says. */
function strangers(element: ReactElement): string[] {
  const { html, text } = shown(element, MARKED);
  const names = [...html.matchAll(/ (?:aria-label|placeholder|title|alt)="([^"]*)"/g)];
  return [text, ...names.map(([, name = '']) => name)]
    .flatMap((all) => {
      let left = all;
      while (/⟦[^⟦⟧]*⟧/.test(left)) left = left.replace(/⟦[^⟦⟧]*⟧/g, ' ');
      return left.match(/[\p{L}/]{2,}/gu) ?? [];
    })
    .filter((word, at, words) => words.indexOf(word) === at);
}

const NOTHING = vi.fn();
const read = open(
  [issue(5, 'TITLE'), issue(4, 'TITLE'), issue(3, 'TITLE'), issue(2, 'TITLE'), issue(1, 'TITLE')],
  [
    pull(9, { title: 'TITLE', draft: true }),
    pull(8, { title: 'TITLE', conflict: 'yes', author: undefined }),
    pull(7, { title: 'TITLE', base: 'BRANCH', state: undefined }),
    pull(6, { title: 'TITLE', state: { is: 'red', failed: [{ name: 'TITLE', word: 'FAILURE' }] } }),
  ],
);
const factory = (told: Partial<State> | undefined, wide: boolean) => (
  <Factory
    state={told && { ...EMPTY, ...told }}
    wide={wide}
    chosen={undefined}
    onChoose={NOTHING}
    onAdd={NOTHING}
    onProfile={NOTHING}
    onChecks={NOTHING}
    onTrial={NOTHING}
    onRemove={NOTHING}
    onJournal={NOTHING}
    onNewIdea={NOTHING}
    onIdea={NOTHING}
    onRun={NOTHING}
    onPull={NOTHING}
    seen={new Set()}
    issues={{ onRead: NOTHING, onStart: NOTHING, onMove: NOTHING, onTriage: NOTHING }}
  />
);
const GREEN: PullState = { is: 'green', skipped: ['OTHER'] };
const now = looked();
const changes = [
  { point: 'account', before: 'administrator', after: 'write' },
  { point: 'release', before: { how: 'never' }, after: { is: 'possible', by: ['FILE'] } },
] as const;

describe('every word of a page is of its language', () => {
  const some = [
    added(1, 'acme/shop', { open: read }),
    added(2, 'acme/site', { failure: { kind: 'not found' }, changes }),
    added(3, 'acme/tools', { rulesNotRead: true }),
  ];

  it.each([true, false])('in the factory, wide: %s', (wide) => {
    expect(
      new Set(
        [
          factory({ repositories: some, restsUntil: AT }, wide),
          factory({ repositories: some.slice(0, 1) }, wide),
          factory(
            {
              repositories: some,
              next: [waiting(5, { title: 'TITLE' }), waiting(4, { title: 'TITLE', size: 'short' })],
              changedIssues: [waiting(3, { title: 'TITLE' })],
            },
            wide,
          ),
          factory({ repositories: some, unreadableNext: 'FILE', unreadableRun: 'FILE' }, wide),
          factory(
            {
              repositories: some,
              runs: [runIn({ is: 'at work' }), runIn({ is: 'stopped' }, { ...issue(13, 'TITLE') })],
            },
            wide,
          ),
          factory({ repositories: [] }, wide),
          factory({ repositories: [], unreadable: 'FILE' }, wide),
          factory(undefined, wide),
          ...(['damaged', 'newer', 'unavailable', 'led elsewhere'] as const).map((journal) =>
            factory({ journal }, wide),
          ),
        ].flatMap(strangers),
      ),
    ).toEqual(
      new Set([...(wide ? ['Monster', 'Oven'] : []), 'shop', 'site', 'tools', 'TITLE', 'PR']),
    );
  });

  it('where a repository is chosen', () => {
    const page = (whole: boolean | undefined, problem?: 'signed out') => (
      <ChooseRepository
        mine={whole === undefined ? undefined : { repositories: [], whole }}
        problem={problem && { kind: problem }}
        onChoose={NOTHING}
        onRetry={NOTHING}
        onBack={NOTHING}
      />
    );
    expect(
      [page(undefined), page(true), page(false), page(undefined, 'signed out')].flatMap(strangers),
    ).toEqual([]);
  });

  it.each([false, true])('in the profile, with rules that changed: %s', (changed) => {
    const form = (
      <ProfileForm
        looked={now}
        {...(changed ? { changes } : { toConfirm: true })}
        base={now.facts.base.name}
        draft={draftOf(now)}
        reading={false}
        sending={false}
        onBase={NOTHING}
        onDraft={NOTHING}
        onConfirm={NOTHING}
        onBack={NOTHING}
      />
    );
    const checks = now.facts.checks.list.map(({ name }) => name);
    const told = new Set([...checks, ...now.offered, now.facts.base.name, 'FILE']);
    expect(strangers(form).filter((word) => !told.has(word))).toEqual([]);
  });

  it('in an idea, from its first words to its issues', () => {
    const idea = (now: IdeaNow, trouble?: IdeaTrouble) => (
      <IdeaPage
        idea={ideaIn(now, trouble ? { trouble } : {})}
        repositories={[added(2, 'ACME/OTHER')]}
        names={new Map([[1, 'NAME']])}
        environment="signed out"
        unsent={undefined}
        onEnvironment={NOTHING}
        onUnsent={NOTHING}
        onAct={NOTHING}
        onAdd={NOTHING}
        onBack={NOTHING}
      />
    );
    const found = { a: [{ kind: 'email', text: 'FOUND' }] } as const;
    const one = { ...proposal, issues: proposal.issues.slice(0, 1) };
    const pages = [
      <NewIdea
        repositories={[added(1, 'acme/shop')]}
        names={new Map()}
        environment="not prepared"
        asks
        draft={{ id: 'made-up', text: '' }}
        onDraft={NOTHING}
        onEnvironment={NOTHING}
        onBegin={NOTHING}
        onBack={NOTHING}
      />,
      <NewIdea
        repositories={[added(1, 'ACME/SHOP')]}
        names={new Map([[1, 'NAME']])}
        environment="ready"
        asks={false}
        draft={{ id: 'made-up', repository: 1, text: '' }}
        onDraft={NOTHING}
        onEnvironment={NOTHING}
        onBegin={NOTHING}
        onBack={NOTHING}
      />,
      idea({ is: 'working', waits: false, first: true }),
      idea({ is: 'working', waits: false, first: false, change: 'CHANGE' }),
      idea({ is: 'held' }),
      idea({ is: 'held' }, { why: 'signed out' }),
      idea({ is: 'held' }, { why: 'not listed' }),
      idea({ is: 'creating', proposal }, { why: 'not listed' }),
      ...(['answer', 'certainty'] as const).map((why) =>
        idea({ is: 'creating', proposal, waits: { for: why } }),
      ),
      idea({
        ...{ is: 'creating', proposal },
        waits: { for: 'github', failure: { kind: 'no network' } },
      }),
      idea({ is: 'question', question }),
      idea({ is: 'to read', proposal, found: {} }),
      idea({ is: 'to read', proposal: one, found: {} }),
      idea({ is: 'creating', proposal: one }),
      idea({ is: 'created', proposal: { ...allCreated, issues: allCreated.issues.slice(0, 1) } }),
      idea({ is: 'to read', proposal, found }),
      idea({ is: 'creating', proposal }),
      idea({ is: 'created', proposal: allCreated }),
      <IdeaList ideas={[ideaIn({ is: 'held' })]} names={undefined} onOpen={NOTHING} />,
    ];
    const words = pages.flatMap(strangers).filter((word) => word !== word.toUpperCase());
    // Of the made-up text, which is there to be seen as text.
    expect(new Set(words)).toEqual(new Set(['now', '/b', 'script', '/script', 'lt', 'gt']));
  });

  it('where an issue is read', () => {
    const here = { ...issue(5, 'TITLE'), repository: 1 };
    const read = { ...here, seen: 'made-up', body: 'TEXT', mine: true, closedBy: [6] };
    const page = (told: ComponentProps<typeof IssuePage>['told'], atWork?: string) => (
      <IssuePage
        issue={here}
        told={told}
        next={[waiting(4, { title: 'TITLE' })]}
        changed={[]}
        names={new Map([[1, 'NAME']])}
        atWork={atWork}
        onStart={NOTHING}
        onChoose={NOTHING}
        onAgain={NOTHING}
        onBack={NOTHING}
      />
    );
    const pages = [
      page(undefined),
      page({ problem: { kind: 'not open' } }),
      page({ value: read }),
      page({ value: read }, 'TITLE'),
      page({ value: { ...read, body: '', mine: false } }),
      page({ value: { ...read, mine: false, author: 'AUTHOR' } }),
    ];
    expect(new Set(pages.flatMap(strangers))).toEqual(new Set(['TITLE', 'TEXT', 'NAME']));
  });

  it('where the checks of a repository are chosen and tried', () => {
    const repository = { id: 1, ownChecks: ['NAME'] };
    const page = (change: Partial<TrialPageProps>) => (
      <TrialPage
        repository={repository}
        name="NAME"
        trial={undefined}
        environment="not prepared"
        told={undefined}
        onLook={NOTHING}
        onConfirm={NOTHING}
        onTry={NOTHING}
        onStop={NOTHING}
        onChange={NOTHING}
        onEnvironment={NOTHING}
        onBack={NOTHING}
        {...change}
      />
    );
    const scripts = [{ name: 'NAME', runs: 'TEXT' }];
    const all = ['waiting', 'running', 'green', 'red', 'too long', 'unclear', 'not run'] as const;
    const steps = [
      { what: 'copy', is: 'green', ms: 1 },
      { what: 'packages', is: 'red', ms: 70_000, printed: 'TEXT' },
      ...all.map((is) => ({ what: 'check', name: is.toUpperCase(), is }) as const),
    ] as const;
    const trial = { at: YESTERDAY, repository: 1, base: 'BRANCH', commit: 'ABCDEFGH', steps };
    const pages = [
      page({}),
      page({ view: 'choice' }),
      page({ view: 'choice', told: { value: { is: 'there', scripts, supposed: [] } } }),
      page({ view: 'choice', told: { value: { is: 'there', scripts: [], supposed: [] } } }),
      page({ view: 'choice', told: { value: { is: 'not node' } } }),
      page({ view: 'choice', told: { problem: { kind: 'no network' } } }),
      ...(['running', 'stopping', 'over'] as const).map((is) => page({ trial: { ...trial, is } })),
      page({ trial: { ...trial, is: 'over', trouble: { why: 'too large' } } }),
      page({ cut: { repository: 1, at: AT } }),
      <TrialNotice key="notice" trial={{ ...trial, is: 'running' }} name="NAME" onOpen={NOTHING} />,
    ];
    const words = pages.flatMap(strangers).filter((word) => word !== word.toUpperCase());
    expect(words).toEqual([]);
  });

  describe('from the yes to a pull request to the version that holds it', () => {
    const version = { name: '1.0.0-beta.1', url: 'https://made.up', at: AT };
    const releases: readonly ReleaseState[] = [
      { is: 'out', version },
      { is: 'out', version: { ...version, name: '1.0.0' } },
      { is: 'out', version, hadFailed: true },
      { is: 'at work', url: 'https://made.up', since: AT },
      { is: 'failed', url: 'https://made.up', at: AT },
      { is: 'failed', url: 'https://made.up', at: AT, version },
      { is: 'cancelled', url: 'https://made.up' },
      { is: 'nothing', url: 'https://made.up' },
      ...(['not started', 'by hand', 'never', 'not known'] as const).map((is) => ({ is })),
    ];
    const list = releases.map((release, at) => merged(20 - at, release, { title: 'TITLE' }));
    const shop = added(1, 'acme/shop', { open: open([], [pull(1, { title: 'TITLE' })]) });
    const merge = { repository: 1, number: 1, commit: 'made-up' } as const;
    const troubles: readonly MergeTrouble[] = [
      ...([
        ...['other commit', 'its state', 'an update', 'closed', 'merged already', 'to confirm'],
        ...[
          'not told',
          'its author',
          'a change',
          'your approval',
          'another approval',
          'GitHub',
          'other rules',
        ],
        ...[
          'an answer of GitHub',
          'who can write',
          'refused',
          'cut',
          'unexpected',
          'another account',
        ],
      ].map((why) => ({ why })) as MergeTrouble[]),
      { why: 'refused', said: 'SAID' },
      { why: 'github', failure: { kind: 'no network' } },
    ];
    const look = (change: Partial<PullLook> = {}): PullLook => ({
      pull: { ...pull(1, { title: 'TITLE', state: GREEN }), commit: 'COMMIT' },
      toRead: { body: '', files: 2, changedAt: AT, closing: [{ number: 3, title: 'TITLE' }] },
      ...{
        required: ['NAME', 'OTHER'],
        round: true,
        comesOut: 'beta',
        account: 'ACCOUNT',
        ...change,
      },
    });
    const page = (
      change?: Partial<PullLook>,
      trouble?: MergeTrouble,
      other?: string,
      solving: Solving = 'can',
    ) => (
      <PullPage
        {...{ repository: shop, name: 'shop', number: 1, told: { value: look(change) } }}
        {...{ trouble, other, solving, environment: 'ready' }}
        {...{ onEnvironment: NOTHING, onSolve: NOTHING }}
        {...{ onMerge: NOTHING, onAgain: NOTHING, onRules: NOTHING, onBack: NOTHING }}
      />
    );
    const release = (
      repository: RepositoryState,
      one: MergedPull | undefined,
      asked?: MergeState,
    ) => (
      <ReleasePage
        {...{ repository, name: 'shop', pull: one ?? pull(1, { title: 'TITLE' }), merged: one }}
        {...{ merge: asked, onIdea: NOTHING, onBack: NOTHING }}
      />
    );
    const onlyKnown = (pages: readonly ReactElement[]) => {
      const known = ['Monster', 'Oven', 'TITLE', 'shop', 'acme/shop', 'PR', 'beta'];
      const found = pages.flatMap(strangers);
      expect(found).toContain('TITLE');
      expect(found.filter((word) => !known.includes(word))).toEqual([]);
    };

    it.each(list.map((one) => [one.release.is, one] as const))('a release: %s', (_, one) => {
      const byItself = { how: 'by itself', workflow: 'FILE' } as const;
      const choices = { ...shop.profile.choices, release: byItself };
      const its = { ...shop, profile: { ...shop.profile, choices }, merged: [one] };
      onlyKnown([release(its, one), factory({ repositories: [its] }, true)]);
    });

    it('a merge at work', () => {
      onlyKnown([
        release(shop, undefined, { ...merge, is: 'merging', since: AT }),
        release(shop, undefined, { ...merge, is: 'merging', unanswered: { kind: 'no network' } }),
        factory({ repositories: [shop], merges: [{ ...merge, is: 'merging', since: AT }] }, true),
      ]);
    });

    it.each(troubles.map((trouble) => [trouble.why, trouble] as const))(
      'a stop: %s',
      (_, trouble) => {
        const stopped = { ...merge, is: 'not merged', trouble } as const;
        onlyKnown([factory({ repositories: [shop], merges: [stopped] }, true), page({}, trouble)]);
      },
    );

    it.each(['can', 'cannot', 'at work'] as const)('one in conflict: %s', (solving) => {
      const clash = { ...pull(1, { title: 'TITLE', conflict: 'yes' }), commit: 'COMMIT' };
      onlyKnown([page({ pull: clash, whyNot: 'its state' }, undefined, undefined, solving)]);
    });

    it('one that was updated after it was opened', () => {
      const solved = [
        { files: ['FILE'], words: 'TEXT' },
        { files: [], words: 'TEXT' },
      ];
      const at = AT;
      const pages = [page({ updated: { at, solved, left: ['TEXT'] } })];
      pages.push(page({ updated: { at, solved: [], left: [] } }));
      expect(new Set(pages.flatMap(strangers))).toEqual(new Set([...strangers(page()), 'TEXT']));
    });

    it('the page that is read before the yes', () => {
      onlyKnown([
        ...(['beta', 'version', 'nothing', 'not known', 'by hand', 'never'] as const).map(
          (comesOut) => page({ comesOut, round: false, required: [] }),
        ),
        page(),
        page({}, undefined, 'PR 2'),
      ]);
    });
  });

  it('before an issue starts, and while Claude does it', () => {
    const start = (change: Partial<ComponentProps<typeof StartPage>>) => (
      <StartPage
        issue={waiting(5, { title: 'TITLE', size: 'short' })}
        {...{ name: 'NAME', isNext: true, whyNot: undefined }}
        {...{ there: undefined, closedBy: [] }}
        {...{ onBegin: NOTHING, onRead: NOTHING, onChecks: NOTHING, onProfile: NOTHING }}
        {...{ onEnvironment: NOTHING, onBack: NOTHING }}
        environment="signed out"
        {...change}
      />
    );
    const run = (now: RunNow, more?: Partial<RunState>) => (
      <RunPage
        run={runIn(now, more)}
        {...{ name: 'NAME', environment: 'signed out', told: undefined, ...NOT_ASKED }}
        {...{ written: more?.unsent ?? '', isBusy: true }}
        {...{ onEnvironment: NOTHING, onAct: NOTHING, onLines: NOTHING, onBack: NOTHING }}
      />
    );
    const is = 'running' as const;
    const steps = [
      ...(
        [
          ...(['copy', 'packages', 'test', 'fails', 'change'] as const),
          ...(['review', 'fails again', 'text'] as const),
        ] as const
      ).map((what) => ({ what, is })),
      ...(['before', 'after', 'last'] as const).map((what) => ({ what, name: 'NAME', is })),
    ] as const;
    const files = [
      { path: 'FILE', is: 'changed', added: 1, removed: 1 },
      { path: 'FILE2', is: 'new', odd: true },
    ] as const;
    const held = { is: 'held' } as const;
    const finding = { where: 'FILE', what: 'TEXT', why: 'TEXT', serious: true } as const;
    const review = {
      findings: [
        { ...finding, is: 'left' },
        { ...finding, is: 'fixed' },
      ],
      notTried: 'TEXT',
    } as const;
    const gaveUp = { why: 'blocked', words: 'TEXT' } as const;
    const twice = { why: 'failed twice', of: 'checks red' } as const;
    const moved = 'on the new base';
    const request = { text: 'TEXT', answer: { words: 'TEXT', notTried: 'TEXT' } };
    const ready = { canAsk: true, out: { branch: 'NAME', found: [], account: 'NAME' } } as const;
    const pages = [
      start({}),
      start({ isNext: false }),
      start({ isNext: false, closedBy: [6] }),
      start({ whyNot: 'no checks' }),
      start({ whyNot: 'no names' }),
      start({ whyNot: 'not ready' }),
      start({ there: runIn({ is: 'stopped' }) }),
      ...(['text', 'base', 'checks', 'trouble'] as const).map((cannot) =>
        start({ there: runIn({ is: 'stopped', cannot }, { files }) }),
      ),
      run({ is: 'at work' }, { steps, files, again: true }),
      run({ is: 'at work' }),
      run({ is: 'waiting' }),
      run({ is: 'pausing' }),
      run({ is: 'stopping' }),
      run({ is: 'stopped' }, { files }),
      run({ is: 'ready' }, { files, review, pull: { title: 'TITLE', body: 'TEXT' } }),
      run({ is: 'ready' }, { review: { findings: [], notTried: '' } }),
      run({ is: 'ready' }, { ...ready, asked: [request, { ...request, files }], back: moved }),
      run({ is: 'ready' }, { ...ready, asked: [{ ...request, files: [] }], back: moved }),
      run(
        { is: 'ready' },
        { files: [{ ...files[0], added: 900 }], review, asked: [{ ...request, files }] },
      ),
      run({ is: 'ready' }, { ...ready, unsent: 'TEXT', wentBack: 'as it was' }),
      run({ is: 'ready' }, { ...ready, unsent: 'TEXT', wentBack: moved }),
      run(
        { is: 'at work' },
        { steps: [{ what: 'asked', is }, ...steps], spent: 1, asked: [request] },
      ),
      run({ is: 'at work' }, { wentBack: moved }),
      run({ is: 'waiting' }, { asked: [request], back: moved }),
      run({ ...held, trouble: twice }, { asked: [request], back: moved }),
      run({ ...held, trouble: { ...twice, words: 'TEXT' } }, { steps: [{ what: 'why', is }] }),
      run({ ...held, trouble: twice }, { steps: [{ what: 'why', is: 'stopped' }] }),
      run({ ...held, trouble: { why: 'serious' } }, { review }),
      run({ ...held, trouble: { why: 'signed out' } }),
      run({ ...held, trouble: { why: 'gave up', gaveUp } }),
      run({ ...held, trouble: { why: 'protected', files: ['FILE'] } }),
      run({ ...held, trouble: { why: 'failed twice', of: 'test passes' } }),
    ];
    const words = pages.flatMap(strangers).filter((word) => word !== word.toUpperCase());
    expect(words).toEqual([]);
  });

  it('when the engine is not there', () => {
    for (const why of ['failed', 'lost'] as const)
      expect(strangers(<Stopped why={why} onStart={NOTHING} />)).toEqual([]);
  });
});
