import type { PrivateIn, RunNow, RunState, RunTrouble, State } from '@monster-oven/core';
import { describe, expect, it, vi } from 'vitest';
import { Factory } from './factory.tsx';
import { added, issue, merged, NOTHING, open, pull } from './fixtures/open.ts';
import { NOT_ASKED, runIn } from './fixtures/run.ts';
import { shown } from './fixtures/shown.tsx';
import { RunPage } from './run-page.tsx';

const BRANCH = '12-title-3f9a1c2b';
const PULL = { title: 'PULL TITLE', body: 'BODY' };
const account = 'made-up-person';
const out = (...found: PrivateIn[]) => ({ pull: PULL, out: { branch: BRANCH, found, account } });
const page = (now: RunNow, more: Partial<RunState> = {}) =>
  shown(
    <RunPage
      {...{ run: runIn(now, more), name: 'shop', environment: 'signed out', told: undefined }}
      {...NOT_ASKED}
      {...{ onEnvironment: vi.fn(), onAct: vi.fn(), onLines: vi.fn(), onBack: vi.fn() }}
    />,
  );
const held = (trouble: RunTrouble) => page({ is: 'held', trouble }, out()).text;

describe('a change that is ready to go', () => {
  it('goes only with a press, which says what will be public', () => {
    const { text } = page({ is: 'ready' }, out());
    expect(text).toMatch(
      /La mandi su GitHub\? Apre una pull request, cioè una proposta.* ti chiedo un altro sì\. Mandala su GitHub /,
    );
    expect(text).toContain(`il tuo account GitHub «${account}», nel ramo ${BRANCH}.`);
    // It is not Claude who sends it.
    expect(text).not.toContain('Accedi a Claude');
  });

  it('is asked about after all that there is to read, and the way down to it is at the top', () => {
    const review = {
      findings: [
        { where: 'a:1', what: 'LEFT', why: 'WHY', serious: false, is: 'left' },
        { where: 'b:1', what: 'FIXED', why: 'WHY', serious: false, is: 'fixed' },
      ],
      notTried: 'NOT TRIED',
    } as const;
    const files = [{ path: 'src/a.ts', is: 'new', added: 1, removed: 0 }] as const;
    const steps = [{ what: 'change', is: 'green', ms: 70_000 }] as const;
    const { text, html } = page(
      { is: 'ready' },
      { ...out(), review, files, steps, spent: 70_000, solved: [{ files: ['a'], words: 'BOTH' }] },
    );
    expect(text).toMatch(
      /Tocca a te Finita Leggila, poi decidi .*Vai all'invio Che cosa cambia .*PULL TITLE .*BOTH .*LEFT .*Vedi la cosa corretta .*NOT TRIED .*1 file cambiato .*Come è stata fatta Tutti i passi a posto, in 1 min e 10 s di lavoro, senza contare le attese La mandi su GitHub\? Da sapere prima: 1 cosa trovata e lasciata com'è, qualcosa non è stato provato\. .*Mandala su GitHub .*Non la vuoi\? Mettila da parte /,
    );
    expect(text.match(/Mandala su GitHub/g)).toHaveLength(1);
    expect(html).toContain('href="#send"');
    expect(html).toContain('id="send"');
  });

  it('says nothing to know first when there is nothing, and no time that is not known', () => {
    const review = { findings: [], notTried: '' };
    const steps = [{ what: 'change', is: 'green', ms: 70_000 }] as const;
    const { text } = page({ is: 'ready' }, { ...out(), review, steps });
    expect(text).not.toContain('Da sapere prima');
    expect(text).toContain('Tutti i passi a posto La mandi');
  });

  it('has no such button while it has no text', () => {
    const { text } = page({ is: 'ready' });
    expect(text).not.toMatch(/Mandala su GitHub|Vai all'invio/);
  });

  it('has no such button while it is not known with which account it goes', () => {
    const { text } = page({ is: 'ready' }, { pull: PULL, out: { branch: BRANCH, found: [] } });
    expect(text).toContain('Non so ancora con quale account di GitHub partirebbe');
    expect(text).not.toContain(' Mandala su GitHub ');
  });

  it('asks first about what is private, and says where it is', () => {
    const { text, html } = page(
      { is: 'ready' },
      out(
        { where: 'text', found: [{ kind: 'computer', text: 'gino' }] },
        { where: 'file', path: 'src/a\u202e.ts', found: [{ kind: 'email', text: 'a<b>@c.it' }] },
      ),
    );
    expect(text).toContain('Ho trovato 2 dati privati Non ho mandato niente.');
    expect(text).toContain(
      'Il nome di questo computer o di chi lo usa: gino Nel testo della pull request',
    );
    expect(text).toContain('Un indirizzo email: a<b>@c.it src/a⟨U+202E⟩.ts');
    expect(html).not.toContain('<b>@c.it');
    expect(text).toContain(' Non è privato: mandala su GitHub ');
    expect(text).not.toMatch(/ Mandala su GitHub /);
  });
});

describe('a change that goes out', () => {
  it('shows at what it is, and cannot be thrown away', () => {
    const steps = [
      { what: 'branch', is: 'green' },
      { what: 'commit', is: 'running' },
      { what: 'pull', is: 'waiting' },
    ] as const;
    const { text } = page({ is: 'sending' }, { ...out(), steps });
    expect(text).toContain('La sto mandando su GitHub…');
    expect(text).toContain('Guardo ancora una volta che sia tutto');
    expect(text).toMatch(
      /La sto mandando su GitHub… Ci metto la modifica, in un commit .* Su GitHub In corso .*Creo il ramo su GitHub Fatto Ci metto la modifica.* In corso Apro/,
    );
    expect(text).toContain(' Ferma ');
    expect(text).not.toMatch(/Butta il lavoro|Metti in pausa|Mandala su GitHub/);
  });

  it('says that GitHub cannot be asked, and that nothing is made twice', () => {
    const { text } = page({ is: 'sending', waits: { kind: 'no network' } }, out());
    expect(text).toMatch(/GitHub non si raggiunge.*niente nasce due volte/);
  });

  it('leads to its pull request when it is there', () => {
    const { text, html } = page({ is: 'opened', number: 300, url: 'https://github.com/x' }, out());
    expect(text).toContain('La sua pull request è aperta È la PR 300 su GitHub');
    expect(html).toContain('href="https://github.com/x"');
    expect(html).toContain('aria-label="Apri su GitHub: PR 300"');
    expect(text).not.toMatch(/Ferma |Butta il lavoro/);
  });

  it.each<[RunTrouble, string, boolean]>([
    [{ why: 'github', failure: { kind: 'signed out' } }, 'gh', true],
    [{ why: 'not taken', of: 'branch' }, 'prossimo tentativo. Quando', true],
    [
      { why: 'not taken', of: 'commit', said: 'NO <b>' },
      'senza la modifica. Dice: «NO <b>».',
      true,
    ],
    [{ why: 'not taken', of: 'pull', said: 'NO' }, 'Il ramo con la modifica è già lì.', true],
    [{ why: 'not ours' }, 'Non ci scrivo sopra', false],
    [{ why: 'branch gone' }, 'rifaccio quello che manca', true],
    [{ why: 'issue closed' }, "L'issue su GitHub è chiusa", true],
    [{ why: 'other account', account: 'x\u202e' }, 'account di GitHub «x⟨U+202E⟩», e non', true],
    [{ why: 'other now', than: 'history' }, 'riporterebbe quello che ne è stato tolto', false],
    [{ why: 'other now', than: 'base gone' }, 'non trovo più il ramo di base', false],
    [{ why: 'cannot send', of: 'mode', files: ['run.sh'] }, 'collegamenti: run.sh.', false],
    [{ why: 'cannot send', of: 'rewritten', files: ['v.ts'] }, 'li ha dati: v.ts.', false],
  ])('says why it did not go, and whether it can: %o', (trouble, words, canGo) => {
    const text = held(trouble);
    expect(text).toContain(words);
    expect(text.includes(' Riprendi ')).toBe(canGo);
    expect(text).toContain('Butta il lavoro…');
    expect(text).not.toContain('Accedi a Claude');
  });
});

describe('one that was stopped while it went out', () => {
  it('says what is not known before it is thrown away', () => {
    const { text } = page({ is: 'stopped', onGitHub: 'asked' }, out());
    expect(text).toContain('una richiesta era già partita per GitHub');
    expect(text).toContain('Se butti il lavoro prima, guarda su GitHub');
    expect(text).toContain('Butta il lavoro…');
  });

  it.each([
    ['branch', 'già su GitHub, senza la modifica'],
    ['commit', 'con la modifica e senza pull request'],
  ] as const)('says what is there of it: %s', (onGitHub, words) => {
    const { text } = page({ is: 'stopped', onGitHub }, out());
    expect(text).toContain(words);
    expect(text).toContain('Butta il lavoro…');
  });
});

describe('the stations', () => {
  const factory = (told: Partial<State>, chosen?: number) => {
    const { html, text } = shown(
      <Factory
        {...{ state: { ...NOTHING, ...told }, wide: true, chosen }}
        {...{ onChoose: vi.fn(), onAdd: vi.fn(), onProfile: vi.fn(), onChecks: vi.fn() }}
        {...{ onRemove: vi.fn(), onJournal: vi.fn(), onNewIdea: vi.fn(), onIdea: vi.fn() }}
        {...{ onRun: vi.fn(), onTrial: vi.fn(), onPull: vi.fn(), seen: new Set<string>() }}
        issues={{ onRead: vi.fn(), onStart: vi.fn(), onMove: vi.fn(), onTriage: vi.fn() }}
      />,
    );
    const [, after = ''] = text.split('Un passo alla volta, sempre provato');
    const [work = '', checks = ''] = after.split('Le modifiche proposte (PR)');
    return { html, work, checks };
  };
  const now = { is: 'opened', number: 300, url: 'https://github.com/x' } as const;
  const opened = runIn(now, out());

  it('have one that was just opened among the checks, before GitHub gives it', () => {
    const shop = added(1, 'acme/shop', { open: open([issue(12, 'Title 12')]) });
    const { work, checks, html } = factory({ repositories: [shop], runs: [opened] });
    expect(work).toContain('Niente qui');
    expect(checks).toContain('Non si sa ancora PULL TITLE');
    expect(checks).toContain("GitHub l'ha appena ricevuta");
    expect(checks).not.toContain('Nessuna PR aperta');
    expect(html).toContain('href="https://github.com/x"');
  });

  it('have it once when GitHub gives it', () => {
    const one = pull(300, { title: 'PULL TITLE' });
    const shop = added(1, 'acme/shop', { open: open([], [one]) });
    const { checks } = factory({ repositories: [shop], runs: [opened] });
    expect(checks.match(/PULL TITLE/g)).toHaveLength(1);
    expect(checks).not.toContain("GitHub l'ha appena ricevuta");
  });

  it('do not have it among the checks when it was merged already', () => {
    const one = merged(300, { is: 'not known' }, { title: 'PULL TITLE' });
    const shop = added(1, 'acme/shop', { open: open([]), merged: [one] });
    const { checks } = factory({ repositories: [shop], runs: [opened] });
    expect(checks).not.toContain("GitHub l'ha appena ricevuta");
    expect(checks.match(/PULL TITLE/g)).toHaveLength(1);
  });

  it('say what to do with a red one, once and only then', () => {
    const red = (n: number) =>
      pull(n, { state: { is: 'red', failed: [{ name: 'test', word: 'FAILURE' }] } });
    const withPulls = (...pulls: ReturnType<typeof red>[]) =>
      factory({ repositories: [added(1, 'acme/shop', { open: open([], pulls) })] }).checks;
    expect(withPulls(red(1), red(2)).match(/Se una è rossa, aprila su GitHub/g)).toHaveLength(1);
    expect(withPulls(pull(1))).not.toContain('Se una è rossa');
  });

  it('say what to do when a check never starts, once and only then', () => {
    const waiting = (n: number, running: string[], notStarted: string[]) =>
      pull(n, { state: { is: 'waiting', running, notStarted } });
    const withPulls = (...pulls: ReturnType<typeof waiting>[]) =>
      factory({ repositories: [added(1, 'acme/shop', { open: open([], pulls) })] }).checks;
    const two = withPulls(waiting(1, [], ['test']), waiting(2, ['lint'], ['test']));
    expect(two.match(/Se un controllo non parte/g)).toHaveLength(1);
    expect(withPulls(waiting(1, ['test'], []))).not.toContain('Se un controllo non parte');
  });

  it('do not say to wait for the checks of one in conflict: none starts', () => {
    const state = { is: 'waiting', running: [], notStarted: ['test'] } as const;
    const list = [pull(1, { state, conflict: 'yes' }), pull(2, { conflict: 'yes' })];
    const { checks } = factory({
      repositories: [added(1, 'acme/shop', { open: open([], list) })],
    });
    expect(checks).not.toContain('Se un controllo non parte');
    expect(checks.match(/non parte nessun controllo/g)).toHaveLength(1);
  });
});
