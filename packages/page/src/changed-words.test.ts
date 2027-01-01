import type { Change } from '@monster-oven/core';
import { describe, expect, it } from 'vitest';
import { facts } from '../../core/src/fixtures/facts.ts';
import { changedWords } from './changed-words.ts';
import { english } from './languages/english.ts';
import { italian } from './languages/italian.ts';

const { ways, checks, approvals } = facts();
const queue = { source: 'ruleset', rule: 'merge_queue', value: { size: 5 } } as const;
const flow = '.github/workflows/release.yml';
const LIMITS = {
  english: 'Other limits of GitHub, which Monster Oven does not check',
  italian: 'Altri limiti di GitHub, che Monster Oven non controlla',
};
const QUEUE = {
  english: 'PRs are merged through a queue of GitHub (merge_queue)',
  italian: 'Le PR si uniscono passando da una coda di GitHub (merge_queue)',
};

describe('what changed, in plain words', () => {
  it.each<[Change, string[], string[]]>([
    [
      {
        point: 'base',
        before: { name: 'main', is: 'there' },
        after: { name: 'main', is: 'renamed', to: 'trunk' },
      },
      ['Base branch', 'main', 'It is now called “trunk”'],
      ['Ramo di base', 'main', 'Ora si chiama «trunk»'],
    ],
    [
      {
        point: 'base',
        before: { name: 'main', is: 'there' },
        after: { name: 'main', is: 'gone' },
      },
      ['Base branch', 'main', 'It is no longer on GitHub: choose another branch'],
      ['Ramo di base', 'main', 'Non è più su GitHub: scegli un altro ramo'],
    ],
    [
      { point: 'defaultBranch', before: 'main', after: 'next' },
      ['Default branch on GitHub', 'main', 'next'],
      ['Ramo predefinito su GitHub', 'main', 'next'],
    ],
    [
      { point: 'ways', before: ways, after: { list: ['merge'], whole: true } },
      ['How it is merged', 'One commit per PR, Merge commit', 'Merge commit'],
      ['Come si unisce', 'Un commit per PR, Commit di unione', 'Commit di unione'],
    ],
    [
      { point: 'ways', before: ways, after: { list: [], whole: true } },
      ['How it is merged', 'One commit per PR, Merge commit', 'None'],
      ['Come si unisce', 'Un commit per PR, Commit di unione', 'Nessuno'],
    ],
    [
      {
        point: 'checks',
        before: checks,
        after: { list: [{ name: 'Tests' }, { name: 'Lint' }, { name: 'Docs' }], whole: true },
      },
      ['Required checks', '2', '3. New: Lint, Docs. No longer there: Build'],
      ['Controlli richiesti', '2', '3. Nuovi: Lint, Docs. Tolti: Build'],
    ],
    [
      { point: 'checks', before: { list: [], whole: false }, after: { list: [], whole: true } },
      ['Required checks', 'Not known', 'None'],
      ['Controlli richiesti', 'Non si sa', 'Nessuno'],
    ],
    [
      { point: 'approvals', before: approvals, after: { count: 2, whole: false } },
      ['Required approvals', '1', 'At least 2'],
      ['Approvazioni richieste', '1', 'Almeno 2'],
    ],
    [
      { point: 'approvals', before: approvals, after: { count: 0, whole: true } },
      ['Required approvals', '1', 'None'],
      ['Approvazioni richieste', '1', 'Nessuna'],
    ],
    [
      { point: 'upToDate', before: { told: false }, after: { told: true, value: true } },
      ['To be updated before a merge', 'Not known', 'Yes'],
      ['Da aggiornare prima di unire', 'Non si sa', 'Sì'],
    ],
    [
      { point: 'account', before: 'administrator', after: 'none' },
      ['What you can do', 'Administrator', 'You cannot write'],
      ['Cosa puoi fare tu', 'Amministratore', 'Non puoi scrivere'],
    ],
    [
      {
        point: 'unhandled',
        before: { list: [queue], whole: true },
        after: {
          list: [
            { ...queue, value: { size: 6 } },
            { source: 'classic', rule: 'made_up' },
          ],
          whole: true,
        },
      },
      [
        LIMITS.english,
        QUEUE.english,
        `New: A rule that Monster Oven does not know (made_up). With another value: ${QUEUE.english}`,
      ],
      [
        LIMITS.italian,
        QUEUE.italian,
        `Nuovi: Una regola che Monster Oven non conosce (made_up). Con un altro valore: ${QUEUE.italian}`,
      ],
    ],
    [
      {
        point: 'unhandled',
        before: { list: [queue], whole: true },
        after: { list: [], whole: true },
      },
      [LIMITS.english, QUEUE.english, 'None'],
      [LIMITS.italian, QUEUE.italian, 'Nessuno'],
    ],
    [
      {
        point: 'release',
        before: { how: 'by itself', workflow: flow },
        after: { is: 'gone' },
      },
      [
        'When a version comes out',
        'By itself, after a merge: release.yml',
        'The workflow is no longer on this branch',
      ],
      [
        'Quando esce una versione',
        "Da sola, dopo un'unione: release.yml",
        'Il workflow non è più su questo ramo',
      ],
    ],
    [
      { point: 'release', before: { how: 'by itself', workflow: flow }, after: { is: 'off' } },
      [
        'When a version comes out',
        'By itself, after a merge: release.yml',
        'The workflow is turned off',
      ],
      ['Quando esce una versione', "Da sola, dopo un'unione: release.yml", 'Il workflow è spento'],
    ],
    [
      {
        point: 'release',
        before: { how: 'never' },
        after: { is: 'possible', by: [flow, '.releaserc.json'] },
      },
      [
        'When a version comes out',
        'Never',
        'There is something new that can release: release.yml, .releaserc.json',
      ],
      [
        'Quando esce una versione',
        'Mai',
        "C'è qualcosa di nuovo che può rilasciare: release.yml, .releaserc.json",
      ],
    ],
  ])('says $point', (change, inEnglish, inItalian) => {
    const said = [english, italian].map((words) => {
      const { name, before, now } = changedWords(words, change);
      return [name, before, now];
    });
    expect(said).toEqual([inEnglish, inItalian]);
  });

  it('names the app of a check that another app has to answer now', () => {
    const change: Change = {
      point: 'checks',
      before: { list: [{ name: 'Build', app: 1 }], whole: true },
      after: { list: [{ name: 'Build', app: 2 }], whole: true },
    };
    expect(changedWords(english, change).now).toBe(
      '1. New: Build (App number 2). No longer there: Build (App number 1)',
    );
  });
});
