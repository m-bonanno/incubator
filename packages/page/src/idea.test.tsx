import type {
  Closed,
  IdeaNow,
  IdeaState,
  IdeaTrouble,
  NewIdea as IdeaDraft,
  Refused,
} from '@monster-oven/core';
import { describe, expect, it, vi } from 'vitest';
import { Environment } from './environment.tsx';
import { allCreated, halfCreated, ideaIn, proposal, question } from './fixtures/idea.ts';
import { added } from './fixtures/open.ts';
import { shown, textOf } from './fixtures/shown.tsx';
import { IdeaPage, placeOf } from './idea-page.tsx';
import { answerOf } from './idea-question.tsx';
import { ideaName, lineOfIdea, troubleOf } from './idea-words.ts';
import { italian } from './languages/italian.ts';
import { createKeeper } from './keeper.ts';
import { draftFor, NewIdea } from './new-idea.tsx';
import { problem } from './words.ts';

const page = (
  now: IdeaNow,
  more?: Partial<IdeaState>,
  environment: Closed = 'ready',
  listed = [added(1, 'acme/orto')],
) =>
  shown(
    <IdeaPage
      idea={ideaIn(now, more)}
      repositories={listed}
      names={new Map(listed.map(({ id, name }) => [id, name]))}
      environment={environment}
      unsent={more?.unsent}
      onEnvironment={vi.fn()}
      onUnsent={vi.fn()}
      onAct={vi.fn()}
      onAdd={vi.fn()}
      onBack={vi.fn()}
    />,
  );
const unsentFor = ({ is }: IdeaNow) => ({
  at: is === 'question' ? question.id : proposal.id,
  text: 'HALF WRI',
});
/** Each button by its words, and whether it can be pressed. */
const buttonsOf = (html: string) =>
  [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/gs)].map(([, signs = '', inside = '']) => [
    textOf(inside),
    !/aria-disabled="true"| disabled/.test(signs),
  ]);

describe('a new idea', () => {
  const fresh = (draft: Partial<IdeaDraft>, environment: Closed = 'ready', asks = false) =>
    shown(
      <NewIdea
        repositories={[added(1, 'acme/orto'), added(2, 'acme/shop', { changes: [{} as never] })]}
        names={new Map([[1, 'orto']])}
        asks={asks}
        environment={environment}
        draft={{ id: 'made-up', text: '', ...draft }}
        onDraft={vi.fn()}
        onEnvironment={vi.fn()}
        onBegin={vi.fn()}
        onBack={vi.fn()}
      />,
    );
  const canBegin = (...given: Parameters<typeof fresh>) =>
    buttonsOf(fresh(...given).html).find(([words]) => words === 'Parlane con Claude')?.[1];

  it('begins when it has words, a repository and a Claude that is ready', () => {
    expect(canBegin({ repository: 1, text: 'Vorrei una lista' })).toBe(true);
    expect(canBegin({ text: 'Vorrei una lista' })).toBe(false);
    expect(canBegin({ repository: 1, text: ' \n ' })).toBe(false);
    expect(canBegin({ repository: 1, text: 'Vorrei una lista' }, 'signed out')).toBe(false);
  });

  it('says what is missing while it cannot begin, one thing at a time', () => {
    const text = 'Vorrei una lista';
    const missing = (...given: Parameters<typeof fresh>) => {
      const { html } = fresh(...given);
      const [, id = '?'] =
        /aria-describedby="([^"]*)"[^>]*>(?:(?!<button).)*Parlane/s.exec(html) ?? [];
      return textOf(new RegExp(`<p[^>]* id="${id}"[^>]*>(.*?)</p>`, 's').exec(html)?.[1] ?? '?');
    };
    expect(missing({ repository: 1, text }, 'signed out')).toBe(
      'Prima Claude deve essere pronto: guarda qui sopra.',
    );
    expect(missing({ text })).toBe('Prima scegli un repository.');
    expect(missing({ repository: 1 })).toBe('Prima scrivi la tua idea.');
    expect(missing({ repository: 1, text: 'x'.repeat(10_001) })).toBe(
      'Prima accorcia la tua idea.',
    );
    expect(missing({ repository: 1, text })).toBe('');
    // The engine would refuse it, and here nobody has chosen it from a list that says so.
    expect(missing({ repository: 2, text })).toMatch(/riconfermale/);
  });

  it('says the name of the repository that it was opened from, and does not ask for it', () => {
    const { html, text } = fresh({ repository: 1 });
    expect(text).toContain('Nuova idea per orto');
    expect(text).not.toContain('Per quale repository');
    expect(html).not.toContain('role="combobox"');
  });

  it('asks for the repository when it is not known, with the one that was chosen', () => {
    expect(fresh({}, 'ready', true).text).toMatch(/Nuova idea Scrivila.*Per quale repository/);
    const { html, text } = fresh({ repository: 1 }, 'ready', true);
    expect(text).toContain('Per quale repository orto');
    expect(html).toContain('role="combobox"');
  });

  it('asks again when the one it was for is not there any more', () => {
    const { text } = fresh({ repository: 3, text: 'WRITTEN' });
    expect(text).toContain('Per quale repository');
    expect(text).toContain('Prima scegli un repository.');
  });

  it('has room for some lines, and can be made taller', () => {
    const [field = ''] = /<textarea[^>]*>/.exec(fresh({ repository: 1 }).html) ?? [];
    expect(field).toContain('rows="7"');
    expect(field).toContain('data-resize="vertical"');
    expect(field).not.toContain('fit-content');
  });

  it('says how long it is when it is too long', () => {
    const draft = { repository: 1, text: 'x'.repeat(10_001) };
    expect(canBegin(draft)).toBe(false);
    expect(fresh(draft).text).toContain('Troppo lungo: 10.001 caratteri, e il massimo è 10.000.');
  });
});

describe('the repository of a new idea', () => {
  const both = [{ id: 1 }, { id: 2 }];
  it.each([
    ['the one on the page', { text: '', repository: 1 }, both, 2, 2],
    ['the one that was written for', { text: 'Una lista', repository: 1 }, both, 2, 1],
    ['none when all are shown', { text: '', repository: 1 }, both, undefined, undefined],
    ['the only one there is', { text: '' }, [{ id: 1 }], undefined, 1],
    [
      'not one that was taken off',
      { text: 'Una lista', repository: 3 },
      both,
      undefined,
      undefined,
    ],
  ])('is %s', (_, draft, repositories, chosen, repository) => {
    expect(draftFor({ id: 'made-up', ...draft }, repositories, chosen).repository).toBe(repository);
  });
});

describe('what is missing before Claude can be asked', () => {
  const missing = (environment: Closed) => {
    const { html, text } = shown(<Environment environment={environment} onAct={vi.fn()} />);
    return { text, buttons: buttonsOf(html).map(([words]) => words) };
  };

  it.each<[Closed, RegExp, string[]]>([
    ['not known', /Controllo se Claude è pronto/, []],
    ['no containers', /wsl --update.*Su Linux per ora/, ['Ricontrolla']],
    ['not prepared', /Dopo un aggiornamento .* può servire rifarlo/, ["Prepara l'ambiente"]],
    ['made for another', /per un'altra versione .* ne serve uno nuovo/, ["Prepara l'ambiente"]],
    ['preparing', /Preparo l'ambiente/, []],
    ['preparing failed', /non si è potuto preparare/, ["Prepara l'ambiente"]],
    ['signed out', /si apre una finestra/, ['Accedi a Claude']],
    ['signing in', /Finisci nella finestra.*Se il browser non si apre da solo.*Ctrl/, []],
    ['unexpected', /non ha risposto come doveva/, ['Ricontrolla']],
  ])('is said, with what to press: %s', (environment, text, buttons) => {
    expect(missing(environment).text).toMatch(text);
    expect(missing(environment).buttons).toEqual(buttons);
  });

  it('is nothing when all is there', () => {
    expect(missing('ready').text).toBe('');
  });
});

describe('an idea', () => {
  it('shows one question, with the recommended answer first and a place for other words', () => {
    const { html, text } = page({ is: 'question', question });
    expect(text).toContain('Domanda 2 ASKED <b>now</b> Perché consiglio la prima: BECAUSE');
    expect(html).not.toContain('<b>now</b>');
    expect(html.match(/type="radio"/g)).toHaveLength(3);
    expect(text).toMatch(/FIRST \(consigliata\).*DESCRIBED.*SECOND.*Un'altra risposta/);
    expect(text).toMatch(/La tua idea WRITTEN Già deciso Domanda 1\. BEFORE ANSWERED/);
    expect(buttonsOf(html)).toEqual([
      ['Indietro', true],
      ["Butta l'idea…", true],
      ['Manda la risposta', false],
      ['Prepara le issue', true],
    ]);
  });

  it.each([
    [{ waits: false, first: true }, 'Claude legge i file'],
    [{ waits: false, first: false }, 'Claude pensa'],
    [{ waits: true, first: true }, 'Claude è su un altro lavoro'],
  ])('says what is going on (%#)', (now, words) => {
    const { html, text } = page({ is: 'working', ...now });
    expect(text).toContain(words);
    expect(html).toMatch(/role="status"/);
  });

  it('shows each issue whole before it is created, as text and never as HTML', () => {
    const { html, text } = page({ is: 'to read', proposal, found: {} });
    expect(text).toContain('2 issue da leggere Leggile. Se vanno bene le creo su GitHub');
    expect(text).toContain('LIST Si può iniziare subito BODY <script>x</script>');
    expect(text).toContain('BUTTON Dopo «LIST» NEEDS «LIST»');
    // The order is in the words: a number would say it twice, and one alone has none.
    expect(html).not.toContain('<ol');
    expect(text).toContain("C'era già THERE (chiusa) COVERS Apri #41");
    expect(html).not.toContain('<script>');
    expect(buttonsOf(html).slice(2)).toEqual([
      ['Crea le 2 issue', true],
      ['Chiedi a Claude di cambiarle', false],
    ]);
  });

  it('speaks of one issue as of one', () => {
    const one = { ...proposal, issues: proposal.issues.slice(0, 1) };
    const { html, text } = page({ is: 'to read', proposal: one, found: {} });
    expect(text).toContain('1 issue da leggere Leggila. Se va bene la creo su GitHub, e la trovi');
    expect(buttonsOf(html).slice(2)).toEqual([
      ["Crea l'issue", true],
      ['Chiedi a Claude di cambiarla', false],
    ]);
    const creating = page({ is: 'creating', proposal: one }).text;
    expect(creating).toContain("L'issue sta nascendo Creo l'issue su GitHub.");
    const created = { ...allCreated, issues: allCreated.issues.slice(0, 1) };
    const done = page({ is: 'created', proposal: created }).text;
    expect(done).toContain('È nata 1 issue È su GitHub, in «Da valutare». Non comincia da sola.');
    expect(done).toContain("L'idea sparisce da qui. L'issue resta su GitHub.");
    for (const words of [creating, done]) expect(words).not.toMatch(/le issue/i);
  });

  it('stops at private data, and lets the person decide', () => {
    const found = { b: [{ kind: 'email', text: 'anna@host.it' }] } as const;
    const { html, text } = page({ is: 'to read', proposal, found });
    expect(text).toContain('Ho trovato un dato privato Non ho creato niente.');
    expect(text).toMatch(/BUTTON Dopo «LIST» Un indirizzo email: anna@host\.it/);
    expect(buttonsOf(html).slice(2, 4)).toEqual([
      ['Toglilo', true],
      ['Non è privato: crea le issue', true],
    ]);
  });

  it('says why there is nothing to create', () => {
    const none = { ...proposal, issues: [], none: 'ALL IS THERE' };
    const { html, text } = page({ is: 'to read', proposal: none, found: {} });
    expect(text).toContain('Niente da creare ALL IS THERE');
    expect(buttonsOf(html).slice(2)).toEqual([['Chiedi la modifica', false]]);
  });

  it('goes on from the issue that was not created', () => {
    const now = { is: 'to read', proposal: halfCreated, found: {} } as const;
    const { html, text } = page(now, { trouble: { why: 'not created' } });
    expect(text).toContain('GitHub non ha creato questa issue.');
    expect(text).toContain('LIST Si può iniziare subito Apri #69');
    expect(text).toContain('BUTTON Dopo #69 NEEDS #69');
    expect(buttonsOf(html).slice(2)).toEqual([['Crea quella che manca', true]]);
  });

  it('shows the issues with their links, and cannot be thrown away while they are made', () => {
    const creating = page({ is: 'creating', proposal: halfCreated });
    expect(creating.text).toContain("Creo le issue su GitHub, una dopo l'altra.");
    // A heading of its own: those of the issues are under it.
    expect(creating.html).toMatch(/<h2[^>]*>Le issue stanno nascendo<\/h2>/);
    expect(buttonsOf(creating.html)).toEqual([['Indietro', true]]);
    const { html, text } = page({ is: 'created', proposal: allCreated }, { text: '', decided: [] });
    expect(text).toContain(
      'Sono nate 2 issue Sono su GitHub, in «Da valutare». Nessuna comincia da sola.',
    );
    expect(html).toContain('href="https://github.com/acme/shop/issues/70"');
    expect(text).not.toContain('La tua idea');
    expect(buttonsOf(html)).toEqual([
      ['Indietro', true],
      ['Fatto', true],
    ]);
  });

  it('says why it has stopped, and what to do', () => {
    const limit = page({ is: 'held' }, { trouble: { why: 'limit' } });
    expect(limit.text).toContain('Il tuo piano Claude ha raggiunto il limite. Riprendi');
    const signedOut = page({ is: 'held' }, { trouble: { why: 'signed out' } }, 'signed out');
    expect(buttonsOf(signedOut.html).at(-1)).toEqual(['Accedi a Claude', true]);
    const again = page({ is: 'held' }, { trouble: { why: 'signed out' } });
    expect(buttonsOf(again.html).at(-1)).toEqual(['Riprendi', true]);
  });
});

describe('an idea that cannot go on where it is', () => {
  const gone = { trouble: { why: 'not listed' } } as const;
  const other = [added(2, 'acme/shop')];
  const pressable = (html: string) =>
    buttonsOf(html)
      .filter(([, can]) => can)
      .map(([words]) => words);

  it('has the name of its repository, and ways out that are not throwing it away', () => {
    const { html, text } = page({ is: 'held' }, gone, 'ready', other);
    expect(text).toContain('Idea per acme/orto.');
    expect(text).toContain('aggiungilo di nuovo');
    expect(text).toContain("Puoi spostare l'idea su un altro repository.");
    expect(pressable(html)).toContain('Aggiungi un repository');
    expect(buttonsOf(html)).toContainEqual(["Sposta lì l'idea", false]);
    expect(pressable(html)).not.toContain('Riprendi');
  });

  it.each<[IdeaNow]>([[{ is: 'question', question }], [{ is: 'to read', proposal, found: {} }]])(
    'shows what it has, and lets nothing of it be sent (%#)',
    (now) => {
      const { html } = page(now, { ...gone, unsent: unsentFor(now) }, 'ready', []);
      expect(html).toContain('HALF WRI');
      expect(pressable(html)).toEqual(['Indietro', "Butta l'idea…", 'Aggiungi un repository']);
    },
  );

  it('can be moved also when GitHub has no such repository, and not for other reasons', () => {
    const both = [added(1, 'acme/orto'), ...other];
    const because = (trouble: IdeaTrouble) =>
      page({ is: 'held' }, { trouble }, 'ready', both).text.includes("Sposta lì l'idea");
    expect(because({ why: 'github', failure: { kind: 'not found' } })).toBe(true);
    expect(because({ why: 'too large' })).toBe(true);
    expect(because({ why: 'github', failure: { kind: 'no network' } })).toBe(false);
    expect(because({ why: 'limit' })).toBe(false);
  });

  it('stays with the issues that are there when some were created', () => {
    const now = { is: 'to read', proposal: halfCreated, found: {} } as const;
    const { text, html } = page(now, gone, 'ready', other);
    expect(text).not.toContain("Sposta lì l'idea");
    expect(pressable(html)).toContain('Aggiungi un repository');
  });
});

describe('what the page says of GitHub while the issues are created', () => {
  it.each<[IdeaNow & { is: 'creating' }, string]>([
    [{ is: 'creating', proposal, waits: { for: 'answer' } }, 'GitHub ci mette più del solito'],
    [{ is: 'creating', proposal, waits: { for: 'certainty' } }, 'così non nasce due volte'],
    [
      { is: 'creating', proposal, waits: { for: 'github', failure: { kind: 'no network' } } },
      `${italian.problem['no network']} Continuo a provare da solo.`,
    ],
  ])('is why it waits (%#)', (now, words) => {
    const { text } = page(now);
    expect(text).toContain('Aspetto GitHub');
    expect(text).toContain(words);
    expect(text).not.toContain('Creo le issue');
  });

  it('is that no other is created once the repository is taken off', () => {
    const now = { is: 'creating', proposal } as const;
    const { text } = page(now, { trouble: { why: 'not listed' } });
    expect(text).toContain('Non ne nascono altre.');
    expect(text).not.toContain('Creo le issue');
  });
});

describe('a change that was asked for', () => {
  it('can be seen while Claude works on it', () => {
    const { text } = page({ is: 'working', waits: false, first: false, change: 'ONLY <b>one</b>' });
    expect(text).toContain('Hai chiesto di cambiare ONLY <b>one</b>');
  });

  it('is there with the issues when Claude is not ready, and what to do about it', () => {
    const now = { is: 'to read', proposal, found: {}, change: 'ONLY ONE' } as const;
    const { html, text } = page(now, { trouble: { why: 'not ready' } }, 'signed out');
    expect(text).toContain('LIST Si può iniziare subito');
    expect(html).toContain('ONLY ONE</textarea>');
    expect(buttonsOf(html).slice(2)).toEqual([
      ['Accedi a Claude', true],
      ['Crea le 2 issue', true],
      ['Chiedi a Claude di cambiarle', true],
    ]);
  });
});

describe('what was written and not sent', () => {
  it('is in its place again, with the answer that was chosen', () => {
    const now = { is: 'question', question } as const;
    const { html } = page(now, { unsent: { ...unsentFor(now), chosen: '1' } });
    expect(html).toContain('HALF WRI</textarea>');
    expect(buttonsOf(html)).toContainEqual(['Manda la risposta', true]);
  });

  it('is sent one at a time, and the last one always', async () => {
    const keeper = createKeeper();
    const first = Promise.withResolvers<undefined>();
    const sent: string[] = [];
    const send = ({ text }: { text: string }) => {
      sent.push(text);
      return sent.length === 1 ? first.promise : Promise.resolve();
    };
    const write = (text: string) => {
      keeper.keep(question.id, { at: question.id, text }, send);
    };
    write('H');
    write('HA');
    write('HAL');
    expect(sent).toEqual(['H']);
    // The state is older than what was written.
    const idea = ideaIn({ is: 'question', question }, { unsent: { at: question.id, text: 'H' } });
    expect(keeper.unsentOf(idea)?.text).toBe('HAL');
    first.reject(new Error('made up'));
    await vi.waitFor(() => {
      expect(sent).toEqual(['H', 'HAL']);
    });
  });

  it('is only for the question or the issues that it was written for', () => {
    const keeper = createKeeper();
    const unsent = { at: question.id, text: 'H' };
    expect(keeper.unsentOf(ideaIn({ is: 'question', question }, { unsent }))).toBe(unsent);
    const now = { is: 'to read', proposal, found: {} } as const;
    expect(keeper.unsentOf(ideaIn(now, { unsent }))).toBeUndefined();
    expect(keeper.unsentOf(ideaIn({ is: 'held' }, { unsent }))).toBeUndefined();
  });
});

it('is in another place with each question and each proposal, and while it waits', () => {
  const nows: IdeaNow[] = [
    { is: 'question', question },
    { is: 'question', question: { ...question, id: 'another' } },
    { is: 'to read', proposal, found: {} },
    { is: 'creating', proposal },
    { is: 'held' },
  ];
  expect(new Set(nows.map(placeOf)).size).toBe(nows.length);
});

describe('the words of an idea', () => {
  it('are its first line until it has a name', () => {
    const now = { is: 'held' } as const;
    expect(ideaName(ideaIn(now))).toBe('TITLE');
    const text = '\nUna lista\ncon altro';
    const unnamed: IdeaState = {
      ...{ id: 'a', repository: 1, name: 'acme/orto', now },
      ...{ text, decided: [] },
    };
    expect(ideaName(unnamed)).toBe('Una lista');
    expect(ideaName({ ...unnamed, text: 'x'.repeat(200) })).toHaveLength(80);
  });

  it.each<[IdeaNow, string]>([
    [{ is: 'working', waits: false, first: true }, 'Claude legge il repository'],
    [{ is: 'working', waits: false, first: false }, 'Claude ci pensa'],
    [{ is: 'working', waits: true, first: true }, 'In attesa: Claude è su un altro lavoro'],
    [{ is: 'held' }, 'Si è fermata'],
    [{ is: 'question', question }, 'Una domanda ti aspetta'],
    [{ is: 'to read', proposal: halfCreated, found: {} }, '1 issue da leggere'],
    [{ is: 'creating', proposal }, 'Le issue stanno nascendo'],
    [{ is: 'creating', proposal, waits: { for: 'certainty' } }, 'Aspetto GitHub'],
    [{ is: 'created', proposal: allCreated }, 'Sono nate 2 issue'],
  ])('say where it is in one line (%#)', (now, line) => {
    expect(lineOfIdea(italian, ideaIn(now))).toBe(line);
  });

  it('say that it has stopped when its repository was taken off, whatever it waits for', () => {
    const trouble = { why: 'not listed' } as const;
    for (const now of [
      { is: 'question', question } as const,
      { is: 'creating', proposal } as const,
    ])
      expect(lineOfIdea(italian, ideaIn(now, { trouble }))).toBe('Si è fermata');
  });

  it('say when the limit ends, and what GitHub answered', () => {
    const until = new Date(2027, 0, 1, 9, 30).getTime();
    expect(troubleOf(italian, { why: 'limit', until })).toMatch(/dalle 09:30 del 01\/01\.$/);
    const github: IdeaTrouble = { why: 'github', failure: { kind: 'no network' } };
    expect(troubleOf(italian, github)).toBe(italian.problem['no network']);
  });

  it.each<Refused>(['to confirm', 'no journal', 'not ready', 'moved on', 'private', 'not saved'])(
    'are there for a press that is refused: %s',
    (kind) => {
      expect(problem(italian, { kind })).toMatch(/\.$/);
    },
  );
});

it('sends an option, the words of the person, or both', () => {
  expect(answerOf('Sì', '')).toBe('Sì');
  expect(answerOf(undefined, ' a modo mio ')).toBe('a modo mio');
  expect(answerOf('Sì', 'ma dopo')).toBe('Sì\n\nma dopo');
  expect(answerOf(undefined, '  ')).toBe('');
});
