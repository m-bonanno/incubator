import type { Choices, Draft, Facts, Looked } from '@monster-oven/core';
import { describe, expect, it, vi } from 'vitest';
import { draftOf } from './draft.ts';
import { looked } from './fixtures/looked.ts';
import { shown, textOf } from './fixtures/shown.tsx';
import { italian } from './languages/italian.ts';
import { ProfileForm, workflowsToChoose, type ProfileFormProps } from './profile-form.tsx';

function page(now: Looked, draft: Partial<Draft> = {}, more: Partial<ProfileFormProps> = {}) {
  const { html, text } = shown(
    <ProfileForm
      looked={now}
      base={now.facts.base.name}
      draft={{ ...draftOf(now), ...draft }}
      reading={false}
      sending={false}
      onBase={vi.fn()}
      onDraft={vi.fn()}
      onConfirm={vi.fn()}
      onBack={vi.fn()}
      {...more}
    />,
  );
  const names = [...html.matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map(([, name = '']) => textOf(name));
  const [, button = '', reasonId = ''] =
    /<button([^>]*aria-describedby="([^"]+)"[^>]*)>(?:(?!<\/button>).)*Conferma/s.exec(html) ?? [];
  const reason = new RegExp(`<[a-z]+[^>]* id="${reasonId}"[^>]*>(.*?)</p>`, 's').exec(html)?.[1];
  return {
    html,
    text,
    told: Object.fromEntries(
      [...html.matchAll(/<dt[^>]*>(.*?)<\/dt><dd[^>]*>(.*?)<\/dd>/gs)].map(
        ([, name = '', value = '']) => [textOf(name), textOf(value)],
      ),
    ),
    asked: names,
    canConfirm: !button.includes('aria-disabled="true"'),
    reason: reason === undefined ? undefined : textOf(reason),
    ticked: [...html.matchAll(/role="checkbox"[^>]*aria-checked="true"/g)].length,
    boxes: [...html.matchAll(/role="checkbox"/g)].length,
  };
}
const of = (change: Partial<Facts>, more: Partial<Looked> = {}) => looked(change, more);

const flow = (file: string, off = false) => ({
  path: `.github/workflows/${file}`,
  name: file,
  off,
  sign: true,
  afterMerge: true,
});

describe('the profile to confirm', () => {
  it('has a title, a sentence, and two groups with their points in order', () => {
    const { text, asked, told } = page(looked());
    expect(text).toContain(
      'Aggiungi acme/shop Controlla come funziona, poi confermi tutto insieme.',
    );
    expect(text.indexOf('Da controllare')).toBeLessThan(text.indexOf('Dette da GitHub'));
    expect(asked).toEqual([
      'Ramo di base',
      'Come si unisce',
      'Quando esce una versione',
      'Come si chiamano rami e PR',
      'Altri controlli',
    ]);
    expect(told).toMatchObject({
      'Approvazioni richieste': '1',
      'Da aggiornare prima di unire': 'No',
      'Cosa puoi fare tu': 'Amministratore',
    });
    expect(Object.keys(told)).toEqual([
      'Controlli richiesti',
      'Approvazioni richieste',
      'Da aggiornare prima di unire',
      'Cosa puoi fare tu',
    ]);
  });

  it('says where each value comes from', () => {
    const at = (text: string) => /Quando esce una versione (\S+ ?\S* ?\S*)/.exec(text)?.[1];
    expect(page(looked()).text).toContain('Ramo di base Proposto È quello predefinito su GitHub.');
    expect(page(looked()).text).toContain('Come si unisce Scegli tu GitHub permette 2 modi.');
    expect(page(looked(), { way: 'squash' }).text).toContain('Come si unisce Scelto da te');
    expect(at(page(looked()).text)).toMatch(/^Proposto/);
    expect(at(page(looked(), { release: { how: 'by hand' } }).text)).toBe('Scelto da te');
  });

  it('says with an example how branches and pull requests are called', () => {
    const { text } = page(looked());
    expect(text).toContain('Come si chiamano rami e PR Proposto Una PR è «Correggi il totale»');
    expect(page(looked(), { names: 'conventional' }).text).toContain(
      'Scelto da te Una PR è «fix: correggi il totale»',
    );
  });

  it('says of another base neither that it is supposed nor that it is the default one', () => {
    const { text } = page(of({ base: { name: 'dev', is: 'there' } }));
    expect(text).toContain('Ramo di base Scelto da te');
    expect(text).not.toContain('predefinito');
  });

  it('says that the base has a new name', () => {
    const now = of({}, { renamed: { from: 'master', to: 'main' } });
    expect(page(now).text).toContain('Su GitHub «master» ora si chiama «main».');
  });

  it('asks only for a base when the one confirmed is gone, and claims nothing more', () => {
    const now = of({ base: { name: 'old', is: 'gone' }, protection: 'unknown' });
    const { asked, told, text, reason, canConfirm } = page(now);
    expect(asked).toEqual(['Ramo di base']);
    expect(told).toEqual({});
    expect(text).toContain('Il ramo «old» non è più su GitHub.');
    expect(text).not.toContain('protezioni');
    expect(canConfirm).toBe(false);
    expect(reason).toBe('Prima scegli un ramo che esiste');
  });

  it('says what happens next, and what if one leaves now', () => {
    expect(page(looked()).text).toContain(
      "Cosa succede dopo Vedi le sue issue e le sue PR, e puoi trasformare un'idea in issue. Claude può farne una breve su questo computer: va su GitHub solo se lo dici tu. Una PR verde la leggi e la unisci da qui, e solo con il tuo sì. Se esci adesso Non si aggiunge niente. Su GitHub non cambia nulla.",
    );
  });

  it('is told apart when the repository was added already', () => {
    const choices = { base: 'main', way: 'merge', checks: [], release: { how: 'never' } } as const;
    const { text, canConfirm } = page(of({}, { choices }));
    expect(text).toContain('Il profilo di acme/shop');
    expect(text).toContain('Se esci adesso Resta il profilo che hai confermato.');
    expect(text).not.toContain('Conferma e aggiungi');
    expect(canConfirm).toBe(true);
  });

  describe('once it was confirmed', () => {
    const choices: Choices = {
      ...{ base: 'dev', way: 'merge', checks: [], release: { how: 'never' }, names: 'free' },
    };
    const dev = (more: Partial<Looked> = {}) =>
      of({ base: { name: 'dev', is: 'there' } }, { choices, ...more });
    const origins = ({ html }: ReturnType<typeof page>) =>
      [...html.matchAll(/<h3[^>]*>([^<]*)<\/h3>(.*?)(?=<h3|<dl|$)/gs)].flatMap(
        ([, , rest = '']) => {
          const said = /Scegli tu|Proposto|Scelto da te|Confermato/.exec(textOf(rest));
          return said ? [said[0]] : [];
        },
      );

    it('says so of each value, and not that it is proposed or still to choose', () => {
      const shownPage = page(dev());
      expect(origins(shownPage)).toEqual(Array(5).fill('Confermato'));
      expect(shownPage.text).toContain('È come lo hai confermato.');
      expect(shownPage.text).toContain('Le tue scelte');
      expect(shownPage.text).not.toContain('Da controllare');
    });

    it('says what the person has changed since, also to what would be proposed', () => {
      const draft = { way: 'squash', release: { how: 'by hand' }, checks: ['Lint'] } as const;
      const names = 'conventional';
      expect(origins(page(dev(), { ...draft, names }))).toEqual([
        'Confermato',
        ...['Scelto da te', 'Scelto da te', 'Scelto da te', 'Scelto da te'],
      ]);
      const main = of({}, { choices });
      expect(origins(page(main))[0]).toBe('Scelto da te');
    });

    it('does not say it of a rule that has changed on GitHub since', () => {
      const changes = [
        { point: 'release', before: choices.release, after: { is: 'possible', by: ['a.yml'] } },
      ] as const;
      expect(origins(page(dev({ changes }), { release: choices.release }))).toEqual([
        'Confermato',
        'Confermato',
        'Scelto da te',
        'Confermato',
        'Confermato',
      ]);
    });
  });

  it('shows markup and shell characters as they are', () => {
    const name = 'acme/<img src=x>$(whoami)&"';
    const { text, html } = page(of({ checks: { list: [{ name }], whole: true } }, { name }));
    expect(text).toContain(`Aggiungi ${name}`);
    expect(html).not.toContain('<img');
  });
});

describe('the button', () => {
  it('waits for the way of merging, with the reason beside it', () => {
    const { canConfirm, reason, text } = page(looked());
    expect(text).toContain('Conferma e aggiungi');
    expect(canConfirm).toBe(false);
    expect(reason).toBe('Prima scegli come si unisce');
  });

  it('can be pressed when all is chosen, with no reason', () => {
    const { canConfirm, reason } = page(looked(), { way: 'squash' });
    expect(canConfirm).toBe(true);
    expect(reason ?? '').toBe('');
  });

  it.each<[string, Partial<Facts>, Partial<Draft>, string]>([
    [
      'write',
      { account: 'none' },
      { way: 'squash' },
      'Il tuo account non può scrivere in questo repository',
    ],
    [
      'no way',
      { ways: { list: [], whole: true } },
      {},
      'GitHub non permette nessun modo di unire su questo ramo',
    ],
    [
      'workflow',
      {},
      { way: 'squash', release: { how: 'by itself' } },
      'Prima scegli il workflow che rilascia',
    ],
  ])('says what is missing: %s', (_, facts, draft, words) => {
    const { canConfirm, reason } = page(of(facts), draft);
    expect(canConfirm).toBe(false);
    expect(reason).toBe(words);
  });

  it('asks for the release when none could be supposed', () => {
    const now = of({ workflows: { told: false } }, { supposed: { base: 'main', names: 'free' } });
    const { reason, text } = page(now, { way: 'squash' });
    expect(reason).toBe('Prima scegli quando esce una versione');
    expect(text).toContain('Quando esce una versione Scegli tu Non si sa quali workflow ci sono.');
  });
});

describe('another base, while it is read', () => {
  it('waits, and shows nothing of the one before', () => {
    const { asked, told, reason, canConfirm } = page(
      looked(),
      { way: 'squash' },
      { base: 'dev', reading: true },
    );
    expect(asked).toEqual(['Ramo di base']);
    expect(told).toEqual({});
    expect(canConfirm).toBe(false);
    expect(reason).toBe('Leggo le regole di questo ramo');
  });

  it('waits also when the same base is read again', () => {
    const { asked, told, canConfirm } = page(looked(), { way: 'squash' }, { reading: true });
    expect(asked).toEqual(['Ramo di base']);
    expect(told).toEqual({});
    expect(canConfirm).toBe(false);
  });

  it('says why it was not read, and offers to try again', () => {
    const { reason, canConfirm, text } = page(
      looked(),
      { way: 'squash' },
      { base: 'dev', problem: { kind: 'no network' }, onRetry: vi.fn() },
    );
    expect(canConfirm).toBe(false);
    expect(reason).toContain('Controlla la connessione');
    expect(text).toContain('Riprova');
  });

  it('says why it was not confirmed, and can be pressed again', () => {
    const { reason, canConfirm, text } = page(
      looked(),
      { way: 'squash' },
      { problem: { kind: 'not written' } },
    );
    expect(canConfirm).toBe(true);
    expect(reason).toContain('niente è cambiato');
    expect(text).not.toContain('Riprova');
  });
});

describe('the way of merging', () => {
  it('says what each of those that GitHub allows does, and of no other', () => {
    const { text } = page(of({ ways: { list: ['squash', 'merge'], whole: true } }));
    expect(text).toContain(
      'GitHub permette 2 modi. «Un commit per PR»: tutta la modifica diventa un commit solo. ' +
        '«Commit di unione»: restano tutti i suoi commit, più uno che li unisce.',
    );
    expect(text).not.toContain('«Tutti i commit, in fila»');
  });

  it('is told by GitHub when one alone is left, or none', () => {
    const one = page(of({ ways: { list: ['rebase'], whole: true } }));
    expect(one.asked).not.toContain('Come si unisce');
    expect(one.told['Come si unisce']).toBe('Tutti i commit, in fila');
    expect(one.canConfirm).toBe(true);
    const none = page(of({ ways: { list: [], whole: true } }));
    expect(none.told['Come si unisce']).toBe('Nessuno');
  });

  it('warns that the branch may exclude some', () => {
    const two = page(of({ ways: { list: ['squash', 'merge'], whole: false } }));
    expect(two.text).toContain(
      'Il repository permette 2 modi, ma questo ramo potrebbe vietarne qualcuno.',
    );
    const one = page(of({ ways: { list: ['merge'], whole: false } }));
    expect(one.told['Come si unisce']).toBe(
      'Commit di unione Questo ramo potrebbe vietarlo: non si sa.',
    );
  });
});

describe('the release', () => {
  const facts = {
    workflows: { told: true, value: [flow('release.yml'), flow('old.yml', true)] },
  } as const;

  it('asks which workflow, and shows the one that is off as one that cannot be chosen', () => {
    const release = { how: 'by itself', workflow: '.github/workflows/release.yml' } as const;
    const now = of(facts, { supposed: { base: 'main', release, names: 'free' } });
    expect(page(now).text).toContain("Da sola, dopo un'unione");
    expect(page(now).html).toContain('aria-label="Workflow che rilascia"');
    expect(workflowsToChoose(italian, now.facts)).toEqual([
      { value: '.github/workflows/release.yml', label: 'release.yml', disabled: false },
      { value: '.github/workflows/old.yml', label: 'old.yml, spento', disabled: true },
    ]);
  });

  it('asks for no workflow otherwise', () => {
    expect(page(of(facts)).html).not.toContain('Workflow che rilascia');
  });
});

describe('the checks that the repository has written', () => {
  const own = (...names: string[]) => page(looked(), {}, { own: { names, onOpen: vi.fn() } });

  it('are offered to be seen, or told when they were confirmed', () => {
    expect(own().text).toMatch(/I suoi controlli Scegli tu I comandi .* Vedili e provali/);
    expect(own('lint', 'test').text).toContain(
      'I suoi controlli Scelto da te Qui girano: lint, test Vedili e provali',
    );
  });

  it('are not there before the repository is added', () => {
    expect(page(looked()).asked).not.toContain('I suoi controlli');
  });
});

describe('the other checks', () => {
  it('offers the names that GitHub does not require, none ticked', () => {
    const { text, boxes, ticked } = page(looked());
    expect(text).toContain('Altri controlli Scegli tu Contano come quelli di GitHub.');
    expect(text).toContain('Aggiungi un controllo');
    expect(boxes).toBe(1);
    expect(ticked).toBe(0);
  });

  it('ticks what was chosen', () => {
    const { text, ticked } = page(looked(), { checks: ['Lint'] });
    expect(text).toContain('Altri controlli Scelto da te');
    expect(ticked).toBe(1);
  });

  it('has no row when there is no name to offer', () => {
    expect(page(of({}, { offered: ['Build', 'Tests'] })).asked).not.toContain('Altri controlli');
  });

  it('is open from the start when GitHub requires none, and says what follows', () => {
    const now = of({ checks: { list: [], whole: true } });
    const none = page(now);
    expect(none.asked).toContain('Controlli che contano');
    expect(none.text).toContain('GitHub non ne richiede. Questi si sono visti sulle ultime PR.');
    expect(none.html).toMatch(
      /<button[^>]*aria-expanded="true"[^>]*>(?:(?!<\/button>).)*Aggiungi un controllo/s,
    );
    expect(none.ticked).toBe(0);
    expect(none.told['Controlli richiesti']).toBe('Nessuno');
    expect(none.text).toContain(
      'Nessun controllo è richiesto, quindi nessuna PR di questo repository diventa verde.',
    );
    expect(page(now, { checks: ['Lint'] }).text).not.toContain('diventa verde');
  });

  it('says that GitHub may require more', () => {
    const { text } = page(of({ checks: { list: [{ name: 'Tests' }], whole: false } }));
    expect(text).toContain('GitHub potrebbe richiederne altri: per ora non si sa.');
  });
});

describe('what GitHub tells', () => {
  it('names each required check, with its App by name or by number', () => {
    const list = [{ name: 'Tests' }, { name: 'Build', app: 15368 }, { name: 'Scan', app: 99 }];
    const { told } = page(of({ checks: { list, whole: true } }, { apps: { 15368: 'Made-up CI' } }));
    expect(told['Controlli richiesti']).toBe(
      '3 Vedi i 3 controlli Tests Build Made-up CI Scan App numero 99',
    );
    const one = page(of({ checks: { list: [{ name: 'Tests' }], whole: true } }));
    expect(one.told['Controlli richiesti']).toBe('1 Vedi il controllo Tests');
  });

  it.each<[Partial<Facts>, string, string]>([
    [{ checks: { list: [], whole: false } }, 'Controlli richiesti', 'Non si sa'],
    [{ approvals: { count: 0, whole: true } }, 'Approvazioni richieste', 'Nessuna'],
    [{ approvals: { count: 0, whole: false } }, 'Approvazioni richieste', 'Non si sa'],
    [{ approvals: { count: 1, whole: false } }, 'Approvazioni richieste', 'Almeno 1'],
    [{ upToDate: { told: true, value: true } }, 'Da aggiornare prima di unire', 'Sì'],
    [{ upToDate: { told: false } }, 'Da aggiornare prima di unire', 'Non si sa'],
    [{ account: 'write' }, 'Cosa puoi fare tu', 'Scrivere'],
  ])('never calls "none" what is not told: %j', (facts, point, words) => {
    expect(page(of(facts)).told[point]).toBe(words);
  });

  it('does not say that no PR will be green when it does not know the checks', () => {
    const { text } = page(of({ checks: { list: [], whole: false } }));
    expect(text).not.toContain('diventa verde');
  });

  it('says "at least" for the checks that it does not know whole', () => {
    const { told } = page(of({ checks: { list: [{ name: 'Tests' }], whole: false } }));
    expect(told['Controlli richiesti']).toBe('Almeno 1 Vedi il controllo Tests');
  });

  it('says what is missing above the values', () => {
    const { text } = page(of({ protection: 'none' }));
    expect(text.indexOf('Il ramo non ha protezioni.')).toBeGreaterThan(-1);
    expect(text.indexOf('Il ramo non ha protezioni.')).toBeLessThan(
      text.indexOf('Controlli richiesti'),
    );
  });

  it('names what is there and not handled, only when there is some', () => {
    const rule = { source: 'ruleset', rule: 'required_signatures' } as const;
    expect(page(of({ unhandled: { list: [rule], whole: true } })).text).toContain(
      "Altri limiti di GitHub, che Monster Oven non controlla I commit devono essere firmati (required_signatures) GitHub potrebbe rifiutare l'unione.",
    );
    expect(page(looked()).text).not.toContain('Altri limiti');
  });
});

describe('the rules that changed', () => {
  const choices = {
    base: 'main',
    way: 'squash',
    checks: [],
    release: { how: 'never' },
  } as const;
  const approvals = {
    point: 'approvals',
    before: { count: 0, whole: true },
    after: { count: 1, whole: true },
  } as const;
  const release = {
    point: 'release',
    before: { how: 'never' },
    after: { is: 'possible', by: ['.github/workflows/release.yml'] },
  } as const;

  it('come first, with before and now, and are confirmed as new', () => {
    const { text, html, canConfirm } = page(of({}, { choices, changes: [approvals] }));
    expect(text).toContain(
      'Le regole di acme/shop sono cambiate Su GitHub non sono più come le avevi confermate.',
    );
    expect(text).toContain('1 regola cambiata Approvazioni richieste Prima Nessuna Adesso 1');
    expect(text.indexOf('1 regola cambiata')).toBeLessThan(text.indexOf('Da controllare'));
    expect(text).toContain('Conferma le regole nuove');
    expect(text).toContain('Finché non confermi');
    expect(html).toContain('href="https://github.com/acme/shop"');
    expect(canConfirm).toBe(true);
  });

  it('cannot be confirmed before the person chooses again what depends on them', () => {
    const now = of({}, { choices, changes: [approvals, release] });
    expect(page(now).text).toContain('2 regole cambiate');
    expect(page(now)).toMatchObject({
      canConfirm: false,
      reason: 'Prima scegli quando esce una versione',
    });
    expect(page(now, { release: { how: 'by hand' } }).canConfirm).toBe(true);
  });

  it('are still told while another base is looked at', () => {
    const gone = {
      point: 'base',
      before: { name: 'old', is: 'there' },
      after: { name: 'old', is: 'gone' },
    } as const;
    const { text } = page(looked({}, { choices }), {}, { changes: [gone] });
    expect(text).toContain('Prima old Adesso Non è più su GitHub: scegli un altro ramo');
  });

  it('are none when GitHub went back before the page was opened', () => {
    const { text } = page(looked({}, { choices }), {}, { toConfirm: true });
    expect(text).toContain(
      'Il profilo di acme/shop Su GitHub è tornato tutto come lo avevi confermato: non devi riconfermare niente.',
    );
    expect(text).not.toContain('Prima ');
  });
});
