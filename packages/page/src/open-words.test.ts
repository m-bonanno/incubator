import type { FailureKind, PullState, WhyUnknown } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AT } from './fixtures/open.ts';
import { notReading, readAt, resting, stateWords } from './open-words.ts';

beforeEach(() => {
  vi.useFakeTimers({ now: AT });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the state of a pull request, in words', () => {
  it.each<[PullState, string]>([
    [{ is: 'green', skipped: [] }, 'Verde'],
    [{ is: 'green', skipped: ['Site', 'Docs'] }, 'Verde. Saltati: Site, Docs'],
    [
      {
        is: 'red',
        failed: [
          { name: 'Tests', word: 'FAILURE' },
          { name: 'Build', word: 'TIMED_OUT' },
          { name: 'New', word: 'A_NEW_WORD' },
        ],
      },
      'Rossa: Tests (fallito), Build (tempo scaduto), New (A_NEW_WORD)',
    ],
    [{ is: 'waiting', running: ['Tests'], notStarted: [] }, 'In attesa: Tests'],
    [{ is: 'waiting', running: [], notStarted: ['Tests'] }, 'In attesa. Non partiti: Tests'],
    [
      { is: 'waiting', running: ['Tests', 'Lint'], notStarted: ['Build'] },
      'In attesa: Tests, Lint. Non partiti: Build',
    ],
    [{ is: 'no required check' }, 'Nessun controllo richiesto'],
  ])('%o', (state, words) => {
    expect(stateWords(state)).toBe(words);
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
    const all = whys.map((why) => stateWords({ is: 'unknown', why, names: ['Tests'] }));
    for (const words of all) expect(words).toMatch(/^Non si sa(:| ancora:) /);
    expect(new Set(all).size).toBe(whys.length);
    expect(all.at(-1)).toContain('Tests');
    expect(all.at(-2)).toContain('Tests');
    expect(all.join()).not.toMatch(/verde/i);
  });
});

describe('when it was read', () => {
  it('has the time, and the day too when it is not today', () => {
    expect(readAt(AT)).toBe('Letto alle 14:32');
    expect(readAt(AT - 86_400_000)).toBe('Letto il 30/12 alle 14:32');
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
    const all = kinds.map((kind) => notReading({ kind }));
    expect(new Set(all).size).toBe(kinds.length);
    for (const words of all) expect(words).not.toMatch(/undefined|«|riprova\b(?! da solo)/i);
  });

  it('says until when', () => {
    expect(notReading({ kind: 'limit', until: AT })).toContain('dalle 14:32');
    expect(resting(AT)).toContain('14:32');
  });
});
