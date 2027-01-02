import type {
  Closed,
  MergeTrouble,
  OpenPull,
  PullLook,
  RunNow,
  RunState,
  RunTrouble,
  State,
  Updated,
} from '@monster-oven/core';
import { describe, expect, it, vi } from 'vitest';
import { Factory } from './factory.tsx';
import { added, AT, NOTHING, open, pull } from './fixtures/open.ts';
import { NOT_ASKED, runIn } from './fixtures/run.ts';
import { shown, turnsOf } from './fixtures/shown.tsx';
import { PullPage } from './pull-page.tsx';
import { SolvedWords } from './review-found.tsx';
import { RunPage } from './run-page.tsx';
import { solvingOf, type Solving } from './stop-words.ts';

const PULL = 62;
const REF = { repository: 1, number: PULL };
const account = 'made-up-person';
const TEXT = { title: 'PULL TITLE', body: 'BODY' };
const runOf = (now: RunNow, more: Partial<RunState> = {}) =>
  runIn(now, { number: PULL, ofPull: true, pull: TEXT, ...more });
const opened = { is: 'opened', number: PULL, url: 'https://github.com/x' } as const;

const SINCE = 'Queste parole sono di prima della seconda lettura, che poi ha messo a posto:';

describe('a pull request in conflict, in its station', () => {
  const page = (told: Partial<State>, change: Partial<OpenPull> = { conflict: 'yes' }) => {
    const repositories = [added(1, 'acme/shop', { open: open([], [pull(PULL, change)]) })];
    const { html, text } = shown(
      <Factory
        {...{ state: { ...NOTHING, repositories, ...told }, wide: true, chosen: undefined }}
        {...{ onChoose: vi.fn(), onAdd: vi.fn(), onProfile: vi.fn(), onChecks: vi.fn() }}
        {...{ onRemove: vi.fn(), onJournal: vi.fn(), onNewIdea: vi.fn(), onIdea: vi.fn() }}
        {...{ onRun: vi.fn(), onTrial: vi.fn(), onPull: vi.fn(), seen: new Set<string>() }}
        issues={{ onRead: vi.fn(), onStart: vi.fn(), onMove: vi.fn(), onTriage: vi.fn() }}
      />,
    );
    return { turns: turnsOf(html), checks: text.split('Le modifiche proposte (PR)')[1] ?? '' };
  };

  it('has the way to have Claude solve it, when this program has opened it', () => {
    const { turns, checks } = page({ toSolve: [REF] });
    expect(turns).toMatch(
      /Claude può metterle insieme PR 62, nei «Controlli» Falla risolvere a Claude…/,
    );
    expect(checks).toContain('1 per te Tocca a te In conflitto');
    expect(checks).not.toContain('Falla risolvere');
  });

  it('has none when it is of somebody else, or is not in conflict any more', () => {
    expect(page({}).turns).not.toContain('Falla risolvere a Claude…');
    const red = { is: 'red', failed: [] } as const;
    expect(page({ toSolve: [REF] }, { state: red }).turns).not.toContain('Falla risolvere');
  });

  it('says that Claude is at work on it', () => {
    const { turns, checks } = page({ runs: [runOf({ is: 'at work' })] });
    expect(checks).toMatch(/In conflitto.*Il suo conflitto è nel «Lavoro»/);
    expect(checks).not.toMatch(/per te|non va|in corso/);
    expect(turns).toMatch(/Intanto In corso .* Apri/);
    expect(turns).not.toContain('Falla risolvere a Claude…');
  });

  it('does not call it in conflict once it was updated, until it is read again', () => {
    const { checks } = page({ runs: [runOf(opened)] });
    expect(checks).toMatch(/Non si sa ancora.*L'ho appena aggiornata/);
    expect(checks).not.toMatch(/PR appena aperte|In conflitto/);
  });
});

it('is not at work for an issue that has closed it', () => {
  const now = { is: 'at work' } as const;
  expect(solvingOf({ ...NOTHING, runs: [runIn(now, { number: PULL })] }, REF)).toBe('cannot');
});

describe('its page', () => {
  const page = (
    solving: Solving,
    {
      environment = 'ready',
      trouble,
      ...change
    }: Partial<PullLook> & { environment?: Closed; trouble?: MergeTrouble } = {},
    one: Partial<OpenPull> = { conflict: 'yes' },
  ) => {
    const look: PullLook = {
      pull: { ...pull(PULL, one), commit: 'a'.repeat(40) },
      toRead: { body: 'BODY', files: 1, changedAt: AT, closing: [] },
      ...{ required: [], round: false, comesOut: 'nothing', account },
      ...change,
    };
    return shown(
      <PullPage
        repository={added(1, 'acme/shop', { open: open([], [pull(PULL, one)]) })}
        {...{ name: 'shop', number: PULL, told: { value: look }, solving, environment, trouble }}
        {...{ onEnvironment: vi.fn(), onSolve: vi.fn(), onMerge: vi.fn() }}
        {...{ onAgain: vi.fn(), onRules: vi.fn(), onBack: vi.fn() }}
      />,
    ).text;
  };

  it.each<[string, Partial<PullLook> & { trouble?: MergeTrouble }]>([
    ['before the yes', { whyNot: 'its state' }],
    ['after it', { trouble: { why: 'its state' } }],
  ])('has the press, which says what follows: %s', (_, change) => {
    const text = page('can', change);
    expect(text).toMatch(/ Falla risolvere a Claude$/);
    expect(text).toContain(`con l'account di GitHub «${account}»`);
    expect(text).toContain('Niente si unisce senza di te.');
    expect(text).not.toContain('da qui non posso');
  });

  it('asks first for what Claude needs', () => {
    const text = page('can', { whyNot: 'its state', environment: 'signed out' });
    expect(text).toContain('Accedi a Claude');
    expect(text).not.toContain('Falla risolvere a Claude');
  });

  it.each<[Solving, string]>([
    ['cannot', 'solo le PR che ho aperto da qui'],
    ['at work', 'Il suo conflitto è nel «Lavoro»'],
  ])('says why there is no press: %s', (solving, words) => {
    const text = page(solving, { whyNot: 'its state' });
    expect(text).toContain(words);
    expect(text).not.toContain('Falla risolvere a Claude');
  });

  it('says before the merge what changed after the person had read it, and what Claude kept', () => {
    const updated: Updated = {
      at: AT,
      solved: [
        { files: ['src/a\u202e.ts', 'b.ts'], words: 'KEPT <b>both</b>' },
        { files: [], words: 'ONLY THE CHECKS' },
      ],
      left: ['LEFT'],
    };
    const text = page('cannot', { updated }, {});
    expect(text).toContain("Aggiornata dopo che l'hai aperta L'ho rimessa su «main»");
    expect(text).toContain('Conflitto in: src/a⟨U+202E⟩.ts, b.ts KEPT <b>both</b>');
    expect(text).toContain('i controlli non erano verdi ONLY THE CHECKS');
    expect(text).toContain("Che cosa ha lasciato com'è la seconda lettura LEFT");
    expect(text.indexOf('KEPT')).toBeLessThan(text.indexOf('Che cosa contiene'));
  });

  it('says that the words are from before the second reading, and what it put right since', () => {
    const fixed = ['FIRST FAULT', 'SECOND <b>FAULT</b>'];
    const solved = [{ files: ['a.ts'], words: 'KEPT', fixed }];
    expect(page('cannot', { updated: { at: AT, solved, left: [] } }, {})).toContain(
      `KEPT ${SINCE} FIRST FAULT SECOND <b>FAULT</b>`,
    );
    const { html } = shown(<SolvedWords solved={solved} />);
    expect(html.match(/<li/g)).toHaveLength(2);
    // With nothing put right there is nothing to add.
    const plain = { at: AT, solved: [{ files: ['a.ts'], words: 'KEPT' }], left: [] };
    expect(page('cannot', { updated: plain }, {})).not.toContain(SINCE);
  });

  it('says that no Claude touched it when nothing was in conflict', () => {
    const text = page('cannot', { updated: { at: AT, solved: [], left: [] } }, {});
    expect(text).toContain("Claude non l'ha toccata");
    expect(text).not.toMatch(/Come Claude ha risolto|ha lasciato com'è/);
  });

  it('says nothing of it when it is as it was opened', () => {
    expect(page('cannot', {}, {})).not.toContain('Aggiornata dopo');
  });
});

describe('the work on it', () => {
  const page = (now: RunNow, more: Partial<RunState> = {}) =>
    shown(
      <RunPage
        {...{ run: runOf(now, more), name: 'shop', environment: 'ready', told: undefined }}
        {...NOT_ASKED}
        {...{ onEnvironment: vi.fn(), onAct: vi.fn(), onLines: vi.fn(), onBack: vi.fn() }}
      />,
    ).text;
  const out = { branch: '12-made-up', found: [], account };

  it('is called by the name of the pull request, and can only be paused', () => {
    const text = page({ is: 'at work' });
    expect(text).toContain(' shop, PR 62 ');
    expect(text).toContain(' Metti in pausa In pausa resta nel Lavoro');
    expect(text).not.toMatch(/ Ferma |Da valutare|Che cosa cambia/);
  });

  it('has the parts that it has, by their own names', () => {
    const steps = [
      { what: 'copy', is: 'green' },
      { what: 'base', is: 'green' },
      { what: 'solve', is: 'running' },
      { what: 'after', name: 'test', is: 'waiting' },
      { what: 'last', name: 'test', is: 'waiting' },
    ] as const;
    expect(page({ is: 'at work' }, { steps })).toMatch(
      /Il punto di partenza A posto Le due modifiche insieme In corso Claude mette insieme le due cose\. .*Claude risolve il conflitto In corso Controllo «test» Aspetta La seconda lettura Aspetta/,
    );
  });

  it('says what Claude kept of the two', () => {
    const text = page({ is: 'at work' }, { solved: [{ files: ['a.ts'], words: 'KEPT' }] });
    expect(text).toMatch(/Come Claude ha risolto il conflitto .* Conflitto in: a\.ts KEPT/);
  });

  it.each<RunNow>([{ is: 'at work' }, { is: 'ready' }, opened])(
    'says what the second reading put right after those words: %j',
    (now) => {
      const solved = [{ files: ['a.ts'], words: 'KEPT', fixed: ['FAULT'] }];
      expect(page(now, { solved })).toContain(`KEPT ${SINCE} FAULT`);
    },
  );

  it('says which files had no marks, and whether each is still there', () => {
    const apart = [
      { path: 'gone.ts', stays: false },
      { path: 'left.ts', stays: true },
    ];
    const solved = [{ files: ['gone.ts', 'left.ts'], words: 'KEPT', apart }];
    expect(page({ is: 'at work' }, { solved })).toMatch(
      /una accanto all'altra.* gone\.ts \(non c'è più\), left\.ts \(c'è ancora\)/,
    );
  });

  it.each(['mode', 'rewritten'] as const)('never says to do it by hand: %s', (of) => {
    const text = page({ is: 'held', trouble: { why: 'cannot send', of, files: ['run.sh'] } });
    expect(text).toContain('run.sh');
    expect(text).toContain("la pull request resta com'è");
    expect(text).not.toContain('a mano');
  });

  it('says what stands in the way when Claude may not touch a file of it', () => {
    const trouble = { why: 'cannot send', of: 'unfit', files: ['door.png'] } as const;
    const text = page({ is: 'held', trouble });
    expect(text).toContain('non posso dare questa pull request a Claude');
    expect(text).toContain('door.png');
  });

  it('asks about what is private, and then updates', () => {
    const found = [
      { where: 'file', path: 'a', found: [{ kind: 'email', text: 'a@c.it' }] },
    ] as const;
    const text = page({ is: 'ready' }, { out: { ...out, found } });
    expect(text).toContain(' Non è privato: aggiorna la pull request ');
    expect(text).toMatch(/Aggiorni la pull request\? Nel suo ramo va un commit in più/);
    expect(text).toContain('nel ramo 12-made-up.');
    expect(text).not.toMatch(/Mandala|La mandi|Mettila da parte|Da valutare/);
  });

  it('says that it is updated, and not that it is opened', () => {
    const steps = [{ what: 'update', is: 'green' }] as const;
    const text = page(opened, { out, steps });
    expect(text).toContain('La sua pull request è aggiornata');
    expect(text).toContain('la sua pagina dice che cosa ha tenuto Claude');
    expect(text).toContain('Come è stata fatta Tutti i passi a posto');
    expect(text).not.toContain('La sua pull request è aperta');
  });

  it.each<[RunTrouble, string, boolean]>([
    [{ why: 'branch moved' }, "ricomincio da quello che c'è adesso", true],
    [{ why: 'pull closed' }, 'è stata unita o chiusa', false],
    [{ why: 'no conflict' }, 'non è più in conflitto', false],
    [{ why: 'already there' }, 'chiudi la pull request su GitHub', false],
    [{ why: 'change too large' }, "la pull request resta com'è", false],
    [{ why: 'other now', than: 'history' }, 'Butta questo lavoro, e ricomincia', false],
    [{ why: 'not taken', of: 'update', said: 'NO' }, "è com'era. Dice: «NO».", true],
  ])('says why it stopped, and whether it can go on: %o', (trouble, words, canGo) => {
    const text = page({ is: 'held', trouble });
    expect(text).toContain(words);
    expect(text.includes(' Riprendi ')).toBe(canGo);
    expect(text).toContain('Butta il lavoro…');
    expect(text).not.toMatch(/Da valutare|ferma questa issue|chiudi l'issue/i);
  });
});
