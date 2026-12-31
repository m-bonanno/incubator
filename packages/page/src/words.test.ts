import type { FailureKind, Facts, Refused, Unhandled, WhyNot } from '@monster-oven/core';
import { describe, expect, it } from 'vitest';
import { looked } from './fixtures/looked.ts';
import { italian } from './languages/italian.ts';
import { lineOf, notHandled, problem, protectionMissing, signsOf } from './words.ts';

describe('a line of the list', () => {
  it('is the name alone when it can be chosen', () => {
    expect(lineOf(italian, { id: 1, name: 'acme/shop' })).toBe('acme/shop');
  });

  it.each<[WhyNot, string]>([
    ['added', 'già aggiunto'],
    ['archived', 'archiviato'],
    ['no issues', 'le issue sono spente'],
    ['no pull requests', 'le pull request sono spente'],
    ['empty', 'vuoto'],
    ['cannot write', 'il tuo account non può scriverci'],
  ])('says why not: %s', (whyNot, words) => {
    expect(lineOf(italian, { id: 1, name: 'acme/shop', whyNot })).toBe(`acme/shop — ${words}`);
  });
});

describe('a problem', () => {
  it.each<[FailureKind | Refused | 'broken', RegExp]>([
    ['missing', /non si trova.*cli\.github\.com/],
    ['signed out', /gh auth login/],
    ['refused', /non accetta.*gh auth login/],
    [
      'bad configuration',
      /^gh non riesce a leggere la sua configurazione\. Prova gh auth status in un terminale: ti dice quale file non va\.$/,
    ],
    ['no network', /connessione/],
    ['no answer', /connessione/],
    ['unexpected', /non sa perché/],
    [
      'not found',
      /^GitHub non trova più questo repository: può essere stato cancellato, o il tuo account non può più vederlo\.$/,
    ],
    ['not listed', /sceglilo di nuovo/],
    ['look again', /riletto le regole/],
    ['unreadable', /profili salvati non si possono leggere/],
    ['not written', /niente è cambiato/],
    ['broken', /motore/],
  ])('is said with what to do: %s', (kind, words) => {
    expect(problem(italian, { kind })).toMatch(words);
  });

  it.each(['no network', 'no answer'] as const)('never speaks of signing in: %s', (kind) => {
    expect(problem(italian, { kind })).not.toMatch(/login|accesso/);
  });

  it('says when a limit ends, and nothing when it is not known', () => {
    const until = new Date(2026, 11, 31, 9, 5).getTime();
    expect(problem(italian, { kind: 'limit', until })).toContain('dalle 09:05');
    expect(problem(italian, { kind: 'limit' })).not.toMatch(/\d/);
  });
});

describe('what is missing of the protections', () => {
  it.each<[Facts['protection'], string | undefined]>([
    ['some', undefined],
    ['none', 'Il ramo non ha protezioni.'],
    [
      'not offered',
      'GitHub non offre protezioni per questo repository: è privato, su un piano gratuito.',
    ],
    [
      'partly hidden',
      'Il tuo account non può vedere tutte le protezioni: quello che manca qui sotto non si sa.',
    ],
    [
      'unknown',
      'GitHub ha dato una risposta che Monster Oven non conosce: le protezioni non si sanno tutte. Finché è così, nessuna PR sarà detta verde.',
    ],
  ])('is told apart: %s', (protection, words) => {
    expect(protectionMissing(italian, protection)).toBe(words);
  });
});

describe('the signs of a release', () => {
  const flow = (change: object) => ({
    path: '.github/workflows/release.yml',
    name: 'Release',
    off: false,
    sign: true,
    afterMerge: true,
    ...change,
  });
  const signs = (facts: Partial<Facts>) => signsOf(italian, looked(facts).facts);
  const flows = (...value: ReturnType<typeof flow>[]) =>
    ({ workflows: { told: true, value } }) as const;

  it('names the workflow that a merge starts', () => {
    expect(signs(flows(flow({})))).toBe("C'è un workflow di rilascio: release.yml.");
  });

  it('names the one that is supposed when there are two', () => {
    const other = flow({ path: '.github/workflows/site.yml', name: 'Site' });
    expect(signs(flows(other, flow({})))).toBe("C'è un workflow di rilascio: release.yml.");
  });

  it('names one that a merge does not start, and one that is off', () => {
    expect(signs(flows(flow({ afterMerge: false })))).toBe(
      "C'è un workflow di rilascio che un'unione non avvia: release.yml.",
    );
    expect(signs(flows(flow({ off: true })))).toBe(
      "C'è un workflow di rilascio, ma è spento: release.yml.",
    );
  });

  it('names the file of a release tool, and the releases there are', () => {
    expect(signs({ ...flows(flow({ sign: false })), releaseFiles: ['.releaserc.json'] })).toBe(
      "C'è il file di uno strumento di rilascio: .releaserc.json.",
    );
    expect(signs({ ...flows(flow({ sign: false })), tags: 3 })).toBe(
      'Ci sono già dei tag o delle versioni.',
    );
  });

  it('tells no workflow from no sign', () => {
    expect(signs(flows())).toBe('Nessun workflow su questo ramo. Nessun segno di un rilascio.');
    expect(signs({ ...flows(), releases: 1 })).toBe(
      'Nessun workflow su questo ramo. Ci sono già dei tag o delle versioni.',
    );
    expect(signs(flows(flow({ sign: false })))).toBe('Nessun segno di un rilascio.');
  });

  it('claims nothing of workflows that were not told', () => {
    expect(signs({ workflows: { told: false } })).toBe('Non si sa quali workflow ci sono.');
  });
});

describe('what is not handled', () => {
  const rule = (name: string, change: Partial<Unhandled> = {}): Unhandled => ({
    source: 'ruleset',
    rule: name,
    ...change,
  });
  const STOPS = "GitHub potrebbe rifiutare l'unione.";

  it('names a rule and a setting, and says that they can stop a merge', () => {
    const setting = rule('pull_request', { setting: 'require_code_owner_review', value: true });
    expect(notHandled(italian, [rule('required_signatures'), setting])).toEqual([
      "Commit firmati: la regola c'è, ma Monster Oven non la gestisce.",
      "Approvazione dei responsabili del codice: l'impostazione c'è, ma Monster Oven non la gestisce.",
      STOPS,
    ]);
  });

  it('says once what two sources ask', () => {
    const both = [rule('required_signatures'), rule('required_signatures', { source: 'classic' })];
    expect(notHandled(italian, both)).toHaveLength(2);
  });

  it('only names the rules that never stop the merge of a PR', () => {
    const never = ['creation', 'deletion', 'non_fast_forward', 'copilot_code_review'];
    const lines = notHandled(
      italian,
      never.map((name) => rule(name)),
    );
    expect(lines).toHaveLength(4);
    expect(lines).not.toContain(STOPS);
    expect(notHandled(italian, [rule('deletion'), rule('merge_queue')])).toContain(STOPS);
  });

  it("keeps GitHub's own name for what it does not know", () => {
    expect(
      notHandled(italian, [rule('made_up'), rule('made_up_too', { setting: 'made_up_setting' })]),
    ).toEqual([
      "made_up: la regola c'è, ma Monster Oven non la gestisce.",
      "made_up_setting: l'impostazione c'è, ma Monster Oven non la gestisce.",
      STOPS,
    ]);
  });

  it('is nothing when there is none', () => {
    expect(notHandled(italian, [])).toEqual([]);
  });
});
