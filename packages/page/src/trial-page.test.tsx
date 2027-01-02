import type { OwnChecks, Trial, TrialStep } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AT } from './fixtures/open.ts';
import { shown } from './fixtures/shown.tsx';
import { TrialPage, TrialReader, type TrialPageProps } from './trial-page.tsx';

const YESTERDAY = new Date(2026, 11, 30, 9, 5).getTime();

beforeEach(() => {
  vi.useFakeTimers({ now: AT });
});
afterEach(() => {
  vi.useRealTimers();
});

const SHOP = { id: 1, ownChecks: ['lint', 'test'] };
const OWN: OwnChecks = {
  is: 'there',
  scripts: [
    { name: 'lint', runs: 'eslint .\u202e' },
    { name: 'test', runs: 'vitest run' },
    { name: 'start', runs: 'node .' },
  ],
  supposed: ['lint', 'test'],
};
const acts = {
  ...{ onLook: vi.fn(), onConfirm: vi.fn(), onTry: vi.fn(), onStop: vi.fn() },
  ...{ onChange: vi.fn(), onEnvironment: vi.fn(), onBack: vi.fn() },
};
const page = (change: Partial<TrialPageProps> = {}) =>
  shown(
    <TrialPage
      {...{ repository: SHOP, name: 'shop', trial: undefined, environment: 'ready' }}
      told={undefined}
      {...acts}
      {...change}
    />,
  );

const STEPS: TrialStep[] = [
  { what: 'copy', is: 'green', ms: 2_100 },
  { what: 'packages', is: 'green', ms: 65_000 },
  { what: 'check', name: 'lint', is: 'green', ms: 300 },
  { what: 'check', name: 'test', is: 'green', ms: 9_000 },
];
const trial = (change: Partial<Trial> = {}, ...last: TrialStep[]): Trial => ({
  ...{ repository: 1, base: 'main', at: AT, commit: 'abcdef0123456789', is: 'over' },
  steps: [...STEPS.slice(0, STEPS.length - last.length), ...last],
  ...change,
});

describe('which checks run', () => {
  const choosing = { repository: { id: 1 }, told: { value: OWN } };
  const ticked = (html: string) =>
    [...html.matchAll(/role="checkbox"[^>]*/g)].map(([one]) => one.includes('aria-checked="true"'));

  it('is asked first, with those that look like checks already ticked', () => {
    const { html, text } = page(choosing);
    expect(text).toContain('I controlli di shop');
    expect(text).toContain('eslint .⟨U+202E⟩');
    expect(ticked(html)).toEqual([true, true, false]);
    expect(text).not.toContain('Prova i controlli');
  });

  it('starts again from what was confirmed, without what is there no more', () => {
    const repository = { id: 1, ownChecks: ['start', 'gone'] };
    const { html, text } = page({ ...choosing, repository, view: 'choice' });
    expect(ticked(html)).toEqual([false, false, true]);
    expect(text).toContain('Sono segnati quelli che hai confermato.');
    expect(text).not.toContain('gone');
  });

  it('cannot be confirmed with none', () => {
    const value = { ...OWN, supposed: [] };
    const { html, text } = page({ ...choosing, told: { value } });
    expect(text).toContain('Segnane almeno uno.');
    expect(html).toMatch(/<button[^>]*disabled[^>]*>(?:<[^>]*>)*Conferma/);
  });

  it.each<[OwnChecks, string]>([
    [{ is: 'not node' }, 'Non devi fare niente'],
    [{ is: 'no lockfile' }, 'manca il file package-lock.json'],
    [{ is: 'not readable' }, 'non si può leggere'],
    [{ is: 'no branch' }, "non c'è più su GitHub"],
    [{ is: 'there', scripts: [], supposed: [] }, 'non ha comandi per controllarsi'],
  ])('says why there is nothing to choose: %o', (value, why) => {
    const { html, text } = page({ ...choosing, told: { value } });
    expect(text).toContain(why);
    expect(html).not.toContain('role="checkbox"');
    // Nothing runs: there is nothing to say of what the checks can reach.
    expect(text).not.toContain('Che cosa possono raggiungere');
  });

  it('says that they are read, and why they could not be', () => {
    expect(page({ repository: { id: 1 } }).text).toContain('Leggo i controlli da GitHub…');
    const { text } = page({ ...choosing, told: { problem: { kind: 'no network' } } });
    expect(text).toMatch(/GitHub non si raggiunge.*Riprova/);
  });
});

describe('before a trial', () => {
  it('says what will run, and offers to try it', () => {
    const { text } = page();
    expect(text).toContain("Girano questi, uno dopo l'altro: lint, test.");
    expect(text).toContain('Prova i controlli Cambia i controlli');
    expect(text).not.toContain('Prima di provarli');
  });

  it('says what is missing for a container, and never a sign-in', () => {
    const { html, text } = page({ environment: 'not prepared' });
    expect(text).toContain("Prepara l'ambiente");
    expect(text).not.toContain('Claude');
    expect(html).toMatch(/<button[^>]*disabled[^>]*>(?:<[^>]*>)*Prova i controlli/);
    expect(page({ environment: 'signed out' }).text).not.toContain('Prima di provarli');
  });

  it('says that the last one was cut, and when, but not for another repository', () => {
    const { text } = page({ cut: { repository: 1, at: AT } });
    expect(text).toContain('Da provare Oggi alle 14:32 i controlli si sono interrotti');
    expect(page({ cut: { repository: 1, at: YESTERDAY } }).text).toContain(
      'Il 30 dic alle 09:05 i controlli si sono interrotti',
    );
    expect(page({ cut: { repository: 2, at: AT } }).text).not.toContain('interrotti');
  });

  it('does not show the trial of another repository', () => {
    expect(page({ trial: trial({ repository: 2 }) }).text).toContain('Da provare Girano questi');
  });
});

describe('a trial', () => {
  it('shows each step as it is, with the time it has taken', () => {
    const { text } = page({
      trial: trial(
        { is: 'running' },
        { what: 'check', name: 'lint', is: 'running', ms: 12_400 },
        { what: 'check', name: 'test', is: 'waiting' },
      ),
    });
    expect(text).toContain('I controlli girano Adesso: lint Sul commit abcdef0 di main.');
    expect(text).toContain('Copia dei file 2 s Fatto Pacchetti da npm 1 min e 5 s Fatto');
    expect(text).toContain('lint 12 s In corso test Aspetta');
    expect(text).toMatch(/Ferma /);
    expect(text).not.toContain('Prova di nuovo');
  });

  it('says that it is being stopped, until nothing runs any more', () => {
    const { text } = page({ trial: trial({ is: 'stopping' }) });
    expect(text).toContain('Li sto fermando…');
    expect(text).not.toMatch(/Ferma |Prova di nuovo/);
  });

  it('is green only when all is, and says what was tried', () => {
    const { text } = page({ trial: trial() });
    expect(text).toContain('Tutti verdi Provati oggi alle 14:32 sul commit abcdef0 di main.');
    expect(text).not.toContain('Può essere rosso');
    expect(page({ trial: trial({ at: YESTERDAY }) }).text).toContain(
      'Provati il 30 dic alle 09:05 sul commit abcdef0 di main.',
    );
    expect(text).toContain('Prova di nuovo Cambia i controlli');
  });

  it('goes back to the issue from which the person came, once all is green', () => {
    const back = "Torna all'issue";
    expect(page({ trial: trial(), ofIssue: true }).text).toContain(
      `${back} Prova di nuovo Cambia i controlli`,
    );
    expect(page({ trial: trial() }).text).not.toContain(back);
    const red = trial({}, { what: 'check', name: 'test', is: 'red', ms: 9_000 });
    for (const one of [red, trial({ is: 'running' })])
      expect(page({ trial: one, ofIssue: true }).text).not.toContain(back);
  });

  it('shows which one is red, and the end of what it printed as text', () => {
    const printed = 'one\n<b>two</b>\u202e';
    const { html, text } = page({
      trial: trial({}, { what: 'check', name: 'test', is: 'red', ms: 9_000, printed }),
    });
    expect(text).toContain("C'è del rosso");
    expect(text).toMatch(/test 9 s Rosso .*one <b>two<\/b>⟨U\+202E⟩/);
    expect(html).not.toContain('<b>two');
    // Beside the red, before what it printed: the repository can be right.
    expect(text).toMatch(/Rosso Può essere rosso anche solo per l'ambiente chiuso.* La fine/);
    const silent = trial({}, { what: 'check', name: 'test', is: 'too long', ms: 900_000 });
    expect(page({ trial: silent }).text).toContain(
      'test 15 min e 0 s Tempo scaduto Non ha stampato niente.',
    );
  });

  it.each<[Trial['trouble'], string]>([
    [{ why: 'other packages' }, "non vengono dall'indirizzo di npm"],
    [{ why: 'github', failure: { kind: 'no network' } }, 'GitHub non si raggiunge'],
  ])('says why the checks did not run: %o', (trouble, why) => {
    const steps: TrialStep[] = [
      { what: 'copy', is: 'red', ms: 100 },
      { what: 'packages', is: 'not run' },
      { what: 'check', name: 'lint', is: 'not run' },
    ];
    const { text } = page({ trial: trial({ steps, ...(trouble ? { trouble } : {}) }) });
    expect(text).toContain('I controlli non sono partiti');
    expect(text).toContain(why);
    expect(text).toContain('Copia dei file meno di 1 s Non riuscito');
  });

  it('leaves its place to the choice when the person asks for it, but not while it runs', () => {
    expect(page({ trial: trial(), view: 'ready' }).text).toContain('Da provare Girano questi');
    expect(page({ trial: trial({ is: 'running' }), view: 'ready' }).text).toContain('girano');
  });
});

it('the page shows the trial first, when there is one', () => {
  const { text } = shown(
    <TrialReader
      {...{ repository: SHOP, name: 'shop', trial: trial(), environment: 'ready' }}
      {...acts}
    />,
  );
  expect(text).toContain('Tutti verdi');
});
