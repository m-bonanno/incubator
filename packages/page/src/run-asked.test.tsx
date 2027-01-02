import type { Requested, RunNow, RunState, RunStep } from '@monster-oven/core';
import { describe, expect, it, vi } from 'vitest';
import { NOT_ASKED, runIn } from './fixtures/run.ts';
import { shown } from './fixtures/shown.tsx';
import { createKeeper } from './keeper.ts';
import { RunPage, type RunPageProps } from './run-page.tsx';

const page = (now: RunNow, more: Partial<RunState> = {}, props: Partial<RunPageProps> = {}) =>
  shown(
    <RunPage
      {...{ run: runIn(now, more), name: 'shop', environment: 'ready', told: undefined }}
      {...{ onEnvironment: vi.fn(), onAct: vi.fn(), onLines: vi.fn(), onBack: vi.fn() }}
      {...{ ...NOT_ASKED, ...props }}
    />,
  );
const READY: RunNow = { is: 'ready' };
const out = { branch: '12-made-up', found: [], account: 'made-up-person' };
const FILE = { path: 'src/a.ts', is: 'changed', added: 1, removed: 1 } as const;
const OTHER = { path: 'src/b.ts', is: 'changed', added: 2, removed: 0 } as const;
const ready: Partial<RunState> = {
  ...{ out, canAsk: true, files: [FILE, OTHER], pull: { title: 'PULL TITLE', body: 'BODY' } },
  review: { findings: [], notTried: '' },
};
const WISH: Requested = { text: 'DARKER <b>green</b>' };
const DONE: Requested = {
  ...WISH,
  answer: { words: 'IT IS DARKER', notTried: 'NOT ON A PHONE' },
  files: [FILE],
};
const NO: Requested = { ...WISH, answer: { words: 'IT IS ANOTHER WORK', notTried: '' }, files: [] };
const isOff = (html: string, button: string) =>
  new RegExp(`<button[^>]*disabled=""[^>]*>(?:(?!</button>).)*${button}`).test(html);

describe('a finished work', () => {
  it('can be asked to be otherwise, under the sending, with a way to it at the top', () => {
    const { text, html } = page(READY, ready);
    expect(text).toMatch(/Leggila, poi decidi .*Vai all'invio Vai a chiedere una modifica .*BODY/);
    expect(text).toMatch(
      /Mandala su GitHub .*Vuoi cambiare qualcosa prima\? .*Su GitHub non va niente\. Chiedi la modifica/,
    );
    expect(html).toContain('href="#ask"');
    expect(html).toContain('id="ask"');
    expect(isOff(html, 'Chiedi la modifica')).toBe(true);
    expect(isOff(html, 'Mandala su GitHub')).toBe(false);
    expect(text).not.toMatch(/Cancella il testo|un'altra issue/);
  });

  it('is not sent while a change is written and not asked for', () => {
    const { text, html } = page(READY, ready, { written: 'DARKER', isBusy: true });
    expect(isOff(html, 'Mandala su GitHub')).toBe(true);
    expect(isOff(html, 'Chiedi la modifica')).toBe(false);
    expect(text).toContain('Qui sotto hai scritto una modifica');
    expect(text).toContain('Cancella il testo');
    expect(text).toContain("Claude sta facendo un'altra issue");
  });

  it('says when Claude is not ready, and keeps what is written', () => {
    const props = { written: 'DARKER', environment: 'signed out' } as const;
    const { text, html } = page(READY, ready, props);
    expect(text).toContain('Accedi a Claude');
    expect(text).toContain('DARKER');
    expect(isOff(html, 'Chiedi la modifica')).toBe(true);
  });

  it('has no such field when it cannot be asked', () => {
    const { text } = page(READY, { out });
    expect(text).not.toMatch(/Vuoi cambiare|chiedere una modifica|chiedi una modifica/);
  });
});

describe('what was asked for', () => {
  it('is read first, then what Claude says, what has changed, and all the work', () => {
    const { text, html } = page(READY, { ...ready, asked: [DONE], back: 'as it was' });
    expect(text).toMatch(
      /Leggi che cosa è cambiato, poi decidi .*Hai chiesto DARKER <b>green<\/b> Claude risponde IT IS DARKER Torna a com'era… .*Che cosa è cambiato da quando l'hai letta src\/a\.ts .*tutto il lavoro, per intero\. Che cosa cambia .*2 file cambiati/,
    );
    expect(html).not.toContain('<b>green');
    // Claude says it: the program cannot know it.
    expect(text).not.toMatch(/come hai chiesto|ha fatto quello/);
    expect(text).toMatch(/Che cosa non è stato provato NOT ON A PHONE/);
    expect(text).toContain('Da sapere prima: qualcosa non è stato provato.');
  });

  it('is said when nothing was changed for it, with a way to make it an idea', () => {
    const { text } = page(READY, { ...ready, asked: [NO] });
    expect(text).toMatch(
      /Claude non ha cambiato niente .*IT IS ANOTHER WORK Apri come nuova idea…/,
    );
    expect(text).not.toMatch(/Torna a com'era|da quando l'hai letta/);
  });

  it('can still be taken back when a later one has changed nothing', () => {
    const { text } = page(READY, { ...ready, asked: [DONE, NO], back: 'as it was' });
    expect(text).toMatch(
      /Apri come nuova idea… Torna a com'era… .*l'ultima richiesta che ha cambiato qualcosa/,
    );
  });

  it('is not taken back without asking once it is done', () => {
    const trouble = { why: 'failed twice', of: 'still in conflict' } as const;
    const { text } = page({ is: 'held', trouble }, { asked: [DONE], back: 'on the new base' });
    expect(text).toContain("Torna a com'era…");
    expect(text).not.toContain('senza questa modifica');
  });

  it('is not said to have failed when it is its text that did', () => {
    const trouble = { why: 'failed twice', of: 'other title' } as const;
    const steps: RunStep[] = [
      ...[{ what: 'asked', is: 'green' } as const, { what: 'review', is: 'green' } as const],
      { what: 'text', is: 'green' },
    ];
    const now = { is: 'held', trouble } as const;
    const { text } = page(now, { asked: [WISH], back: 'as it was', steps });
    expect(text).toContain('un titolo che non segue la regola');
    expect(text).not.toContain('due volte a fare quello che hai chiesto');
    expect(text).toContain('Se riprendi, fa altri due tentativi da qui.');
  });

  it('has under the answer what was put right after it', () => {
    const finding = { where: 'src/a.ts', why: 'WHY', serious: false } as const;
    const review = {
      findings: [
        { ...finding, what: 'TOO PALE', is: 'fixed' },
        { ...finding, what: 'TOO SLOW', is: 'left' },
      ],
      notTried: '',
    } as const;
    const { text } = page(READY, { ...ready, review, asked: [DONE] });
    expect(text).toMatch(
      /IT IS DARKER Queste parole sono di prima della seconda lettura, che poi ha messo a posto: TOO PALE Che cosa/,
    );
    // Then the work is as it was before, and what was put right is older than the answer.
    expect(page(READY, { ...ready, review, asked: [NO] }).text).not.toContain('Queste parole');
    expect(page(READY, { ...ready, asked: [DONE] }).text).not.toContain('Queste parole');
  });

  it('can make the work large, and then the page says how large', () => {
    const large = { ...FILE, added: 1_200, removed: 50 };
    const { text } = page(READY, { ...ready, files: [large, OTHER], asked: [DONE] });
    expect(text).toContain(
      'Il lavoro è diventato grande: 2 file e 1.252 righe cambiate. Leggilo tutto prima di mandarlo.',
    );
    const many = Array.from({ length: 11 }, () => ({ path: 'a.png', is: 'deleted' }) as const);
    const one = page(READY, { ...ready, files: [...many, { ...FILE, added: 1, removed: 0 }] });
    expect(one.text).toContain('12 file e 1 riga cambiata.');
    for (const now of [{ is: 'at work' }, { is: 'pausing' }] as const) {
      expect(page(now, { files: [large], asked: [WISH] }).text).not.toContain('diventato grande');
    }
    expect(page(READY, { ...ready, asked: [DONE] }).text).not.toContain('diventato grande');
  });

  it('has those of before with how it was done', () => {
    const first = { ...DONE, text: 'FIRST WISH' };
    const { text } = page(READY, { ...ready, asked: [first, DONE], spent: 1 });
    expect(text).toMatch(/Hai chiesto DARKER/);
    expect(text).not.toMatch(/Hai chiesto FIRST/);
  });

  it('is shown while Claude is at it, with what is done again', () => {
    const check = (what: 'before' | 'after', is: RunStep['is']) => ({ what, name: 'lint', is });
    const steps: RunStep[] = [
      ...[check('before', 'green'), { what: 'change', is: 'green' } as const],
      ...[{ what: 'asked', is: 'running', ms: 9_000 } as const, check('after', 'waiting')],
      ...[{ what: 'review', is: 'waiting' } as const],
    ];
    const { text } = page({ is: 'at work' }, { asked: [WISH], steps, spent: 70_000 });
    expect(text).toMatch(
      /Claude fa quello che hai chiesto Da 9 s\. In tutto 1 min e 10 s, compreso/,
    );
    expect(text).toContain('Hai chiesto DARKER');
    expect(text).toMatch(
      /Claude scrive la modifica .*1 controllo, prima di quello che hai chiesto/,
    );
    expect(text).toContain('Si ripete, perché la modifica non è più quella');
    expect(text).not.toContain("Torna a com'era");
  });

  it('can be taken back while it waits for its turn', () => {
    const { text } = page({ is: 'waiting' }, { asked: [WISH], back: 'as it was' });
    expect(text).toMatch(/Torna a com'era Claude non ha ancora iniziato quello che hai chiesto\./);
  });

  it('leaves two ways on when it did not work out', () => {
    const trouble = { why: 'failed twice', of: 'checks red' } as const;
    const { text } = page(
      { is: 'held', trouble },
      { asked: [WISH], back: 'on the new base', steps: [] },
    );
    expect(text).toMatch(
      /Claude ha provato due volte a fare quello che hai chiesto\..* Riprendi Torna a com'era Se riprendi, fa altri due tentativi da qui\. Se torni a com'era, .* non è pronto subito\./,
    );
    expect(text).not.toContain('oppure buttala');
  });
});

describe('a work that went back to how it was', () => {
  const back = { ...ready, unsent: 'DARKER' };

  it('says so, and where the words are', () => {
    const { text } = page(READY, { ...back, wentBack: 'as it was' }, { written: 'DARKER' });
    expect(text).toMatch(/Leggila, poi decidi È tornata com'era .*nel campo in fondo/);
    const moved = page(READY, {
      ...{ ...back, wentBack: 'on the new base', asked: [DONE] },
      steps: [{ what: 'base', is: 'green' }],
    }).text;
    expect(moved).toContain("ma sul repository com'è adesso");
    expect(moved).not.toMatch(/Intanto altri|Hai chiesto/);
  });

  it('is a work as any other once they are deleted', () => {
    const { text } = page(READY, { ...ready, wentBack: 'as it was' });
    expect(text).not.toContain('È tornata');
    expect(text).toContain('o chiedi una modifica');
  });

  it('says what goes on while it is put on the new base', () => {
    const { text } = page({ is: 'at work' }, { ...back, wentBack: 'on the new base' });
    expect(text).toContain('Torno al lavoro di prima della tua ultima richiesta');
  });
});

describe('what the person writes of a change', () => {
  const run = (more: Partial<RunState>) => runIn(READY, more);
  const send = () => Promise.resolve();

  it('is the last that was written here, also when the engine does not have it yet', () => {
    const keeper = createKeeper();
    expect(keeper.writtenOf(run({ unsent: 'FROM BEFORE' }))).toBe('FROM BEFORE');
    keeper.keep('made-up-run', { at: 0, text: 'NEWER' }, send);
    expect(keeper.writtenOf(run({ unsent: 'FROM BEFORE' }))).toBe('NEWER');
  });

  it('is not that of a request that was made, nor older than what came back with one', () => {
    const keeper = createKeeper();
    keeper.keep('made-up-run', { at: 0, text: 'DARKER' }, send);
    expect(keeper.writtenOf(run({ asked: [DONE] }))).toBe('');
    keeper.forget('made-up-run');
    expect(keeper.writtenOf(run({ unsent: 'DARKER, AND MORE' }))).toBe('DARKER, AND MORE');
  });
});
