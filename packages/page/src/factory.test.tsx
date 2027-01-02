import type { State, Trial } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Factory } from './factory.tsx';
import { ideaIn, question } from './fixtures/idea.ts';
import { added, AT, issue, marked, NOTHING, open, pull } from './fixtures/open.ts';
import { runIn } from './fixtures/run.ts';
import { shown, textOf, turnsOf } from './fixtures/shown.tsx';
import type { Issue } from './to-start.ts';

const NAMES = ['Issue', 'Preparazione', 'Lavoro', 'Controlli', 'Il tuo OK', 'Unite e rilasciate'];
const CONTROLS = /<(button|a|input|select|textarea)[ >]/g;
const RULES = /Secondo le regole che hai confermato/g;

beforeEach(() => {
  vi.useFakeTimers({ now: AT });
});
afterEach(() => {
  vi.useRealTimers();
});

function factory(
  told: Partial<State> | undefined,
  {
    chosen,
    wide = true,
    trialSeen,
    seen = new Set<string>(),
    put,
    version,
  }: {
    readonly chosen?: number;
    readonly wide?: boolean;
    readonly trialSeen?: number;
    readonly seen?: ReadonlySet<string>;
    readonly put?: Issue;
    readonly version?: string;
  } = {},
) {
  const state = told && { ...NOTHING, ...told };
  const { html, text } = shown(
    <Factory
      state={state}
      wide={wide}
      chosen={chosen}
      onChoose={vi.fn()}
      onAdd={vi.fn()}
      onProfile={vi.fn()}
      onChecks={vi.fn()}
      trialSeen={trialSeen}
      onTrial={vi.fn()}
      onRemove={vi.fn()}
      onJournal={vi.fn()}
      onNewIdea={vi.fn()}
      onIdea={vi.fn()}
      onRun={vi.fn()}
      onPull={vi.fn()}
      seen={seen}
      put={put}
      version={version}
      issues={{ onRead: vi.fn(), onStart: vi.fn(), onMove: vi.fn(), onTriage: vi.fn() }}
    />,
  );
  const [, list = ''] = /<ol[^>]*>(.*)<\/ol>/s.exec(html) ?? [];
  const [, nav = ''] = /<nav[^>]*>(.*)<\/nav>/s.exec(html) ?? [];
  const [, header = ''] = /<header[^>]*>(.*)<\/header>/s.exec(html) ?? [];
  return {
    html,
    text,
    nav: textOf(nav),
    header: textOf(header),
    turns: turnsOf(html),
    controls: html.match(CONTROLS)?.length ?? 0,
    // Each has one heading, and lists of its own inside. What is hidden is only drawn.
    stations: list
      .replace(/<li[^>]*aria-hidden="true".*?<\/li>/gs, '')
      .split(/<h2(?=[ >])/)
      .slice(1)
      .map((station) => textOf(`<h2${station}`)),
  };
}
const station = (page: ReturnType<typeof factory>, name: string) =>
  page.stations[NAMES.indexOf(name)] ?? '';

const read = open([issue(25, 'Fix <b>it</b>'), issue(24, 'Add it')], [pull(62)]);
const shop = added(1, 'acme/shop', { open: read });
const site = added(2, 'acme/site', {
  open: open([issue(3, 'Draw it')], [pull(9, { conflict: 'yes' })]),
});

describe('the checks that run', () => {
  const trial: Trial = {
    ...{ repository: 1, base: 'main', at: AT, is: 'running' },
    steps: [
      { what: 'packages', is: 'green' },
      { what: 'check', name: 'lint', is: 'running' },
    ],
  } as const;
  const over = {
    ...trial,
    is: 'over',
    steps: [{ what: 'check', name: 'lint', is: 'red' }],
  } as const;
  const repositories = [shop, site];

  it('are told on the board, also of another repository, with a way to them', () => {
    for (const chosen of [1, 2]) {
      const { html, turns } = factory({ repositories, trial }, { chosen });
      expect(turns).toMatch(/Intanto In corso I controlli di shop.*lint Vedili/);
      expect(html).toContain('aria-label="Vedili: I controlli di shop"');
    }
  });

  it('are told when they end, until the person has seen them', () => {
    const { text } = factory({ repositories, trial: over });
    expect(text).toContain("I controlli di shop C'è del rosso Vedili");
    expect(factory({ repositories, trial: over }, { trialSeen: AT }).text).not.toContain('Vedili');
    // What was seen is the one before.
    expect(factory({ repositories, trial: over }, { trialSeen: AT - 1 }).text).toContain('Vedili');
  });

  it('are not there when none was tried', () => {
    expect(factory({ repositories }).text).not.toContain('I controlli di');
  });
});

describe('the factory with no repository', () => {
  const page = factory({ repositories: [] });

  it('asks for the first one, with one control beside the language', () => {
    expect(page.html).toMatch(/<h1[^>]*>Aggiungi il primo repository<\/h1>/);
    expect(page.controls).toBe(2);
    expect(page.html).not.toMatch(/aria-disabled="true"| disabled/);
  });

  it('shows the six steps in their order, and claims nothing of them', () => {
    const at = NAMES.map((name) => page.text.indexOf(` ${name} `));
    expect(at.every((place) => place > 0)).toBe(true);
    expect(at).toEqual(at.toSorted((a, b) => a - b));
    expect(page.text).not.toMatch(/Niente qui|Nessun|Letto|\d/);
  });

  it('says which steps do not work yet, and what a PR is', () => {
    const parts = page.text.split(new RegExp(` (?:${NAMES.join('|')}) `)).slice(1);
    expect(parts.map((part) => part.includes("Questa parte non c'è ancora"))).toEqual([
      false,
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(page.text).toContain('le sue PR (le modifiche proposte)');
  });
});

describe('the sidebar', () => {
  it('says the version of an installed app, and nothing where there is none', () => {
    expect(factory(NOTHING, { version: '1.0.0-beta.18' }).nav).toContain('Versione 1.0.0-beta.18');
    expect(factory(NOTHING).nav).not.toContain('Versione');
  });

  it('has all, each repository, and how many things wait for the person there', () => {
    const page = factory({ repositories: [shop, site] });
    expect(page.nav).toBe(
      'Monster Oven Tutti 2 , Tocca a te: 2 cose shop 1 , Tocca a te: 1 cosa site 1 , Tocca a te: 1 cosa Aggiungi un repository Italiano',
    );
    expect(page.html.match(/aria-current="page"/g)).toHaveLength(1);
  });

  it('has the language, whatever can be read, wide and narrow', () => {
    for (const wide of [true, false])
      for (const state of [{ repositories: [shop] }, { repositories: [] }, undefined])
        expect(factory(state, { wide }).html).toMatch(
          /<nav.*aria-label="Lingua: Italiano".*<\/nav>/s,
        );
  });

  it('has no "Tutti" with one repository', () => {
    expect(factory({ repositories: [shop] }).nav).toBe(
      'Monster Oven shop 1 , Tocca a te: 1 cosa Aggiungi un repository Italiano',
    );
  });

  it('is a list to choose from when the window is narrow', () => {
    const page = factory({ repositories: [shop, site] }, { wide: false });
    expect(page.nav).not.toContain('Aggiungi un repository');
    expect(page.html).toMatch(/<nav.*role="combobox".*aria-label="Aggiungi un repository"/s);
  });
});

describe('the heading', () => {
  it('says which one it is, how many are open and when it was read', () => {
    const page = factory({ repositories: [shop, site] }, { chosen: 2 });
    expect(page.html).toMatch(/<h1[^>]*>site<\/h1>/);
    expect(page.header).toBe('site 1 issue aperta, 1 PR aperta Aggiornato alle 14:32 Nuova idea');
    expect(page.html).toMatch(/aria-label="Azioni per acme\/site"/);
  });

  it('is of all together until one is chosen, with no profile to open', () => {
    const page = factory({ repositories: [shop, site] });
    expect(page.header).toBe(
      'Tutti i repository 3 issue aperte, 2 PR aperte Aggiornato alle 14:32 Nuova idea',
    );
    expect(page.html).not.toContain('Azioni per');
  });

  it('names what was not read', () => {
    const { header } = factory({ repositories: [shop, added(2, 'acme/site')] });
    expect(header).toContain('Non ancora letto: site');
    expect(factory({ repositories: [added(2, 'acme/site')] }).header).toBe(
      'site Non ancora letto Nuova idea',
    );
  });
});

describe('the stations', () => {
  it('have the issues in the first and the pull requests in the fourth', () => {
    const page = factory({ repositories: [shop] });
    expect(page.stations.map((text) => text.slice(0, text.indexOf(' ')))).toEqual(
      NAMES.map((name) => name.split(' ')[0]),
    );
    expect(station(page, 'Issue')).toBe(
      "Issue Quello che c'è da fare 2 non iniziate Prossime Ancora nessuna. Scegline una qui sotto. Da valutare Leggine una: da lì la inizi, o la metti in «Prossime». Fix <b>it</b> #25 Leggi, poi inizia Add it #24 Leggi, poi inizia",
    );
    expect(station(page, 'Il tuo OK')).toBe(
      'Il tuo OK Niente si unisce senza di te 1 per te Tocca a te Controlli passati Change 62 PR 62, di made-up-person ' +
        'Secondo le regole che hai confermato e quelle che GitHub ha adesso, rilette circa ogni cinque minuti.',
    );
    expect(page.html).toMatch(/<a[^>]* href="https:\/\/github.com\/acme\/shop\/issues\/25"/);
    expect(page.html.match(/target="_blank"/g)).toHaveLength(3);
    expect(page.html).toMatch(/<button[^>]*aria-label="Leggi, poi unisci: PR 62"/);
  });

  it('say which of them are not there yet, and which are empty', () => {
    const page = factory({
      repositories: [added(1, 'acme/shop', { open: open(), merged: [] })],
    });
    expect(station(page, 'Preparazione')).toMatch(/Questa parte non c'è ancora\.$/);
    expect(station(page, 'Lavoro')).toMatch(/Niente qui$/);
    expect(station(page, 'Il tuo OK')).toMatch(/Nessuna PR aspetta te$/);
    expect(station(page, 'Issue')).toMatch(/Nessuna issue aperta$/);
    expect(station(page, 'Controlli')).toMatch(/Nessuna PR aperta$/);
    expect(station(page, 'Unite e rilasciate')).toMatch(/Nessuna PR unita$/);
  });

  it('never call empty what was not read', () => {
    const page = factory({
      repositories: [added(1, 'acme/shop', { open: open() }), added(2, 'acme/site')],
    });
    for (const name of ['Issue', 'Controlli', 'Il tuo OK', 'Unite e rilasciate']) {
      expect(station(page, name)).toMatch(/Non ancora letto$/);
      expect(station(page, name)).not.toContain('Nessuna');
    }
  });

  it('never call empty what GitHub counts and does not give', () => {
    const hidden = open([], [], { issues: { total: 3, list: [] } });
    const page = factory({ repositories: [added(1, 'acme/shop', { open: hidden })] });
    expect(station(page, 'Issue')).toMatch(/Aperte ma non lette: 3$/);
    expect(station(page, 'Controlli')).toMatch(/Nessuna PR aperta$/);
  });

  it('name the repository of each card only when all are shown, and one does not hide another', () => {
    const page = factory({ repositories: [shop, site] });
    expect(station(page, 'Issue')).toContain(
      'Fix <b>it</b> shop #25 Leggi, poi inizia Draw it site #3 Leggi, poi inizia Add it',
    );
    expect(station(page, 'Controlli')).toMatch(/In conflitto .*site, PR 9/);
    expect(station(page, 'Il tuo OK')).toMatch(/Controlli passati .*shop, PR 62/);
    expect(station(factory({ repositories: [shop, site] }, { chosen: 1 }), 'Issue')).not.toMatch(
      /shop|Draw it/,
    );
  });

  it('have a pull request in one place alone, by what it waits for', () => {
    const pulls = [
      pull(1),
      pull(2, { waits: 'another approval' }),
      pull(3, { waits: 'your approval' }),
      pull(4, { state: { is: 'red', failed: [] } }),
    ];
    const page = factory({ repositories: [added(1, 'acme/shop', { open: open([], pulls) })] });
    const [checks, ok] = [station(page, 'Controlli'), station(page, 'Il tuo OK')];
    expect(checks.match(/Change \d/g)).toEqual(['Change 4', 'Change 2']);
    expect(checks).toContain("Aspetta l'approvazione di un'altra persona");
    expect(ok.match(/Change \d/g)).toEqual(['Change 1', 'Change 3']);
    expect(ok).toContain("Su GitHub manca un'approvazione: puoi darla tu");
  });

  it('do not say that no pull request is open when all of them wait for the person', () => {
    expect(station(factory({ repositories: [shop] }), 'Controlli')).toMatch(
      /Le PR aperte sono tutte in «Il tuo OK»$/,
    );
    const hidden = open([], [pull(1)], { pulls: { total: 3, list: [pull(1)] } });
    const page = factory({ repositories: [added(1, 'acme/shop', { open: hidden })] });
    expect(station(page, 'Controlli')).toMatch(/Aperte ma non lette: 2$/);
  });

  it('do not offer an issue that an open pull request closes: its card is that one', () => {
    const pulls = [pull(62, { closes: [24, 23] }), pull(61, { closes: [24] })];
    const two = added(1, 'acme/shop', { open: open(read.issues.list, pulls) });
    const other = added(2, 'acme/site', { open: open([issue(24, 'Not this one')]) });
    const changedIssues = [marked(23, { title: 'Changed' })];
    const page = factory({ repositories: [two, other], changedIssues });
    expect(station(page, 'Issue')).not.toMatch(/Add it|Changed/);
    expect(station(page, 'Issue')).toMatch(
      /Fix <b>it<\/b> shop #25 Leggi, poi inizia Not this one site #24 Leggi, poi inizia$/,
    );
    expect(station(page, 'Il tuo OK')).toMatch(/shop, PR 62, [^,]*, chiude #24, #23/);
    // Still open on GitHub, and counted so.
    expect(page.text).toMatch(/3 issue aperte/);
    expect(station(factory({ repositories: [two], changedIssues }), 'Issue')).not.toContain(
      'più nuove',
    );
  });

  it('count those that are left as GitHub does, without the ones that have a pull request', () => {
    const list = [issue(26, 'Three'), issue(25, 'One'), issue(24, 'Two')];
    const pulls = [pull(62, { closes: [24, 3] })];
    const many = open(list, pulls, { issues: { total: 10, list } });
    const page = factory({
      repositories: [added(1, 'acme/shop', { open: many })],
      // Counted once, though it is at two of them.
      next: [marked(24)],
    });
    expect(station(page, 'Issue')).toContain('Qui ci sono le 2 più nuove su 8');
  });

  it('keep out the issue of a pull request that is back at Work, and count it once', () => {
    const list = [issue(26, 'Three'), issue(24, 'Two')];
    const clash = pull(62, { closes: [24], conflict: 'yes' });
    const many = open(list, [clash], { issues: { total: 10, list } });
    const back = runIn({ is: 'at work' }, { number: 62, ofPull: true });
    const page = factory({
      repositories: [added(1, 'acme/shop', { open: many })],
      runs: [back],
    });
    expect(station(page, 'Issue')).not.toContain('Two');
    expect(station(page, 'Issue')).toContain('più nuova su 9');
  });

  it('do not say that no issue is open when all of them have a pull request', () => {
    const all = open([issue(24, 'Two')], [pull(62, { closes: [24] })]);
    const page = factory({ repositories: [added(1, 'acme/shop', { open: all })] });
    expect(station(page, 'Issue')).not.toContain('Nessuna issue aperta');
    expect(station(page, 'Issue')).toMatch(/Niente da valutare$/);
  });

  it('name the pull request of one that the person wants all the same', () => {
    const pulls = [pull(62, { closes: [25] })];
    const two = added(1, 'acme/shop', { open: open(read.issues.list, pulls) });
    const page = factory({ repositories: [two], next: [marked(25)] });
    expect(station(page, 'Issue')).toContain(
      "#25 Aspetta la Preparazione, che non c'è ancora. C'è già una PR aperta che la chiude: PR 62",
    );
  });

  it('say once by which rules a pull request is green, and only where one has a state', () => {
    const both = factory({ repositories: [shop, site] });
    for (const name of ['Controlli', 'Il tuo OK'])
      expect(station(both, name).match(RULES)).toHaveLength(1);
    const next = open([], [pull(1, { base: 'next', state: undefined })]);
    const page = factory({ repositories: [added(1, 'acme/shop', { open: next })] });
    expect(station(page, 'Controlli')).toContain('Altro ramo');
    expect(page.text).not.toMatch(RULES);
  });

  it('say that a pull request is a draft, or of an account that is gone', () => {
    const pulls = [pull(1, { draft: true }), pull(2, { author: undefined, conflict: 'yes' })];
    const page = factory({ repositories: [added(1, 'acme/shop', { open: open([], pulls) })] });
    expect(station(page, 'Controlli')).toContain('Controlli passati Bozza Change 1');
    expect(station(page, 'Controlli')).toContain('PR 2, account cancellato');
    expect(page.text.match(/Bozza/g)).toHaveLength(1);
  });

  it('show three of a hundred, how many are left, and how many GitHub has', () => {
    const list = Array.from({ length: 100 }, (_, at) => issue(200 - at, `Title ${String(at)}`));
    const many = open(list, [], { issues: { total: 1118, list } });
    const text = station(
      factory({ repositories: [added(1, 'acme/shop', { open: many })] }),
      'Issue',
    );
    expect(text.match(/Title/g)).toHaveLength(3);
    expect(text).toContain('Mostra le altre 97');
    expect(text).toContain('Qui ci sono le 100 più nuove su 1.118');
  });

  it('have a button also when one alone is left', () => {
    const issues = [4, 3, 2, 1].map((number) => issue(number, `Title ${String(number)}`));
    const pulls = [3, 2, 1].map((number) => pull(number, { draft: true }));
    const page = factory({ repositories: [added(1, 'acme/shop', { open: open(issues, pulls) })] });
    expect(station(page, 'Issue').match(/Title/g)).toHaveLength(3);
    expect(station(page, 'Controlli').match(/Change/g)).toHaveLength(3);
    expect(page.text.match(/Mostra[^A-Z]*/g)).toEqual(["Mostra l'altra "]);
  });

  it('are the same, in the same order, when the window is narrow', () => {
    const state = { repositories: [shop, site] };
    expect(factory(state, { wide: false }).stations).toEqual(factory(state).stations);
  });
});

describe('the issues that come next', () => {
  const ORDER = [
    marked(3, { repository: 2, title: 'Draw it', size: 'short' }),
    marked(25, { title: 'Fix <b>it</b>' }),
  ];
  const state = { repositories: [shop, site], next: ORDER };
  const SHARED =
    "L'ordine è uno solo per tutti i repository. Per vederlo e cambiarlo intero, scegli «Tutti».";

  it('are first, in their order with no number, and only the short one can start', () => {
    expect(station(factory(state), 'Issue')).toBe(
      "Issue Quello che c'è da fare 3 non iniziate Prossime Quelle che hai scelto, nel tuo ordine. Claude ne fa una alla volta, e nessuna parte da sola. " +
        "Breve Draw it site #3 Inizia… Con un piano Fix <b>it</b> shop #25 Aspetta la Preparazione, che non c'è ancora " +
        'Da valutare Leggine una: da lì la inizi, o la metti in «Prossime». Add it shop #24 Leggi, poi inizia',
    );
  });

  it('cannot start while Claude is at another, and say which one and what to do', () => {
    const runs = [runIn({ is: 'at work' }, { number: 90, title: 'Water it' })];
    const { html, ...page } = factory({ ...state, runs });
    const text = station({ html, ...page }, 'Issue');
    expect(text).toContain(
      'Prossime Quelle che hai scelto, nel tuo ordine. La prossima la inizi quando Claude ha finito «Water it», o se la metti in pausa.',
    );
    expect(text).toContain('Da valutare Leggine una, e mettila in «Prossime». Add it');
    expect(text).toContain('Leggi, poi scegli');
    expect(html).toMatch(
      /<button[^>]*aria-disabled="true"[^>]*aria-label="Inizia «Draw it»"|<button[^>]*aria-label="Inizia «Draw it»"[^>]*aria-disabled="true"/,
    );
    // A long title is cut: the list is narrow, and the work is there beside it.
    const long = [runIn({ is: 'at work' }, { number: 90, title: 'Water '.repeat(20) })];
    expect(station(factory({ ...state, runs: long }), 'Issue')).toContain(
      `ha finito «${'Water '.repeat(10).trim()}…», o`,
    );
    // Those with a plan do not wait for it, but for Preparation.
    const plans = factory({ ...state, runs, next: [marked(25, { title: 'Fix <b>it</b>' })] });
    expect(station(plans, 'Issue')).not.toContain('Water it');
    // One that waits for the person leaves the place.
    const paused = [runIn({ is: 'ready' }, { number: 90 })];
    expect(station(factory({ ...state, runs: paused }), 'Issue')).toContain('Leggi, poi inizia');
  });

  it('do not offer a start for one that somebody else wrote', () => {
    const { number, title, url } = issue(24, 'Add it');
    const theirs = { number, title, url };
    const { text } = factory({ repositories: [added(1, 'acme/shop', { open: open([theirs]) })] });
    expect(text).toContain('Da valutare Leggine una, e mettila in «Prossime». Add it');
    expect(text).toContain('Leggi, poi scegli');
  });

  it('are said to be there when one was just put there', () => {
    const put = { ...issue(25, 'Fix it'), repository: 1 };
    expect(station(factory(state, { put }), 'Issue')).toContain('«Fix it» è in «Prossime».');
    expect(station(factory(state), 'Issue')).not.toContain('è in «Prossime»');
  });

  it('say that the order is one for all when one repository is shown', () => {
    const text = station(factory(state, { chosen: 1 }), 'Issue');
    expect(text).toMatch(/#25 Aspetta.*Da valutare.*Add it #24/);
    // Or what it goes after when it is moved would have no reason.
    expect(text).toContain(SHARED);
    expect(station(factory(state), 'Issue')).not.toContain(SHARED);
    const alone = { repositories: [shop, site], next: ORDER.slice(1) };
    expect(station(factory(alone, { chosen: 1 }), 'Issue')).not.toContain(SHARED);
    expect(text).not.toContain('Draw it');
  });

  it('have a menu each, and those to triage a button, by their name', () => {
    const { html } = factory(state);
    for (const name of ['Cosa fare di «Draw it»', 'Leggi, poi inizia: Add it'])
      expect(html).toContain(`aria-label="${name}"`);
    expect(html.match(/aria-label="Cosa fare di/g)).toHaveLength(2);
  });

  it('leave "to triage" empty, and are there before GitHub is read', () => {
    const [, one] = ORDER;
    const all = { repositories: [added(1, 'acme/shop', { open: open([issue(25, 'Fix it')]) })] };
    const next = one ? [one] : [];
    expect(station(factory({ ...all, next }), 'Issue')).toMatch(/Da valutare Niente da valutare$/);
    const text = station(factory({ repositories: [added(1, 'acme/shop')], next }), 'Issue');
    expect(text).toMatch(/#25 Aspetta[^.]* Da valutare Non ancora letto$/);
  });

  it('are taken from how many are left', () => {
    const list = [issue(25, 'Fix it'), issue(24, 'Add it')];
    const many = open(list, [], { issues: { total: 118, list } });
    const repositories = [added(1, 'acme/shop', { open: many })];
    expect(station(factory({ repositories, next: ORDER.slice(1) }), 'Issue')).toMatch(
      /Qui c'è la più nuova su 117$/,
    );
  });

  it('say why one is back in "to triage"', () => {
    const text = station(
      factory({ repositories: [shop], changedIssues: [marked(24, { title: 'Add it' })] }),
      'Issue',
    );
    expect(text).toMatch(
      /Testo cambiato Add it #24 Era in «Prossime», poi il suo testo è cambiato su GitHub\. Rileggila\. Leggi, poi inizia Fix/,
    );
    expect(text.match(/Testo cambiato/g)).toHaveLength(1);
  });

  it('put the changed ones first, also one that is older than all that GitHub gave', () => {
    const list = Array.from({ length: 100 }, (_, at) => issue(200 - at, `Title ${String(at)}`));
    const many = open(list, [], { issues: { total: 1118, list } });
    const changedIssues = [marked(101, { title: 'The last' }), marked(7, { title: 'An old one' })];
    const text = station(
      factory({ repositories: [added(1, 'acme/shop', { open: many })], changedIssues }),
      'Issue',
    );
    expect(text.match(/Testo cambiato/g)).toHaveLength(2);
    expect(text).toContain('Testo cambiato An old one #7');
    expect(text).toContain('Mostra le altre 98');
    const unread = { repositories: [added(1, 'acme/shop')], changedIssues };
    expect(station(factory(unread), 'Issue')).toContain('Testo cambiato The last #101');
  });

  it('are not said to be none when their file cannot be read', () => {
    const text = station(factory({ repositories: [shop], unreadableNext: '/made-up' }), 'Issue');
    expect(text).toContain("L'ordine salvato non si può leggere");
    expect(text).toContain('Il file è /made-up');
    expect(text).not.toContain('Ancora nessuna');
  });
});

describe('a journal that cannot be used', () => {
  it.each<[Exclude<State['journal'], 'usable'>, string, string?]>([
    [
      'damaged',
      'Il diario è rovinato e non si legge. Per sicurezza non parte nulla. Puoi metterlo da parte e ricominciare da quello che dice GitHub: il file resta sul computer, ma i tuoi sì andranno ridati.',
      'Metti da parte',
    ],
    [
      'newer',
      'Il diario è stato scritto da una versione più nuova di Monster Oven. Per sicurezza non parte nulla. Apri quella versione.',
    ],
    [
      'unavailable',
      "Il diario non si può aprire o scrivere. Per sicurezza non parte nulla. Controlla che il disco non sia pieno e che la cartella dell'app si possa scrivere.",
      'Riprova',
    ],
    [
      'led elsewhere',
      'Un altro motore di Monster Oven sta ancora usando il diario. Per sicurezza non parte nulla. Quando avrà finito, questo andrà avanti da solo.',
    ],
  ])('is said above the rest, which stays: %s', (journal, words, button = '') => {
    for (const rest of [{ repositories: [shop] }, { repositories: [] }, { unreadable: 'FILE' }]) {
      const page = factory({ ...rest, journal });
      const usable = factory(rest);
      expect(page.html).toMatch(/<main[^>]*><div role="alert"/);
      expect(page.text).toBe(
        usable.text.replace(/ Italiano /, ` Italiano ${words}${button && ` ${button}`} `),
      );
      expect(page.controls).toBe(usable.controls + (button ? 1 : 0));
      expect(usable.html).not.toMatch(/diario|role="alert"/);
    }
  });
});

describe('when something cannot be read', () => {
  it('says why nothing is read, once for all, and keeps what was read', () => {
    const state = { repositories: [shop, site] };
    const { text } = factory({ ...state, failure: { kind: 'no network' } });
    expect(text.match(/GitHub non si raggiunge/g)).toHaveLength(1);
    expect(text).toContain('Fix <b>it</b>');
    expect(text).toContain('Aggiornato alle 14:32');
    expect(factory({ ...state, restsUntil: AT }).text).toContain('Restano poche letture');
  });

  it('says what is wrong with one repository, with its name when all are shown', () => {
    const gone = added(3, 'acme/gone', { failure: { kind: 'not found' } });
    const state = { repositories: [shop, gone] };
    expect(factory(state).text).toContain('gone: GitHub non trova più questo repository');
    expect(factory(state).nav).toContain('gone , non si legge');
    expect(factory(state, { chosen: 3 }).text).toContain('GitHub non trova più questo repository');
    const other = factory(state, { chosen: 1 });
    expect(other.text).not.toContain('GitHub non trova più');
  });

  it('claims nothing with profiles that cannot be read, and gives the path', () => {
    const page = factory({ repositories: [], unreadable: 'C:\\made-up\\profiles.json' });
    expect(page.text).toContain('I profili salvati non si possono leggere');
    expect(page.text).toMatch(/Se ne hai una copia, .* Altrimenti togli il file/);
    expect(page.text).toContain('C:\\made-up\\profiles.json');
    expect(page.text).toContain('non puoi aggiungerne');
    expect(page.text).not.toMatch(/primo repository|Niente qui|Nessun/);
    expect(page.controls).toBe(1);
  });

  it('claims nothing with a state that cannot be read', () => {
    const page = factory(undefined);
    expect(page.text).toContain('Lo stato non si può leggere');
    expect(page.text).not.toMatch(/primo repository|Niente qui|Nessun/);
    expect(page.controls).toBe(1);
  });
});

describe('a repository whose rules are to be confirmed again', () => {
  const changes = [
    { point: 'account', before: 'administrator', after: 'write' },
    { point: 'defaultBranch', before: 'main', after: 'next' },
  ] as const;
  const marked = { ...shop, changes };

  it.each([true, false])('says it in its list and above the stations, wide: %s', (wide) => {
    const page = factory({ repositories: [marked, site] }, { wide, chosen: 1 });
    expect(page.nav).toMatch(/shop ?, regole da riconfermare/);
    expect(page.nav).not.toContain('site, regole');
    expect(page.text).toContain(
      'Regole da riconfermare Su GitHub sono cambiate 2 regole. Finché non confermi, qui non parte niente di nuovo e niente si unisce. shop Leggi cosa è cambiato',
    );
    expect(page.text.indexOf('Leggi cosa è cambiato')).toBeLessThan(
      page.text.indexOf("Quello che c'è"),
    );
  });

  it('is named when all are shown, and each has its own', () => {
    const one = { ...site, changes: changes.slice(0, 1) };
    const { text } = factory({ repositories: [marked, one] });
    expect(text).toMatch(
      /Su GitHub sono cambiate 2 regole\.[^A-Z]*[^.]*\. shop Leggi cosa è cambiato/,
    );
    expect(text).toMatch(
      /Su GitHub è cambiata 1 regola\.[^A-Z]*[^.]*\. site Leggi cosa è cambiato/,
    );
    expect(factory({ repositories: [marked, one] }, { chosen: 2 }).text).not.toContain('2 regole');
  });

  it('is not said of one with no change', () => {
    expect(factory({ repositories: [shop] }).text).not.toContain('riconfermare');
  });

  it('is told apart from one whose rules could not be read again', () => {
    const { text } = factory({ repositories: [{ ...shop, rulesNotRead: true }, site] });
    expect(text).toContain(
      'shop: Le regole su GitHub non si sono potute rileggere: un cambiamento può non vedersi ancora.',
    );
    expect(text).not.toContain('riconfermare');
  });
});

describe('the ideas in progress', () => {
  const ideas = [
    ideaIn({ is: 'held' }),
    ideaIn({ is: 'question', question }, { id: 'b', repository: 9 }),
  ];

  it('are listed with where each one is, and with its repository when all are shown', () => {
    const more = [...ideas, ideaIn({ is: 'working', waits: false, first: false }, { id: 'c' })];
    const { turns, text } = factory({ repositories: [shop, site], ideas: more });
    expect(turns).toMatch(/Ti fa una domanda TITLE «ASKED <b>now<\/b>» [^ ]*, Un'idea Rispondi/);
    expect(turns).toMatch(/Intanto In corso Un'idea: TITLE Apri/);
    // Not twice: the list apart is for those that neither wait nor go on.
    expect(text).not.toContain('Idee in corso');
  });

  it('are those of the repository that is shown, and of one that was taken off', () => {
    const page = factory({ repositories: [shop, site], ideas }, { chosen: 2 });
    expect(page.text).not.toContain('Si è fermata');
    expect(page.turns).toContain('Ti fa una domanda');
    expect(factory({ ideas }).turns).toContain('Si è fermata');
    // The number beside its name is the one of its box.
    expect(page.nav).toContain('site 2 , Tocca a te: 2 cose');
    expect(page.turns).toMatch(/^Tocca a te: 2 cose/);
    expect(factory({ repositories: [shop] }).text).not.toContain('Idee in corso');
  });

  it('are said to be there when one cannot be read', () => {
    const { text } = factory({ unreadableIdeas: '/made-up/ideas' });
    expect(text).toContain("Un'idea salvata non si può leggere. L'ho lasciata dov'è.");
    expect(text).toContain('La cartella è /made-up/ideas');
  });
});
