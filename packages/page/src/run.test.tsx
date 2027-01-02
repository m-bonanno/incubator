import type { ChangedFile, Finding, RunNow, RunStep, RunTrouble, State } from '@monster-oven/core';
import { describe, expect, it, vi } from 'vitest';
import { Factory } from './factory.tsx';
import { added, AT, issue, marked, NOTHING, open } from './fixtures/open.ts';
import { question } from './fixtures/idea.ts';
import { NOT_ASKED, runIn } from './fixtures/run.ts';
import { shown, turnsOf } from './fixtures/shown.tsx';
import { RunPage, type RunPageProps } from './run-page.tsx';
import { StartPage, TO_READ_AGAIN, type StartPageProps } from './start-page.tsx';

const shop = added(1, 'acme/shop', {
  open: open([issue(12, 'Title 12'), issue(11, 'Title 11'), issue(10, 'Title 10')]),
});
const factory = (told: Partial<State>, chosen?: number) => {
  const acts = { onRead: vi.fn(), onStart: vi.fn(), onMove: vi.fn(), onTriage: vi.fn() };
  const { html, text } = shown(
    <Factory
      {...{ state: { ...NOTHING, repositories: [shop], ...told }, wide: true, chosen }}
      {...{ onChoose: vi.fn(), onAdd: vi.fn(), onProfile: vi.fn(), onChecks: vi.fn() }}
      {...{ onRemove: vi.fn(), onJournal: vi.fn(), onNewIdea: vi.fn(), onIdea: vi.fn() }}
      {...{ onRun: vi.fn(), onTrial: vi.fn(), issues: acts }}
      {...{ onPull: vi.fn(), seen: new Set<string>() }}
    />,
  );
  const [before = '', after = ''] = text.split('Un passo alla volta, sempre provato');
  const [work = ''] = after.split('Le modifiche proposte (PR)');
  // What is before the work, without the box that tells of all.
  const turns = turnsOf(html);
  return { html, text, turns, before: before.replace(turns, ''), work };
};

describe('the button that starts an issue', () => {
  it('is on those that are short, and on no other', () => {
    const next = [marked(12, { size: 'short' }), marked(11)];
    const { html, text } = factory({ next });
    expect(html).toContain('aria-label="Inizia «Title 12»"');
    expect(html).not.toContain('aria-label="Inizia «Title 11»"');
    expect(text.match(/Inizia…/g)).toHaveLength(1);
  });
});

describe('the issue that Claude does, among the stations', () => {
  const next = [marked(12, { size: 'short' }), marked(11, { size: 'short' })];
  const running: RunStep[] = [
    { what: 'copy', is: 'green', ms: 2_000 },
    { what: 'test', is: 'running', ms: 65_000 },
  ];

  it('is in Work and nowhere else, with the step that is happening and its time', () => {
    const run = runIn({ is: 'at work' }, { title: 'Title 12', steps: running });
    const { turns, before, work } = factory({ next, runs: [run] });
    expect(turns).toMatch(/Intanto In corso Title 12 Apri$/);
    expect(work).toBe(
      ' 1 in corso In corso Title 12 shop #12 Claude scrive il test, 1 min e 5 s Apri se è rosso Controlli ',
    );
    // Said there as what the others wait for, and not as one of them.
    expect(before).not.toContain('Title 12 #12');
    expect(before).toContain('quando Claude ha finito «Title 12»');
    expect(before).toContain('Breve Title 11 #11');
    expect(before).toContain('Title 10');
  });

  it('says nothing of a step when none is running', () => {
    const run = runIn({ is: 'at work' }, { steps: running.slice(0, 1) });
    expect(factory({ runs: [run] }).work).toContain('Guardo cosa ha cambiato Claude');
    expect(factory({ runs: [runIn({ is: 'waiting' })] }).work).toContain('Aspetta il suo turno');
    expect(factory({ runs: [runIn({ is: 'ready' })] }).work).toContain('Tocca a te Finita');
  });

  it('shows the question that waits, as text', () => {
    const { html, turns, work } = factory({ runs: [runIn({ is: 'question', question })] });
    expect(turns).toMatch(/Ti fa una domanda TITLE «ASKED <b>now<\/b>» #12, nel «Lavoro» Rispondi/);
    expect(work).toContain('Tocca a te Ti fa una domanda');
    // The way to it is once, at the top.
    expect(work).not.toMatch(/Rispondi|Apri/);
    expect(html).toContain('ASKED &lt;b&gt;now&lt;/b&gt;');
  });

  it('is not shown with another repository, but is when its own was taken off', () => {
    const site = added(2, 'acme/site');
    const run = runIn({ is: 'held', trouble: { why: 'not listed' } });
    expect(factory({ repositories: [shop, site], runs: [run] }, 2).work).toContain('Niente qui');
    expect(factory({ repositories: [site], runs: [run] }).work).toContain('acme/shop #12');
    expect(factory({ repositories: [], runs: [run] }).text).toContain('acme/shop #12');
  });

  it('has the others beside it, and the stopped ones apart, with their issue in triage', () => {
    const one = (n: number, now: RunNow) =>
      runIn(now, { ...issue(n, `Title ${String(n)}`), id: `made-up-${String(n)}` });
    const runs = [
      one(12, { is: 'held', trouble: { why: 'paused' } }),
      one(11, { is: 'at work' }),
      one(10, { is: 'stopped' }),
    ];
    const { html, before, work } = factory({ runs });
    expect(work).toMatch(
      /Title 12 .*messa in pausa.*Title 11 .*Fermate, con il lavoro rimasto qui.*Title 10/,
    );
    expect(before).toContain('Title 10');
    expect(before).not.toMatch(/Title 1[12]/);
    expect(html).toContain('aria-label="Apri il lavoro su «Title 10»"');
    const alone = factory({ runs: runs.slice(2) }).work;
    expect(alone).toMatch(/Niente qui.*Fermate/);
  });

  it('is said to be unreadable, and where its file is', () => {
    const { text, work } = factory({ unreadableRun: 'C:/made-up/run.json' });
    expect(work).not.toContain('Niente qui');
    expect(text).toMatch(/Il lavoro in corso non si può leggere.*C:\/made-up\/run\.json/);
  });
});

describe('before an issue starts', () => {
  const page = (change: Partial<StartPageProps> = {}) =>
    shown(
      <StartPage
        issue={marked(12, { title: 'Title 12\u202e' })}
        {...{ name: 'shop', isNext: true, whyNot: undefined }}
        {...{ there: undefined, closedBy: [] }}
        {...{ environment: 'ready', onBegin: vi.fn(), onChecks: vi.fn(), onProfile: vi.fn() }}
        {...{ onEnvironment: vi.fn(), onRead: vi.fn(), onBack: vi.fn() }}
        {...change}
      />,
    );
  const canBegin = (html: string) => /<button[^>]*>(?:<[^>]*>)*Sì, inizia</.test(html);

  it('says what will happen, in five parts with no number, and offers to start', () => {
    const { html, text } = page();
    expect(text).toContain('Title 12⟨U+202E⟩');
    expect(text).toMatch(
      /Che cosa succede, se inizi Il punto di partenza .*Scrivere il test .*La modifica .*La seconda lettura .*La descrizione .*Sì, inizia Usa il tuo piano Claude/,
    );
    expect(html.match(/<h3/g)).toHaveLength(5);
    // The order is still told to who listens to the page.
    expect(html).toContain('<ol');
    expect(canBegin(html)).toBe(true);
  });

  it.each([
    ['full', 'aspetta la Preparazione', undefined],
    ['at work', "un'issue alla volta", undefined],
    ['to confirm', 'riconfermale', 'profilo'],
    ['no names', 'come si chiamano i rami', 'profilo'],
    ['no checks', 'quali controlli', 'controlli'],
    ['no test', 'si chiama «test»', 'controlli'],
    ['already trying', 'aspetta che finiscano, o fermali', 'controlli'],
    ['no journal', 'Il diario', undefined],
  ] as const)('says why it cannot: %s', (whyNot, words, way) => {
    const { html, text } = page({ whyNot });
    expect(text.toLowerCase()).toContain(words.toLowerCase());
    expect(text.includes('Vedi i suoi controlli')).toBe(way === 'controlli');
    expect(text.includes('Apri il suo profilo')).toBe(way === 'profilo');
    expect(canBegin(html)).toBe(false);
  });

  it('leads to what Claude misses, one thing at a time', () => {
    const { html, text } = page({ whyNot: 'not ready', environment: 'signed out' });
    expect(text).toContain('Prima di iniziare');
    expect(text).toContain('Accedi a Claude');
    expect(canBegin(html)).toBe(false);
  });

  const files: ChangedFile[] = [{ path: 'src/a.ts', is: 'new', added: 1, removed: 0 }];

  it('asks where to start from when there is work already', () => {
    const { html, text } = page({ there: runIn({ is: 'stopped' }, { files }) });
    expect(text).toMatch(
      /C'è già un lavoro.*1 file cambiato.*Riprendi da dov'era Ricomincia da capo…/,
    );
    expect(canBegin(html)).toBe(false);
  });

  it.each([
    ['text', "Il testo dell'issue adesso è un altro"],
    ['base', 'Il ramo di base'],
    ['checks', 'I controlli del repository adesso sono altri'],
    ['history', 'è stata riscritta su GitHub'],
    ['trouble', 'non può andare avanti'],
  ] as const)('offers only a new beginning when there is another: %s', (cannot, words) => {
    const { text } = page({ there: runIn({ is: 'stopped', cannot }, { files }) });
    expect(text).toContain(words);
    expect(text).not.toContain("Riprendi da dov'era");
    expect(text).toContain('Ricomincia da capo…');
  });

  it('does not start again before it is known what its last request to GitHub did', () => {
    const { text } = page({ there: runIn({ is: 'stopped', onGitHub: 'asked' }, { files }) });
    expect(text).toContain('Finché non lo so questa issue non riparte');
    expect(text).not.toMatch(/ Riprendi| Ricomincia/);
  });

  it('says that it does not know what changed, and never that it is nothing', () => {
    const there = runIn({ is: 'stopped' }, { files: [], isOld: true });
    const { text } = page({ there });
    expect(text).toContain('non ho letto quali file');
    expect(text).not.toMatch(/0 file/);
  });

  it('offers neither while something else is missing', () => {
    const there = runIn({ is: 'stopped' });
    const { text } = page({ there, whyNot: 'at work' });
    expect(text).toContain("adesso ne sta facendo un'altra");
    expect(text).not.toMatch(/Riprendi|Ricomincia/);
  });

  it('leads to where it is asked, when a PR has taken it out of what comes next', () => {
    const { html, text } = page({ isNext: false, closedBy: [62] });
    expect(text).toContain("C'è già una PR aperta che la chiude: PR 62.");
    expect(text).toMatch(/non è più in «Prossime»\. Rileggila /);
    expect(canBegin(html)).toBe(false);
    expect(page({ isNext: false }).text).not.toContain('Rileggila');
  });

  it('is read again when the choice made while reading cannot hold any more', () => {
    for (const kind of ['has pull', 'text changed', 'read again', 'other order'] as const)
      expect(TO_READ_AGAIN.has(kind)).toBe(true);
    expect(TO_READ_AGAIN.has('broken')).toBe(false);
  });

  it('can start one that is not in "Next" yet, when the person has just read it', () => {
    const { html, text } = page({ isNext: false, isRead: true });
    expect(text).not.toContain('non è più in');
    expect(canBegin(html)).toBe(true);
  });

  it('tells of a PR that closes it already, which the person knew of, and can start', () => {
    const { html, text } = page({ closedBy: [62, 61] });
    expect(text).toContain('Ci sono già delle PR aperte che la chiudono: PR 62, PR 61.');
    expect(canBegin(html)).toBe(true);
  });

  it('does not start one that waits no more', () => {
    const { html, text } = page({ isNext: false, whyNot: undefined });
    expect(text).toContain('non è più in «Prossime»');
    expect(canBegin(html)).toBe(false);
  });
});

describe('the page of the issue that Claude does', () => {
  const file = (path: string): ChangedFile => ({ path, is: 'changed', added: 2, removed: 1 });
  const page = (run: RunPageProps['run'], change: Partial<RunPageProps> = {}) =>
    shown(
      <RunPage
        {...{ run, name: 'shop', environment: 'ready', told: undefined, ...NOT_ASKED }}
        {...{ onEnvironment: vi.fn(), onAct: vi.fn(), onLines: vi.fn(), onBack: vi.fn() }}
        {...change}
      />,
    );
  const held = (trouble: RunTrouble, change?: Partial<RunPageProps>) =>
    page(runIn({ is: 'held', trouble }), change).text;

  it('shows each step with its time, and can be paused or stopped, but not thrown away', () => {
    const steps: RunStep[] = [
      { what: 'packages', is: 'green', ms: 3_000 },
      { what: 'before', name: 'lint', is: 'green', ms: 1_000 },
      { what: 'test', is: 'green', ms: 70_000 },
      { what: 'fails', is: 'green', ms: 4_000 },
      { what: 'change', is: 'running', ms: 9_000 },
      { what: 'after', name: 'lint', is: 'waiting' },
    ];
    const { html, text } = page(
      runIn({ is: 'at work' }, { steps, spent: 87_000, files: [file('src/a.ts')] }),
    );
    // What moves is the title, and the two buttons are before all the rest.
    expect(text).toMatch(
      /In corso Claude scrive la modifica Da 9 s\. In tutto ha lavorato 1 min e 27 s, senza contare le attese\. Quanto manca non si sa\. Puoi uscire .*Metti in pausa Ferma .*Il punto di partenza/,
    );
    expect(html).toMatch(/role="status"><h2[^>]*>Claude scrive la modifica</);
    // Those that went well are closed.
    expect(text).toContain(
      'Il punto di partenza 4 s A posto Scrivere il test 1 min e 14 s A posto La modifica 9 s In corso ' +
        'Claude la scrive. Poi il test e tutti i controlli devono passare. ' +
        'Claude scrive la modifica 9 s In corso Controllo «lint» Aspetta ' +
        'Che cosa ha cambiato finora src/a.ts',
    );
    expect(text).not.toContain('Pacchetti da npm');
    expect(text).not.toContain('Butta il lavoro');
  });

  it('leaves out the whole time when it is not known, and says nothing of a time that nothing has', () => {
    const steps: RunStep[] = [{ what: 'test', is: 'running', ms: 65_000 }];
    const { text } = page(runIn({ is: 'at work' }, { steps, again: true }));
    expect(text).toContain('Da 1 min e 5 s. Quanto manca non si sa.');
    expect(text).toContain("Questo è il secondo, e l'ultimo.");
    expect(text).not.toContain('In tutto');
    const held = page(
      runIn({ is: 'held', trouble: { why: 'paused' } }, { steps, again: true }),
    ).text;
    expect(held).not.toContain("Questo è il secondo, e l'ultimo.");
    const begins = page(
      runIn({ is: 'at work' }, { steps: [{ what: 'copy', is: 'waiting' }] }),
    ).text;
    expect(begins).toContain('In corso Preparo il lavoro Puoi uscire');
    const done: RunStep[] = [{ what: 'test', is: 'green', ms: 9_000 }];
    const looks = page(runIn({ is: 'at work' }, { steps: done, spent: 9_000 })).text;
    expect(looks).toContain('In corso Guardo cosa ha cambiato Claude Puoi uscire');
    const waits = page(runIn({ is: 'waiting' }, { steps: [{ what: 'test', is: 'waiting' }] })).text;
    expect(waits).toContain('Aspetta il suo turno Claude sta facendo altro.');
    expect(waits).not.toMatch(/ Da \d|Quanto manca/);
  });

  it('has the check that does not pass as its title, and what it printed in its part', () => {
    const steps: RunStep[] = [
      { what: 'change', is: 'green', ms: 9_000 },
      { what: 'after', name: 'lint', is: 'green', ms: 1_000 },
      { what: 'after', name: 'test\u202e', is: 'red', ms: 1_000, printed: 'PRINTED' },
      { what: 'review', is: 'waiting' },
    ];
    const trouble = { why: 'failed twice', of: 'checks red' } as const;
    const { text } = page(runIn({ is: 'held', trouble }, { steps }));
    expect(text).toMatch(
      /Tocca a te Si è fermata Il controllo «test⟨U\+202E⟩» non passa Claude ci ha provato due volte.*Il tuo progetto non è cambiato.* Riprendi Mettila da parte .*La modifica Non va .*PRINTED.*La seconda lettura Aspetta/,
    );
    const both = steps.map((one) => (one.what === 'after' ? { ...one, is: 'red' as const } : one));
    expect(page(runIn({ is: 'held', trouble }, { steps: both })).text).toContain(
      'Questi controlli non passano: lint, test⟨U+202E⟩',
    );
  });

  it('does not say that a check printed nothing when that was not kept', () => {
    const steps: RunStep[] = [{ what: 'after', name: 'test', is: 'red' }];
    const trouble = { why: 'failed twice', of: 'checks red' } as const;
    const { text } = page(runIn({ is: 'held', trouble }, { steps }));
    expect(text).toContain("oppure non c'è più perché Monster Oven si è chiuso");
  });

  it.each([
    ['pausing', 'La sto mettendo in pausa…'],
    ['stopping', 'La sto fermando…'],
  ] as const)('can only be waited for while it is %s', (is, words) => {
    const { text } = page(runIn({ is }));
    expect(text).toContain(words);
    expect(text).not.toMatch(/Ferma |Mettila|Metti in pausa|Riprendi|Butta/);
  });

  it('can be read or thrown away when it was stopped, and says how to go on', () => {
    const { text } = page(runIn({ is: 'stopped' }));
    expect(text).toMatch(/L'hai fermata.*è ancora su questo computer.*in «Prossime»/);
    expect(text).toContain('Butta il lavoro…');
    expect(text).not.toMatch(/Ferma |Mettila|Metti in pausa| Riprendi /);
  });

  it('asks a question with no way to go on without an answer', () => {
    const { text } = page(runIn({ is: 'question', question }));
    expect(text).toMatch(
      /Una domanda per te ASKED <b>now<\/b>.*FIRST \(consigliata\).*Manda la risposta/,
    );
    expect(text).not.toContain('Prepara le issue');
    expect(text).toContain('Butta il lavoro…');
  });

  it.each<[RunTrouble, string, boolean]>([
    [{ why: 'paused' }, "L'hai messa in pausa", true],
    [{ why: 'interrupted' }, 'si è chiuso mentre lavorava', true],
    [{ why: 'limit' }, 'riprendi più tardi', true],
    [{ why: 'limit', until: AT }, 'dalle 14:32 del 31/12', true],
    [{ why: 'github', failure: { kind: 'no network' } }, 'GitHub non si raggiunge', true],
    [
      { why: 'not green before', names: ['lint', 'test'] },
      'senza questa modifica: lint, test.',
      true,
    ],
    [{ why: 'base moves' }, 'Due volte ho messo la modifica', true],
    [{ why: 'already there' }, "non c'è niente da mandare", false],
    [{ why: 'failed twice', of: 'still in conflict' }, 'una parte del conflitto', true],
    [{ why: 'protected', files: ['.github/a.yml'] }, 'toccare: .github/a.yml.', true],
    [{ why: 'not text', files: ['src/a.ts'] }, 'non sono testo: src/a.ts.', true],
    [{ why: 'other now', than: 'text' }, "Il testo dell'issue è cambiato", false],
    [{ why: 'other now', than: 'base' }, 'è un altro da quando', false],
    [{ why: 'failed twice', of: 'checks red' }, 'non passano tutti i controlli', true],
    [{ why: 'failed twice', of: 'nothing given' }, 'non ha dato', true],
    [{ why: 'failed twice', of: 'other title' }, 'un titolo', true],
    [{ why: 'change too large' }, 'più di 10 file', false],
    [{ why: 'gave up', gaveUp: { why: 'no test', words: 'WORDS <i>' } }, 'WORDS <i>', false],
    [{ why: 'gave up', gaveUp: { why: 'larger', words: '' } }, 'con un piano', false],
    [
      { why: 'gave up', gaveUp: { why: 'blocked', words: 'WORDS' } },
      'Riprendi per farlo riprovare',
      true,
    ],
  ])('says why it stopped and what can be done: %o', (trouble, words, canResume) => {
    const text = held(trouble);
    expect(text).toContain(words);
    expect(text.includes(' Riprendi ')).toBe(canResume);
    expect(text).toContain(' Mettila da parte ');
    // Only from where it can.
    expect(text.includes('puoi riprendere da qui')).toBe(canResume);
    expect(text).not.toContain('Metti in pausa');
    expect(text).toContain('Butta il lavoro…');
  });

  it('is paused, not stopped, when the person paused it', () => {
    const now = { is: 'held', trouble: { why: 'paused' } } as const;
    for (const text of [held(now.trouble), factory({ runs: [runIn(now)] }).work]) {
      expect(text).toContain(' In pausa ');
      expect(text).not.toContain('Si è fermata');
    }
  });

  it('leads to the sign-in, and offers to resume only when it is there', () => {
    const before = held({ why: 'signed out' }, { environment: 'signed out' });
    expect(before).toContain('Accedi a Claude');
    expect(before).not.toMatch(/ Riprendi /);
    expect(held({ why: 'signed out' })).toMatch(/ Riprendi /);
  });

  it('looks for what Claude needs when the program was opened again, whatever it waits for', () => {
    const closed = { environment: 'signed out' } as const;
    const before = held({ why: 'interrupted' }, closed);
    expect(before).toContain('Accedi a Claude');
    expect(before).not.toMatch(/ Riprendi /);
    expect(held({ why: 'change too large' }, closed)).not.toContain('Accedi a Claude');
    const { text } = page(runIn({ is: 'question', question }), closed);
    expect(text).toContain('Accedi a Claude');
    expect(text).toContain('Manda la risposta');
  });

  const finding: Finding = {
    ...{ where: 'src/a.ts:3', what: 'WHAT <b>', why: 'WHY', serious: false },
    is: 'fixed',
  };

  it('shows the steps of the second reading that were needed', () => {
    const steps: RunStep[] = [
      { what: 'review', is: 'green', ms: 130_000 },
      { what: 'fails again', is: 'not run' },
      { what: 'last', name: 'lint', is: 'running', ms: 1_000 },
      { what: 'text', is: 'waiting' },
    ];
    const { text } = page(runIn({ is: 'at work' }, { steps }));
    expect(text).toContain('In corso Controllo «lint» Da 1 s.');
    expect(text).toContain(
      'Un altro Claude rilegge la modifica 2 min e 10 s Fatto Controllo «lint» 1 s In corso',
    );
    expect(text).not.toContain('Vedo fallire di nuovo');
  });

  it('says that Claude has solved a conflict, when the change can be read again', () => {
    const solved = 'Claude ha messo insieme le due cose';
    const steps = [{ what: 'solve', is: 'green' }] as const;
    expect(page(runIn({ is: 'ready' }, { steps })).text).toContain(solved);
    const read = 'Quindi la modifica può non essere più quella che avevi letto.';
    expect(page(runIn({ is: 'ready' }, { steps })).text).not.toContain('avevi letto');
    expect(page(runIn({ is: 'ready' }, { steps, wasRead: true })).text).toContain(read);
    const none = [{ what: 'solve', is: 'not run' }] as const;
    expect(page(runIn({ is: 'ready' }, { steps: none })).text).not.toContain(solved);
  });

  it('says that the change is on another base, when nothing was in conflict', () => {
    const moved = "Intanto altri hanno cambiato il repository: la modifica ora è su com'è adesso";
    const textOf = (base: 'green' | 'not run', solve: 'green' | 'not run') => {
      const steps = [
        { what: 'base', is: base },
        { what: 'solve', is: solve },
      ] as const;
      return page(runIn({ is: 'ready' }, { steps })).text;
    };
    expect(textOf('green', 'not run')).toContain(moved);
    expect(textOf('not run', 'not run')).not.toContain(moved);
    expect(textOf('green', 'green')).not.toContain(moved);
  });

  it('shows what the review left, as text, and what was not tried', () => {
    const findings = [
      finding,
      { ...finding, is: 'left' },
      { ...finding, serious: true, is: 'left' },
    ] as const;
    const review = { findings, notTried: 'NOT TRIED' };
    const { html, text } = page(runIn({ is: 'at work' }, { review }));
    expect(text).toContain('Che cosa ha trovato la seconda lettura');
    expect(text).toContain('Vedi la cosa corretta');
    expect(text.match(/Lasciata/g)).toHaveLength(2);
    expect(text.match(/Perché: WHY/g)).toHaveLength(2);
    expect(text.match(/Grave/g)).toHaveLength(1);
    expect(html).toContain('WHAT &lt;b&gt;');
    expect(text).toMatch(/Che cosa non è stato provato NOT TRIED/);
  });

  it('says when the review found nothing, and nothing of a review that was not done', () => {
    const review = { findings: [], notTried: '' };
    const { text } = page(runIn({ is: 'ready' }, { review }));
    expect(text).toContain('Niente da correggere.');
    expect(text).not.toContain('non è stato provato');
    expect(page(runIn({ is: 'at work' })).text).not.toContain('ha trovato la seconda lettura');
  });

  it('shows all the text that would go to GitHub, as it is and never as HTML', () => {
    const pull = { title: 'fix: TITLE', body: '## WORDS\n\n<img src=x>\u202e\n\nCloses #12' };
    const { html, text } = page(runIn({ is: 'ready' }, { pull }));
    expect(text).toMatch(/Che cosa cambia Su GitHub si legge così\..* fix: TITLE/);
    expect(html).toContain('&lt;img src=x&gt;⟨U+202E⟩');
    expect(html).not.toContain('<img');
  });

  it('lets the person choose about something serious that was left', () => {
    const review = { findings: [{ ...finding, serious: true, is: 'left' } as const], notTried: '' };
    const now = { is: 'held', trouble: { why: 'serious' } } as const;
    const { text } = page(runIn(now, { review }));
    expect(text).toMatch(
      /non ha potuto correggere.*Falla correggere Vai avanti lo stesso.*ha trovato la seconda lettura .*Grave/,
    );
    expect(text).not.toContain(' Riprendi ');
    const out = page(runIn(now, { review }), { environment: 'signed out' }).text;
    expect(out).toContain('Accedi a Claude');
    expect(out).not.toMatch(/Falla correggere|Vai avanti lo stesso/);
  });

  it('shows what changed, and the lines as text', () => {
    const files: ChangedFile[] = [
      { path: 'src/a.ts', is: 'changed', added: 2, removed: 1 },
      { path: 'src/a.test.ts', is: 'new', added: 9, removed: 0 },
      { path: 'logo\u202e.png', is: 'new' },
      { path: 'link', is: 'deleted', odd: true, added: 0, removed: 1 },
    ];
    const { html, text } = page(runIn({ is: 'ready' }, { files }));
    expect(text).toContain('ho visto passare tutti i controlli');
    expect(text).toContain('4 file cambiati src/a.ts +2 −1 Cambiato Vedi le righe');
    expect(text).toContain('logo⟨U+202E⟩.png Nuovo Non è testo');
    expect(text).toMatch(/link \+0 −1 Cancellato È un collegamento/);
    expect(html).toContain('aria-label="Le righe di src/a.ts"');
  });
});
