import type { FailureKind, PullState, WhyUnknown } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AT, pull } from './fixtures/open.ts';
import { italian } from './languages/italian.ts';
import { notReading, pullWords, readAt } from './open-words.ts';

beforeEach(() => {
  vi.useFakeTimers({ now: AT });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the state of a pull request, in words', () => {
  const words = (state: PullState) => pullWords(italian, pull(1, { state }));

  it.each<[PullState, string, string | undefined]>([
    [{ is: 'green', skipped: [] }, 'Controlli passati', undefined],
    [{ is: 'green', skipped: ['Site', 'Docs'] }, 'Controlli passati', 'Saltati: Site, Docs'],
    [
      {
        is: 'red',
        failed: [
          { name: 'Tests', word: 'FAILURE' },
          { name: 'Build', word: 'TIMED_OUT' },
          { name: 'New', word: 'A_NEW_WORD' },
        ],
      },
      '3 controlli falliti',
      'Tests (fallito), Build (tempo scaduto), New (A_NEW_WORD)',
    ],
    [
      { is: 'waiting', running: ['Tests'], notStarted: [] },
      'Controlli in corso',
      'Non finiti: Tests',
    ],
    [{ is: 'waiting', running: [], notStarted: ['Tests'] }, 'In attesa', 'Non partiti: Tests'],
    [
      { is: 'waiting', running: ['Tests', 'Lint'], notStarted: ['Build'] },
      'Controlli in corso',
      'Non finiti: Tests, Lint. Non partiti: Build',
    ],
    [{ is: 'no required check' }, 'Nessun controllo richiesto', undefined],
  ])('%o', (state, label, why) => {
    expect(words(state)).toEqual(why === undefined ? { label } : { label, why });
  });

  it('says why, when it is not known', () => {
    const whys: WhyUnknown[] = [
      'not read',
      'not whole',
      'merge has checks',
      'merge not ready',
      'required not told',
      'app not told',
      'not counted',
    ];
    const all = whys.map((why) => words({ is: 'unknown', why, names: ['Tests'] }));
    for (const { label } of all) expect(label).toMatch(/^Non si sa( ancora)?$/);
    const reasons = all.map(({ why }) => why);
    expect(new Set(reasons).size).toBe(whys.length);
    expect(reasons.at(-1)).toContain('Tests');
    expect(reasons.at(-2)).toContain('Tests');
    expect(JSON.stringify(all)).not.toMatch(/verde/i);
  });

  it('says what else it waits for, when its checks are over', () => {
    const waits = [
      'its author',
      'a change',
      'another approval',
      'an update',
      'GitHub',
      'an answer of GitHub',
      'who can write',
      'your approval',
      'your ok, with no approval',
    ] as const;
    const all = waits.map((one) => pullWords(italian, pull(1, { waits: one })));
    for (const { label } of all) expect(label).toBe('Controlli passati');
    expect(new Set(all.map(({ why }) => why)).size).toBe(waits.length);
    const state = { is: 'green', skipped: ['Site'] } as const;
    expect(pullWords(italian, pull(1, { state, waits: 'an update' })).why).toBe(
      'Saltati: Site. Prima va aggiornata con il ramo di base',
    );
    for (const one of ['your ok', 'its state'] as const)
      expect(pullWords(italian, pull(1, { waits: one }))).toEqual({ label: 'Controlli passati' });
  });

  it('says the conflict first, and never looks ready', () => {
    const states: PullState[] = [
      { is: 'green', skipped: [] },
      { is: 'red', failed: [{ name: 'Tests', word: 'FAILURE' }] },
      { is: 'waiting', running: ['Tests'], notStarted: [] },
      { is: 'no required check' },
      { is: 'unknown', why: 'not read' },
    ];
    const all = states.map((state) => pullWords(italian, pull(1, { conflict: 'yes', state })));
    for (const { label, why } of all) {
      expect(label).toBe('In conflitto');
      expect(why).toMatch(/^Così non si può unire\. /);
      expect(why).not.toMatch(/verd/i);
    }
    expect(all[0]?.why).toContain('I controlli sono passati');
    expect(all[1]?.why).toContain('Tests (fallito)');
    expect(new Set(all.map(({ why }) => why)).size).toBe(states.length);
  });

  it('says that the conflict is not known yet, once', () => {
    const conflict = 'not known yet';
    const red = pullWords(italian, pull(1, { conflict, state: { is: 'red', failed: [] } }));
    expect(red.label).toBe('Un controllo è fallito');
    expect(red.why).toContain('Se è in conflitto non si sa ancora');
    const state = { is: 'unknown', why: 'merge not ready' } as const;
    expect(pullWords(italian, pull(1, { conflict, state })).why).not.toContain('conflitto');
  });

  it('has none for a change that goes into another branch, but its conflict', () => {
    const next = { base: 'next', state: undefined };
    const why = 'Va nel ramo next: i suoi controlli non si guardano';
    expect(pullWords(italian, pull(1, next))).toEqual({ label: 'Altro ramo', why });
    expect(pullWords(italian, pull(1, { ...next, conflict: 'yes' }))).toEqual({
      label: 'In conflitto',
      why: `Così non si può unire. ${why}`,
    });
  });
});

describe('how many are open, in words', () => {
  it('has the right words for none, one and many', () => {
    expect(italian.page.open(0, 0)).toBe('Nessuna issue aperta, nessuna PR aperta');
    expect(italian.page.open(1, 1)).toBe('1 issue aperta, 1 PR aperta');
    expect(italian.page.open(1118, 2)).toBe('1.118 issue aperte, 2 PR aperte');
  });

  it('says when only the newest are here, and of which repository', () => {
    expect(italian.cards.newest(100, 1118)).toBe('Qui ci sono le 100 più nuove su 1.118');
    expect(italian.cards.newest(100, 1118, 'shop')).toBe(
      'Di shop, qui ci sono le 100 più nuove su 1.118',
    );
    expect(italian.cards.newest(1, 1118)).toBe("Qui c'è la più nuova su 1.118");
    expect(italian.cards.newest(0, 3)).toBe('Aperte ma non lette: 3');
    expect(italian.cards.newest(0, 3, 'shop')).toBe('Di shop, aperte ma non lette: 3');
  });
});

describe('when it was read', () => {
  it('has the time, and the day too when it is not today', () => {
    expect(readAt(italian, AT)).toBe('Aggiornato alle 14:32');
    expect(readAt(italian, AT - 86_400_000)).toBe('Aggiornato il 30/12 alle 14:32');
  });
});

describe('why nothing is read', () => {
  it('has words for every reason, and never asks for a button that is not there', () => {
    const kinds: FailureKind[] = [
      'missing',
      'signed out',
      'refused',
      'bad configuration',
      'no network',
      'limit',
      'no answer',
      'unexpected',
      'not found',
    ];
    const all = kinds.map((kind) => notReading(italian, { kind }));
    expect(new Set(all).size).toBe(kinds.length);
    for (const words of all) expect(words).not.toMatch(/undefined|«|riprova\b(?! da solo)/i);
  });

  it('says until when', () => {
    expect(notReading(italian, { kind: 'limit', until: AT })).toContain('dalle 14:32');
    expect(italian.resting(AT)).toContain('14:32');
  });
});
