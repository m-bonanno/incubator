import type { State } from '@monster-oven/core';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Factory } from './factory.tsx';
import { added, issue, NOTHING, open, pull } from './fixtures/open.ts';
import { ideaIn } from './fixtures/idea.ts';
import { runIn } from './fixtures/run.ts';
import { shown, turnsOf } from './fixtures/shown.tsx';
import { english } from './languages/english.ts';
import { italian } from './languages/italian.ts';

type Back = ComponentProps<typeof Factory>['back'];
const page = (
  told: Partial<State>,
  {
    wide = true,
    words = italian,
    back = undefined as Back,
    chosen = undefined as number | undefined,
  } = {},
) => {
  const { html, text } = shown(
    <Factory
      {...{
        state: { ...NOTHING, ...told },
        wide,
        chosen,
        back,
        seen: new Set<string>(),
      }}
      {...{ onChoose: vi.fn(), onAdd: vi.fn(), onProfile: vi.fn(), onChecks: vi.fn() }}
      {...{ onRemove: vi.fn(), onJournal: vi.fn(), onNewIdea: vi.fn(), onIdea: vi.fn() }}
      {...{ onRun: vi.fn(), onTrial: vi.fn(), onPull: vi.fn() }}
      issues={{ onRead: vi.fn(), onStart: vi.fn(), onMove: vi.fn(), onTriage: vi.fn() }}
    />,
    words,
  );
  return { html, text, turns: turnsOf(html) };
};
const shop = (...[issues = [], pulls = []]: Partial<Parameters<typeof open>>) =>
  added(1, 'acme/shop', { open: open(issues, pulls), merged: [] });
const red = (...names: readonly string[]) =>
  pull(62, {
    mine: true,
    state: { is: 'red', failed: names.map((name) => ({ name, word: 'FAILURE' })) },
  });
const PRIMARY = /<button[^>]*data-variant="primary"/g;

describe('what waits for the person', () => {
  it('is at the same place when nothing does, and says what Claude does and what to do', () => {
    const { text, turns } = page({ repositories: [shop([issue(1, 'Water it')])] });
    expect(turns).toBe(
      "Adesso niente tocca a te Quando qualcosa ti aspetta, lo trovi qui. Claude adesso non sta lavorando. Per iniziare, leggi un'issue qui sotto.",
    );
    expect(text.indexOf(turns)).toBeLessThan(text.indexOf("Quello che c'è da fare"));
    // With no issue there is none to read.
    expect(page({ repositories: [shop()] }).turns).toMatch(/non sta lavorando\.$/);
  });

  it('sends the person to nothing else while something waits', () => {
    const { turns } = page({ repositories: [shop([issue(1, 'Water it')], [red('Tests')])] });
    expect(turns).toMatch(/Claude adesso non sta lavorando\.$/);
  });

  it('says that Claude works elsewhere when it does, and not that it does nothing', () => {
    const repositories = [
      shop([issue(1, 'Water it')]),
      added(2, 'acme/site', { open: open([], []), merged: [] }),
    ];
    const runs = [{ ...runIn({ is: 'at work' }), repository: 2, name: 'acme/site' }];
    const ideas = [{ ...ideaIn({ is: 'working', waits: false, first: true }), repository: 2 }];
    for (const told of [{ runs }, { ideas }]) {
      const { turns } = page({ repositories, ...told }, { chosen: 1 });
      expect(turns).toMatch(/Claude sta lavorando in un altro repository\.$/);
    }
  });

  it('names the repository of what is left of one that was taken off', () => {
    const gone = { repository: 9, name: 'acme/garden' };
    const runs = [{ ...runIn({ is: 'ready' }), ...gone }];
    const ideas = [{ ...ideaIn({ is: 'held' }), ...gone }];
    const { turns } = page({ repositories: [shop()], runs, ideas });
    expect(turns).toContain('acme/garden #');
    expect(turns).toContain("acme/garden, Un'idea");
    // With one repository its own name is the title of the page.
    const own = page({
      repositories: [shop()],
      runs: [{ ...runIn({ is: 'ready' }), repository: 1 }],
    });
    expect(own.turns).not.toContain('shop');
  });

  it('never says that nothing does when something could not be read', () => {
    const told: readonly Partial<State>[] = [
      { repositories: [shop(), added(2, 'acme/site')] },
      { repositories: [shop()], unreadableRun: 'C:/made-up/run.json' },
      { repositories: [shop()], unreadableIdeas: 'C:/made-up/ideas' },
    ];
    for (const one of told) {
      const { turns } = page(one);
      expect(turns).toMatch(/^In quello che ho potuto leggere, niente tocca a te/);
      // What cannot be read can be at work.
      expect(turns).not.toContain('non sta lavorando');
    }
  });

  it.each([
    [[], 'Un controllo non passa. Su GitHub leggi perché'],
    [['Tests'], '«Tests» non passa. Su GitHub leggi perché'],
    [['Tests', 'Lint'], 'Non passano Tests, Lint. Su GitHub leggi perché'],
    [['A', 'B', 'C', 'D', 'E'], 'Non passano A, B, C e altri 2. Su GitHub leggi perché'],
  ])('names the checks that failed: %j', (names, words) => {
    const { html, turns } = page({ repositories: [shop([], [red(...names)])] });
    expect(turns).toContain(`${words} PR 62, nei «Controlli» Vedi cosa è fallito`);
    expect(html).toContain('href="https://github.com/acme/shop/pull/62/checks"');
  });

  it('shows three, and a button for the others, whose number the title has', () => {
    const pulls = (many: number) => Array.from({ length: many }, (_, at) => pull(at + 1));
    const of = (many: number) => page({ repositories: [shop([], pulls(many))] }).turns;
    expect(of(3)).not.toContain('Mostra');
    expect(of(4)).toMatch(/^Tocca a te: 4 cose /);
    expect(of(4)).toContain("Mostra l'altra");
    expect(of(6).match(/È pronta/g)).toHaveLength(3);
    expect(of(6)).toContain('Mostra le altre 3');
  });

  it('has the only full buttons of the page, and a new idea has one when nothing waits', () => {
    const ready = { runs: [runIn({ is: 'ready' })] };
    const filled = (told: Partial<State>) =>
      (page({ repositories: [shop()], ...told }).html.match(PRIMARY) ?? []).length;
    expect(filled({})).toBe(1);
    expect(filled(ready)).toBe(1);
    expect(filled({ ...ready, repositories: [shop([], [pull(1)])] })).toBe(2);
  });

  it('has not what is broken and for somebody else, which its station still shows first', () => {
    const { state } = red('Tests');
    const theirs = pull(62, { draft: true, ...(state && { state }) });
    const { html, text, turns } = page({
      repositories: [shop([], [pull(70), pull(71, { waits: 'an update' }), theirs])],
    });
    expect(turns).toMatch(/^Tocca a te: 1 cosa Controlli passati Change 70/);
    expect(text).toMatch(
      /provate da GitHub 1 non va 1 a posto Un controllo è fallito Bozza Change 62/,
    );
    expect(html).toMatch(
      /<li[^>]*--color-red-30[^>]* id="checks"|<li[^>]* id="checks"[^>]*--color-red-30/,
    );
  });

  it('says beside its title how many things go on, as they can be out of the first screen', () => {
    const waits = pull(5, { state: { is: 'waiting', running: ['Tests'], notStarted: [] } });
    const runs = [runIn({ is: 'at work' })];
    const { turns } = page({ repositories: [shop([], [red('Tests'), waits])], runs });
    expect(turns).toMatch(/^Tocca a te: 1 cosa 2 in corso Un controllo è fallito /);
    // With nothing above them they are near enough.
    expect(page({ repositories: [shop([], [waits])], runs }).turns).not.toContain('2 in corso');
  });

  it('has the same words when the window is narrow', () => {
    const told = {
      repositories: [shop([], [red('Tests'), pull(1)])],
      runs: [runIn({ is: 'at work' })],
    };
    expect(page(told, { wide: false }).turns).toBe(page(told).turns);
  });

  it('is said in English too', () => {
    const waits = pull(5, { state: { is: 'waiting', running: ['Tests'], notStarted: [] } });
    const runs = [runIn({ is: 'at work' }, { title: 'Water it' })];
    const { turns } = page(
      { repositories: [shop([], [red('Tests'), waits])], runs },
      { words: english },
    );
    expect(turns).toBe(
      'Your turn: 1 thing 2 under way A check failed Change 62 “Tests” does not pass. On GitHub you read why PR 62, in “Checks” See what failed Meanwhile Under way Water it Open 1 PR in the checks',
    );
  });
});

describe('the focus, when the person comes back', () => {
  const focused = (told: Partial<State>, back: Back) =>
    page({ repositories: [shop([], [pull(62)])], ...told }, { back }).html.match(
      /<button[^>]*autofocus[^>]*>/g,
    );

  it('goes to the button at the top of what waits or goes on', () => {
    const run = { repository: 1, number: 12 };
    for (const now of [{ is: 'ready' }, { is: 'at work' }] as const) {
      const [button, ...others] = focused({ runs: [runIn(now)] }, { run }) ?? [];
      expect(button).toMatch(/aria-label="(Leggi, poi mandala: TITLE|Apri il lavoro su «TITLE»)"/);
      expect(others).toEqual([]);
    }
    expect(focused({}, { pull: { repository: 1, number: 62 } })?.[0]).toContain(
      'Leggi, poi unisci',
    );
    expect(focused({}, { pull: { repository: 1, number: 63 } })).toBeNull();
  });
});

describe('the way from the top to a station', () => {
  it('is a link for what goes on there, and the station is there', () => {
    const waits = pull(5, { state: { is: 'waiting', running: ['Tests'], notStarted: [] } });
    const { html, turns } = page({ repositories: [shop([], [waits])] });
    expect(turns).toMatch(/Intanto 1 PR nei controlli$/);
    expect(html).toContain('href="#checks"');
    expect(html).toMatch(/<li[^>]* id="checks"/);
  });
});
