import type {
  Change,
  MergedPull,
  MergeState,
  MergeTrouble,
  PullLook,
  PullState,
  ReleaseState,
  RepositoryState,
  State,
} from '@monster-oven/core';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { facts } from '../../core/src/fixtures/facts.ts';
import { Factory } from './factory.tsx';
import { added, AT, merged, NOTHING, open, pull } from './fixtures/open.ts';
import { shown, turnsOf } from './fixtures/shown.tsx';
import { english } from './languages/english.ts';
import { PullPage } from './pull-page.tsx';
import { ReleasePage } from './release-page.tsx';

const MINUTE = 60_000;
const COMMIT = 'a1b2c3d'.padEnd(40, '0');
const RUN = 'https://github.com/acme/orto/actions/runs/1';

beforeEach(() => {
  vi.useFakeTimers({ now: AT });
});
afterEach(() => {
  vi.useRealTimers();
});

const version = (name: string, at = AT) => ({ name, url: `https://made.up/${name}`, at });
const orto = (change: Partial<RepositoryState> = {}) =>
  added(1, 'acme/orto', {
    profile: {
      facts: facts({ releaseFiles: ['.releaserc.json'] }),
      choices: {
        ...{ base: 'develop', way: 'squash', checks: [] },
        release: { how: 'by itself', workflow: '.github/workflows/publish.yml' },
      },
    },
    versions: { all: version('v1.4.0'), beta: version('v1.5.0-beta.2') },
    ...change,
  });

describe('a pull request, before the yes', () => {
  const own = (state: PullState = { is: 'green', skipped: ['Phone'] }) => ({
    ...pull(62, { title: 'Promemoria', base: 'develop', mine: true, state }),
    commit: COMMIT,
  });
  const look = (change: Partial<PullLook> = {}): PullLook => ({
    pull: own(),
    toRead: {
      ...{ body: 'Provato a mano', files: 7, changedAt: AT - 12 * MINUTE },
      closing: [{ number: 44, title: 'Ricordami' }],
    },
    required: ['Build', 'Lint', 'Phone', 'Tests', 'Types'],
    ...{ way: 'squash', round: false, comesOut: 'beta', account: 'made-up-person' },
    ...change,
  });
  const page = (
    change: Partial<PullLook> = {},
    props: Partial<ComponentProps<typeof PullPage>> = {},
  ) =>
    shown(
      <PullPage
        repository={orto()}
        name="orto"
        number={62}
        told={{ value: look(change) }}
        {...{ solving: 'cannot', environment: 'ready' }}
        {...{ onEnvironment: vi.fn(), onSolve: vi.fn() }}
        onMerge={vi.fn()}
        onAgain={vi.fn()}
        onRules={vi.fn()}
        onBack={vi.fn()}
        {...props}
      />,
    );

  it('says what it is, which commit, and what was not tried', () => {
    const { text, html } = page();
    for (const words of [
      'Promemoria orto, PR 62, tua',
      "Che cosa contiene Chiude l'issue #44 «Ricordami» 7 file cambiati Ultima modifica oggi alle 14:20",
      'Per chi usa git: commit a1b2c3d, nel ramo «develop», con «Squash and merge»',
      'Controlli Controlli passati 5 controlli richiesti: 4 passati, 1 saltato Vedi i 5 controlli',
      'Saltato: Phone. Non è stato provato, ma GitHub lo conta come passato.',
      'Una volta unita, da qui non si annulla. Unisci Il tuo sì vale solo per quello che vedi qui.',
    ]) {
      expect(text).toContain(words);
    }
    expect(html).toContain('href="https://github.com/acme/shop/pull/62/files"');
  });

  it('says so when it closes nothing, has no text and no check', () => {
    const { text } = page({
      pull: own({ is: 'no required check' }),
      toRead: { body: ' ', files: 1, changedAt: AT - 24 * 60 * MINUTE, closing: [] },
      required: [],
    });
    expect(text).toContain(
      'Non chiude nessuna issue 1 file cambiato Ultima modifica il 30/12 alle',
    );
    expect(text).toContain('Chi ha scritto la modifica non ha lasciato un testo.');
    expect(text).toContain(
      'Nessun controllo richiesto Questo repository non ne richiede: nessuno ha provato questa modifica.',
    );
    expect(text).not.toContain('Vedi i');
  });

  it.each<[PullLook['comesOut'], readonly string[], string]>([
    [
      'beta',
      [
        'Se la unisci, di solito esce una beta Una beta è per chi vuole provarla. Tutti gli altri restano sulla 1.4.0.',
        "l'ultima è la 1.5.0-beta.2.",
        '«Di solito», perché orto può avere regole sue.',
      ],
      'Unisci',
    ],
    [
      'version',
      ['di solito esce una versione per tutti', 'al posto della 1.4.0'],
      'Unisci e rilascia a tutti',
    ],
    ['nothing', ['di solito non esce niente', "L'ultima resta la 1.5.0-beta.2."], 'Unisci'],
    ['not known', ['può uscire una versione', 'Parte il rilascio di orto (publish.yml)'], 'Unisci'],
    ['by hand', ['non esce ancora niente', 'la versione la fai uscire tu'], 'Unisci'],
    ['never', ['In orto non escono versioni.'], 'Unisci'],
  ])('says what comes out of it: %s', (comesOut, lines, button) => {
    const { text, html } = page({ comesOut });
    for (const line of lines) expect(text).toContain(line);
    expect(html).toContain(`>${button}</`);
    const isUsual = ['beta', 'version', 'nothing'].includes(comesOut);
    expect(text.includes('«Di solito», perché')).toBe(isUsual);
  });

  it('says that the last release failed, and which change it left behind', () => {
    const failed = merged(61, { is: 'failed', url: RUN, at: AT });
    const { text, html } = page({}, { repository: orto({ merged: [failed] }) });
    expect(text).toContain(
      "L'ultimo rilascio di orto è fallito, e la PR 61 non è ancora in nessuna versione.",
    );
    expect(html).toContain(`href="${RUN}"`);
  });

  it('says what the last release left half done, and not that its change is in no version', () => {
    const half = { is: 'failed', url: RUN, at: AT, version: version('v1.5.0-beta.3') } as const;
    const { text } = page({}, { repository: orto({ merged: [merged(61, half)] }) });
    expect(text).toContain("L'ultimo rilascio di orto è fallito a metà.");
    expect(text).not.toContain('in nessuna versione');
  });

  it('does not say that no version is for everybody, when that is not known', () => {
    const beta = version('v1.5.0-beta.2');
    const none = page({}, { repository: orto({ versions: { beta } }) });
    expect(none.text).toContain('Una versione per tutti non è ancora uscita');
    const notKnown = page({}, { repository: orto({ versions: { beta, allNotKnown: true } }) });
    expect(notKnown.text).toContain('Una beta è per chi vuole provarla. Per darla a tutti serve');
  });

  it('says before the press which account merges it', () => {
    expect(page().text).toContain("La unisce l'account di GitHub «made-up-person».");
  });

  it('says before the press that it goes round an approval', () => {
    const mine = page({ round: true });
    expect(mine.text).toContain(
      "Basta il tuo sì GitHub vorrebbe l'approvazione di un'altra persona.",
    );
    expect(mine.text).toContain('Unisci senza approvazione');
    const others = { ...pull(62, { base: 'develop' }), commit: COMMIT };
    const other = page({ round: true, pull: others });
    expect(other.text).toContain(
      "Manca l'approvazione di un'altra persona La chiede una regola di orto",
    );
    expect(other.text).toContain('Controlli passati Approvazione mancante');
    expect(page().text).not.toContain('approvazione di');
  });

  describe('that cannot be merged', () => {
    const red: PullState = { is: 'red', failed: [{ name: 'Tests', word: 'FAILURE' }] };
    const waiting: PullState = { is: 'waiting', running: ['Tests'], notStarted: [] };
    const unknown: PullState = { is: 'unknown', why: 'not read' };
    const listed = (state: PullState, conflict: 'yes' | 'no' | 'not known yet' = 'no') =>
      orto({ open: open([], [pull(62, { state, conflict, base: 'develop' })]) });
    const green: PullState = { is: 'green', skipped: [] };

    it.each<[MergeTrouble, string, RepositoryState]>([
      [{ why: 'other commit' }, "È cambiata dopo che l'hai letta Non ho unito niente.", orto()],
      [{ why: 'another account' }, 'Rileggila: trovi il nome di chi la unisce', orto()],
      [{ why: 'other commit' }, 'Rileggila qui Vedi le modifiche su GitHub', orto()],
      [{ why: 'its state' }, 'Un controllo non è più verde', listed(red)],
      [{ why: 'its state' }, 'Non passati: Tests.', listed(red)],
      [{ why: 'its state' }, 'I controlli non sono finiti', listed(waiting)],
      [{ why: 'its state' }, 'Non finiti: Tests.', listed(waiting)],
      [{ why: 'its state' }, 'I controlli non si sanno', listed(unknown)],
      [{ why: 'its state' }, "È in conflitto con un'altra modifica", listed(green, 'yes')],
      [{ why: 'its state' }, 'Non era più pronta', listed(green)],
      [
        { why: 'its state' },
        'GitHub non dice ancora se si può unire',
        listed(green, 'not known yet'),
      ],
      [{ why: 'its state' }, 'I controlli non sono finiti', listed(waiting, 'not known yet')],
      [{ why: 'its state' }, 'Non era più pronta', orto()],
      [{ why: 'an update' }, 'Prima va aggiornata', orto()],
      [{ why: 'closed' }, 'È stata chiusa', orto()],
      [{ why: 'to confirm' }, 'Prima riconferma le regole', orto()],
      [{ why: 'not told' }, 'La regola di orto vale da adesso, o prima non la conoscevo.', orto()],
      [{ why: 'its author' }, 'È una bozza', orto()],
      [{ why: 'a change' }, 'Qualcuno ha chiesto una modifica', orto()],
      [{ why: 'your approval' }, 'Approvala su GitHub', orto()],
      [
        { why: 'another approval' },
        'Una regola di orto la chiede, e tu non puoi passarci oltre.',
        orto(),
      ],
      [{ why: 'other rules' }, 'orto ha altre regole che Monster Oven non sa controllare', orto()],
      [{ why: 'GitHub' }, 'GitHub per ora non la lascia unire', orto()],
      [{ why: 'an answer of GitHub' }, 'GitHub non dice ancora se si può unire', orto()],
      [{ why: 'who can write' }, 'Il tuo account non può unirla', orto()],
      [{ why: 'refused', said: 'No <b>merge</b>' }, 'inglese: «No <b>merge</b>».', orto()],
      [{ why: 'refused' }, "GitHub non l'ha unita", orto()],
      [{ why: 'github', failure: { kind: 'no network' } }, 'GitHub non si raggiunge', orto()],
      [{ why: 'github', failure: { kind: 'signed out' } }, 'gh auth login', orto()],
      [{ why: 'cut' }, 'Ho ricontrollato su GitHub: non è unita.', orto()],
      [{ why: 'unexpected' }, 'Qualcosa non è andato', orto()],
    ])('says why, and that nothing was merged: %o, %s', (trouble, words, repository) => {
      const { text } = page({}, { trouble, repository });
      expect(text).toContain('Quello che avevi letto');
      expect(text).toContain('Non ho unito niente.');
      expect(text).toContain(words);
      expect(text).not.toContain('Una volta unita');
    });

    it('does not say that a rule refused it, when only GitHub knows why', () => {
      const { text } = page({}, { trouble: { why: 'refused', said: 'Made up' } });
      expect(text).toContain('Non ho unito niente. GitHub risponde, in inglese: «Made up».');
      expect(text).not.toContain('Una regola di orto');
    });

    it('says it also of one that was read like this, by what was read', () => {
      const { text } = page({ whyNot: 'its state', pull: own(red) });
      expect(text).toContain('Che cosa contiene');
      expect(text).toContain(
        'Controlli Un controllo è fallito 5 controlli richiesti. Non passati: Tests',
      );
      expect(text).toContain('Un controllo non è più verde');
      expect(text).not.toContain('Una volta unita');
    });

    it('does not say that nothing was merged of one that is merged', () => {
      const { text } = page({ whyNot: 'merged already' });
      expect(text).toContain('È già unita');
      expect(text).not.toContain('Non ho unito niente');
    });

    it('is told at once, by a title that is still one', () => {
      const { html } = page({ whyNot: 'its state', pull: own(red) });
      expect(html).toMatch(/<div role="alert"[^>]*>.*<h2(?![^>]*role=)[^>]*>Un controllo non/);
    });

    it('waits for another one that is being merged', () => {
      const { text } = page({}, { other: 'PR 61' });
      expect(text).toContain('Ne unisco una alla volta Adesso sto unendo la PR 61.');
      expect(text).not.toContain('Una volta unita');
    });
  });

  it('has no yes to give while it is read, nor when it could not be', () => {
    const reading = page({}, { told: undefined, repository: orto({ open: open([], [own()]) }) });
    expect(reading.text).toContain('Promemoria orto, PR 62, tua');
    const failed = page({}, { told: { problem: { kind: 'no network' } } });
    expect(failed.text).toContain('Riprova');
    for (const { text } of [reading, failed]) expect(text).not.toMatch(/Una volta unita|Unisci/);
  });
});

describe('the release of one that is merged', () => {
  const betaOut: ReleaseState = {
    ...{ is: 'out', version: version('v1.5.0-beta.2'), byItsRun: true },
  };
  const release = (
    is: ReleaseState,
    {
      more = [],
      versions,
      ...change
    }: Partial<MergedPull> & {
      readonly more?: readonly MergedPull[];
      readonly versions?: RepositoryState['versions'];
    } = {},
  ) => {
    const one = merged(62, is, { mine: true, title: 'feat: made up', ...change });
    const older = merged(50, betaOut, { at: AT - 4 * MINUTE });
    const repository = orto({ merged: [...more, one, older], ...(versions && { versions }) });
    const props = { name: 'orto', onIdea: vi.fn(), onBack: vi.fn() };
    const { text } = shown(<ReleasePage {...{ ...props, repository, pull: one, merged: one }} />);
    const card = shown(
      <Factory {...FACTORY} state={{ ...NOTHING, repositories: [repository] }} />,
    ).text;
    return { text, card: card.slice(card.indexOf('Unite e rilasciate')) };
  };
  const newer = (is: ReleaseState) => [merged(64, is, { at: AT + MINUTE })];

  it('is told as it changes, by titles that are still titles', () => {
    const one = merged(62, { is: 'at work', url: RUN, since: AT });
    const repository = orto({ merged: [one] });
    const props = { name: 'orto', repository, onIdea: vi.fn(), onBack: vi.fn() };
    const { html } = shown(<ReleasePage {...props} pull={one} merged={one} />);
    const first = shown(
      <Factory {...FACTORY} state={{ ...NOTHING, repositories: [repository] }} />,
    ).html;
    for (const [page, title] of [
      [html, 'Il rilascio è in corso'],
      [first, 'In quello che ho potuto leggere, niente tocca a te'],
    ] as const) {
      expect(page).not.toMatch(/<h\d[^>]* role=/);
      expect(page).toMatch(new RegExp(`<div[^>]* role="status"[^>]*>.*<h2[^>]*>${title}<`));
    }
  });

  it.each<
    [
      string,
      ReturnType<typeof release> | (() => ReturnType<typeof release>),
      readonly string[],
      string,
    ]
  >([
    [
      'at work',
      () => release({ is: 'at work', url: RUN, since: AT }),
      [
        'Il rilascio è in corso Di solito ne esce una beta. Finché non è fuori, non si sa.',
        'Unita In «develop» alle 14:32 Fatto Rilascio dalle 14:32 In corso Beta fuori Non ancora',
        "L'ultima volta ci ha messo circa 4 minuti.",
      ],
      'Rilascio in corso feat: made up PR 62, tua Partito alle 14:32. Di solito ne esce una beta A che punto è',
    ],
    [
      'at work, for one that brings out nothing',
      () => release({ is: 'at work', url: RUN, since: AT }, { title: 'docs: made up' }),
      ['Di solito da questo tipo di modifica non esce niente.'],
      'Rilascio in corso',
    ],
    [
      'out',
      () => release({ is: 'out', version: version('v1.5.0-beta.3') }),
      [
        'La beta è fuori È la 1.5.0-beta.3, per chi vuole provarla. Tutti gli altri restano sulla 1.4.0.',
        'Beta fuori 1.5.0-beta.3 alle 14:32 Fatto',
        'Apri la beta su GitHub',
      ],
      'Beta uscita feat: made up PR 62, tua È nella 1.5.0-beta.3, uscita alle 14:32',
    ],
    [
      'out for everybody',
      () => release({ is: 'out', version: version('v2.1.0') }),
      ['La versione è fuori È la 2.1.0, ed è per tutti.', 'Apri la versione su GitHub'],
      'Versione uscita',
    ],
    [
      'out with a later one',
      () =>
        release(
          { is: 'out', version: version('v1.5.0-beta.4'), hadFailed: true },
          { more: newer({ is: 'out', version: version('v1.5.0-beta.4') }) },
        ),
      [
        'Il suo rilascio era fallito, ma la modifica è uscita con uno dopo: è nella 1.5.0-beta.4.',
        'Rilascio Fallito Rilascio della PR 64 Fatto Beta fuori',
      ],
      'Il suo rilascio era fallito. È nella 1.5.0-beta.4, uscita alle 14:32',
    ],
    [
      'failed',
      () => release({ is: 'failed', url: RUN, at: AT }),
      [
        'La beta non è uscita Per tutti resta la 1.4.0, in prova resta la 1.5.0-beta.2. La modifica è unita e non si perde',
        'Rilascio alle 14:32 Fallito Beta fuori Non uscita',
        'Apri il rilascio su GitHub',
        'Nuova idea',
      ],
      'Tocca a te Rilascio fallito feat: made up PR 62, tua È unita, ma il rilascio è fallito alle 14:32',
    ],
    [
      'failed half way',
      () => release({ is: 'failed', url: RUN, at: AT, version: version('v1.5.0-beta.3') }),
      [
        'Il suo rilascio è fallito a metà La 1.5.0-beta.3 è già su GitHub, ma può mancare qualcosa',
        'Rilascio alle 14:32 Fallito Beta fuori 1.5.0-beta.3 A metà',
        'Rifarlo partire può non bastare',
        'Nuova idea',
      ],
      'Tocca a te Rilascio fallito a metà feat: made up PR 62, tua È unita, ma il rilascio è fallito alle 14:32',
    ],
    [
      'replaced',
      () =>
        release(
          { is: 'cancelled', url: RUN },
          { more: newer({ is: 'at work', url: RUN, since: AT }) },
        ),
      [
        'Un rilascio più nuovo ha preso il suo posto È partito quello della PR 64',
        'Rilascio Sostituito Rilascio della PR 64 dalle 14:32 In corso Beta fuori Non ancora',
      ],
      'Ne è partito uno più nuovo, quello della PR 64: se riesce porta anche questa',
    ],
    [
      'replaced by one that failed',
      () =>
        release({ is: 'cancelled', url: RUN }, { more: newer({ is: 'failed', url: RUN, at: AT }) }),
      ['Il suo rilascio è stato annullato', 'Rilascio Annullato'],
      'Era nel rilascio della PR 64, che è fallito',
    ],
    [
      'cancelled',
      () => release({ is: 'cancelled', url: RUN }),
      ['la porta il prossimo rilascio che riesce'],
      'Rilascio annullato',
    ],
    [
      'not started',
      () => release({ is: 'not started' }),
      ['Il rilascio non è ancora partito', 'Rilascio Non ancora'],
      'Unita alle 14:32. Il rilascio non è ancora partito',
    ],
    [
      'not started since long',
      () => release({ is: 'not started' }, { at: AT - 61 * MINUTE }),
      ['Il rilascio non è partito', 'Rilascio Non partito'],
      'Unita alle 13:31, ma GitHub non mostra nessun rilascio partito da lei',
    ],
    [
      'over, with nothing out',
      () => release({ is: 'nothing', url: RUN }),
      ["È unita, e non c'è altro da aspettare Il rilascio è finito"],
      'Finita: non ne è uscita nessuna versione',
    ],
    [
      'never',
      () => release({ is: 'never' }),
      ['In questo repository non escono versioni.'],
      'Finita: qui non escono versioni',
    ],
    [
      'by hand',
      () => release({ is: 'by hand' }),
      ['È unita, e la fai uscire tu', 'Apri i rilasci su GitHub'],
      'Da rilasciare',
    ],
    [
      'not known',
      () => release({ is: 'not known' }),
      ['Del suo rilascio non si sa', 'Rilascio Non si sa'],
      'Rilascio: non si sa',
    ],
  ])('is told on its page and on its card: %s', (_, made, lines, line) => {
    const { text, card } = typeof made === 'function' ? made() : made;
    for (const words of lines) expect(text).toContain(words);
    expect(card).toContain(line);
  });

  it('does not say that no version is for everybody, when that is not known', () => {
    const out: ReleaseState = { is: 'out', version: version('v1.5.0-beta.3') };
    const { text } = release(out, { versions: { allNotKnown: true } });
    expect(text).toContain('per chi vuole provarla. Per darla a tutti serve un altro tuo sì');
    expect(release(out, { versions: {} }).text).toContain('non è ancora uscita');
  });

  it('has nothing to wait for when it did not start', () => {
    expect(release({ is: 'not started' }).text).toContain('Non serve aspettare qui');
    const late = release({ is: 'not started' }, { at: AT - 90 * MINUTE });
    expect(late.text).not.toContain('Non serve aspettare');
  });

  it.each<[Partial<MergeState>, readonly string[]]>([
    [{ since: AT }, ['Si sta unendo Hai detto sì alle 14:32', 'Unita In «develop» In corso']],
    [{}, ['Si sta unendo Hai detto sì Unita']],
    [
      { unanswered: { kind: 'no network' } },
      [
        'Unione: non si sa',
        'così non si unisce due volte',
        'in orto non si uniscono altre PR da qui',
        'togli orto da Monster Oven',
      ],
    ],
    [{ is: 'merged' }, ['tua Unita Hai detto sì', 'Unita In «develop» Fatto Rilascio Non ancora']],
  ])('is waited for while it is merged: %o', (change, lines) => {
    const merge = { ...MERGE, ...change } as MergeState;
    const props = { name: 'orto', onIdea: vi.fn(), onBack: vi.fn(), merged: undefined };
    const { text } = shown(
      <ReleasePage {...props} repository={orto()} pull={pull(62, { mine: true })} merge={merge} />,
    );
    for (const words of lines) expect(text).toContain(words);
  });
});

const MERGE = { repository: 1, number: 62, commit: COMMIT, is: 'merging' } as const;
const FACTORY = {
  ...{ wide: true, chosen: undefined, seen: new Set<string>() },
  ...{ onChoose: vi.fn(), onAdd: vi.fn(), onProfile: vi.fn(), onChecks: vi.fn() },
  ...{ onTrial: vi.fn(), onRemove: vi.fn(), onJournal: vi.fn(), onNewIdea: vi.fn() },
  ...{ onIdea: vi.fn(), onRun: vi.fn(), onPull: vi.fn() },
  issues: { onRead: vi.fn(), onStart: vi.fn(), onMove: vi.fn(), onTriage: vi.fn() },
};

describe('the stations', () => {
  const page = (repository: RepositoryState, told: Partial<State> = {}, seen = new Set<string>()) =>
    shown(
      <Factory
        {...FACTORY}
        seen={seen}
        state={{ ...NOTHING, repositories: [repository], ...told }}
      />,
    );
  const ok = (text: string) =>
    text.slice(text.indexOf('Niente si unisce senza di te'), text.indexOf('Unite e rilasciate'));
  const checks = (text: string) =>
    text.slice(text.indexOf('provate da GitHub'), text.indexOf('Niente si unisce senza di te'));
  const one = (change: Parameters<typeof pull>[1] = {}) => open([], [pull(62, change)]);

  it.each<[string, Parameters<typeof pull>[1], string, string]>([
    [
      'the own, with no approval',
      { mine: true, waits: 'your ok, with no approval' },
      "Tocca a te Controlli passati Change 62 PR 62, tua Si unisce senza l'approvazione di un altro",
      'Leggi, poi unisci',
    ],
    [
      'of another, with no approval',
      { waits: 'your ok, with no approval' },
      'Controlli passati Approvazione mancante Change 62 PR 62, di made-up-person Su GitHub manca',
      'Leggi, poi unisci',
    ],
    [
      'that the person can approve',
      { waits: 'your approval' },
      "manca un'approvazione: puoi darla tu. Poi la unisci da qui",
      'Approvala su GitHub',
    ],
  ])('have one %s', (_, change, words, act) => {
    const { html, text } = page(orto({ open: one(change) }));
    expect(ok(text)).toContain(words);
    // The way to it is once, at the top.
    expect(ok(text)).not.toContain(act);
    expect(turnsOf(html)).toContain(`PR 62, in «Il tuo OK» ${act}`);
  });

  it('send to the rules that have to be confirmed again', () => {
    const changes: readonly Change[] = [
      { point: 'account', before: 'administrator', after: 'write' },
    ];
    const { html, text } = page(orto({ open: one(), changes }));
    expect(ok(text)).toContain(
      'Le regole di orto sono cambiate su GitHub: riconfermale, poi la unisci',
    );
    expect(turnsOf(html)).toMatch(
      /^Tocca a te: 1 cosa Regole da riconfermare .* Leggi cosa è cambiato/,
    );
    expect(text).not.toContain('Leggi, poi unisci');
  });

  it.each<[Partial<MergeState>, string]>([
    [{ since: AT }, 'Si sta unendo Change 62 PR 62, di made-up-person Hai detto sì alle 14:32'],
    [{ unanswered: { kind: 'no answer' } }, 'Unione: non si sa Change 62'],
    [{ is: 'merged' }, 'Unita Change 62'],
  ])('keep one that is being merged, with nothing to press: %o', (change, words) => {
    // Its checks can be running again: it stays where the yes was given.
    const red: PullState = { is: 'waiting', running: ['Tests'], notStarted: [] };
    const merges = [{ ...MERGE, ...change } as MergeState];
    const { text } = page(orto({ open: one({ state: red }) }), { merges });
    expect(ok(text)).toContain(words);
    expect(ok(text)).not.toContain('Leggi, poi unisci');
    expect(checks(text)).not.toContain('Change 62');
  });

  it('open the page of one that is being merged, and have the focus on it at the return', () => {
    const repository = orto({ open: one() });
    const state = { ...NOTHING, repositories: [repository], merges: [MERGE] };
    const at = (number: number) => {
      const back = { pull: { repository: 1, number } };
      const { html } = shown(<Factory {...FACTORY} state={state} back={back} />);
      return /<button[^>]*aria-label="A che punto è: PR 62"[^>]*>/.exec(html)?.[0];
    };
    expect(at(62)).toContain('autofocus');
    expect(at(63)).toBeDefined();
    expect(at(63)).not.toContain('autofocus');
  });

  it('say why the last yes merged nothing, and let the person read it again', () => {
    const merges = [{ ...MERGE, is: 'not merged', trouble: { why: 'other commit' } } as MergeState];
    const { html } = page(orto({ open: one() }), { merges });
    expect(turnsOf(html)).toContain(
      "Non unita Change 62 Non l'ho unita. È cambiata dopo che l'hai letta PR 62, in «Il tuo OK» Leggi, poi unisci",
    );
  });

  it('have one that is merged in one place alone', () => {
    const { text } = page(orto({ open: one(), merged: [merged(62, { is: 'not started' })] }));
    expect(text.match(/Change 62/g)).toHaveLength(1);
    expect(ok(text)).toContain('Nessuna PR aspetta te');
  });

  it('say above what waits for the person, also a release that failed', () => {
    const failed = merged(61, { is: 'failed', url: RUN, at: AT });
    const { text, html } = page(orto({ open: one(), merged: [failed] }));
    expect(text).toContain('Monster Oven orto 2 , Tocca a te: 2 cose');
    expect(turnsOf(html)).toMatch(
      /^Tocca a te: 2 cose Rilascio fallito Change 61 .* PR 61, in «Unite e rilasciate» Vedi che cosa fare Controlli passati Change 62 È pronta: manca solo il tuo sì/,
    );
    const none = page(orto({ open: open(), merged: [] }));
    expect(turnsOf(none.html)).toMatch(/^Adesso niente tocca a te/);
    expect(none.text).not.toMatch(/Tocca a te|per te/);
  });

  it.each<[string, ReleaseState, readonly string[]]>([
    [
      'at work',
      { is: 'at work', url: RUN, since: AT },
      ['Intanto 1 rilascio in corso', 'Rilascio in corso Change 62'],
    ],
    [
      'out',
      { is: 'out', version: version('v1.5.0-beta.3') },
      [
        "È uscita la beta 1.5.0-beta.3 di orto Di nuovo c'è «Change 62». Per provarla aprila su GitHub: quello che c'è da scaricare è lì. Chi non prova le beta resta sulla 1.4.0. Apri la beta su GitHub Vedi che cosa è uscito",
      ],
    ],
    [
      'out for everybody',
      { is: 'out', version: version('v2.0.0') },
      ['È uscita la versione 2.0.0 di orto È per tutti, e porta la PR 62'],
    ],
    [
      'failed',
      { is: 'failed', url: RUN, at: AT },
      ['Rilascio fallito Change 62 È unita, ma il rilascio è fallito alle 14:32 PR 62, in'],
    ],
    [
      'failed half way',
      { is: 'failed', url: RUN, at: AT, version: version('v1.5.0-beta.3') },
      [
        'Rilascio fallito a metà Change 62 È unita, ma il rilascio è fallito alle 14:32 PR 62, in «Unite e rilasciate» Vedi che cosa fare',
      ],
    ],
  ])('tell above them of a release: %s', (_, release, lines) => {
    const { text } = page(orto({ open: open(), merged: [merged(62, release)] }));
    for (const words of lines) expect(text).toContain(words);
  });

  it('do not tell again of a version that the person has seen', () => {
    const release: ReleaseState = { is: 'out', version: version('v2.0.0') };
    const repository = orto({ open: open(), merged: [merged(62, release)] });
    expect(page(repository, {}, new Set(['1 v2.0.0'])).text).not.toContain('È uscita');
  });

  it('have a place that the counts at the top lead to', () => {
    const release: ReleaseState = { is: 'at work', url: RUN, since: AT };
    const { html } = page(orto({ open: open(), merged: [merged(62, release)] }));
    expect(html).toContain('href="#merged"');
    expect(html).toMatch(/<li[^>]* id="merged"/);
  });
});

it('is said in English too', () => {
  const repository = orto({ open: open([], [pull(62)]), merged: [merged(61, { is: 'never' })] });
  const { text } = shown(
    <Factory {...FACTORY} state={{ ...NOTHING, repositories: [repository] }} />,
    english,
  );
  expect(text).toContain('Your turn: 1 thing');
  expect(text).toContain('Read it, then merge');
  expect(text).toContain('Over: no versions come out here');
});
