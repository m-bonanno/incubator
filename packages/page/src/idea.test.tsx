import type { Closed, IdeaNow, IdeaState, IdeaTrouble, Refused } from '@monster-oven/core';
import { describe, expect, it, vi } from 'vitest';
import { Environment } from './environment.tsx';
import { allCreated, halfCreated, ideaIn, proposal, question } from './fixtures/idea.ts';
import { added } from './fixtures/open.ts';
import { shown, textOf } from './fixtures/shown.tsx';
import { IdeaPage } from './idea-page.tsx';
import { answerOf } from './idea-question.tsx';
import { ideaName, lineOfIdea, troubleOf } from './idea-words.ts';
import { italian } from './languages/italian.ts';
import { NewIdea, type IdeaDraft } from './new-idea.tsx';
import { problem } from './words.ts';

const page = (now: IdeaNow, more?: Partial<IdeaState>, environment: Closed = 'ready') =>
  shown(
    <IdeaPage
      idea={ideaIn(now, more)}
      name="orto"
      environment={environment}
      onEnvironment={vi.fn()}
      onAct={vi.fn()}
      onBack={vi.fn()}
    />,
  );
/** Each button by its words, and whether it can be pressed. */
const buttonsOf = (html: string) =>
  [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/gs)].map(([, signs = '', inside = '']) => [
    textOf(inside),
    !/aria-disabled="true"| disabled/.test(signs),
  ]);

describe('a new idea', () => {
  const fresh = (draft: Partial<IdeaDraft>, environment: Closed = 'ready') =>
    shown(
      <NewIdea
        repositories={[added(1, 'acme/orto'), added(2, 'acme/shop', { changes: [{} as never] })]}
        names={new Map([[1, 'orto']])}
        environment={environment}
        draft={{ id: 'made-up', text: '', ...draft }}
        onDraft={vi.fn()}
        onEnvironment={vi.fn()}
        onBegin={vi.fn()}
        onBack={vi.fn()}
      />,
    );
  const canBegin = (...given: Parameters<typeof fresh>) =>
    buttonsOf(fresh(...given).html).find(([words]) => words === 'Comincia le domande')?.[1];

  it('begins when it has words, a repository and a Claude that is ready', () => {
    expect(canBegin({ repository: 1, text: 'Vorrei una lista' })).toBe(true);
    expect(canBegin({ text: 'Vorrei una lista' })).toBe(false);
    expect(canBegin({ repository: 1, text: ' \n ' })).toBe(false);
    expect(canBegin({ repository: 1, text: 'Vorrei una lista' }, 'signed out')).toBe(false);
  });

  it('says the name of the repository, not its number', () => {
    expect(fresh({ repository: 1 }).text).toContain('Repository orto');
  });

  it('says how long it is when it is too long', () => {
    const draft = { repository: 1, text: 'x'.repeat(10_001) };
    expect(canBegin(draft)).toBe(false);
    expect(fresh(draft).text).toContain('Troppo lungo: 10.001 caratteri, e il massimo è 10.000.');
  });
});

describe('what is missing before Claude can be asked', () => {
  const missing = (environment: Closed) => {
    const { html, text } = shown(<Environment environment={environment} onAct={vi.fn()} />);
    return { text, buttons: buttonsOf(html).map(([words]) => words) };
  };

  it.each<[Closed, RegExp, string[]]>([
    ['not known', /Controllo se Claude è pronto/, []],
    ['no containers', /wsl --update/, ['Ricontrolla']],
    ['not prepared', /Si prepara una volta/, ["Prepara l'ambiente"]],
    ['preparing', /Preparo l'ambiente/, []],
    ['preparing failed', /non si è potuto preparare/, ["Prepara l'ambiente"]],
    ['signed out', /si apre una finestra/, ['Accedi a Claude']],
    ['signing in', /Finisci nella finestra/, []],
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
    [{ waits: true, first: true }, "Claude è su un'altra idea"],
  ])('says what is going on (%#)', (now, words) => {
    const { html, text } = page({ is: 'working', ...now });
    expect(text).toContain(words);
    expect(html).toMatch(/role="status"/);
  });

  it('shows each issue whole before it is created, as text and never as HTML', () => {
    const { html, text } = page({ is: 'to read', proposal, found: {} });
    expect(text).toContain("2 issue da leggere Su GitHub non c'è ancora niente.");
    expect(text).toContain('LIST Non dipende da altre BODY <script>x</script>');
    expect(text).toContain('BUTTON Viene dopo «LIST» NEEDS «LIST»');
    expect(text).toContain("C'era già THERE (chiusa) COVERS Apri #41");
    expect(html).not.toContain('<script>');
    expect(buttonsOf(html).slice(2)).toEqual([
      ['Crea le 2 issue', true],
      ['Chiedi la modifica', false],
    ]);
  });

  it('stops at private data, and lets the person decide', () => {
    const found = { b: [{ kind: 'email', text: 'anna@host.it' }] } as const;
    const { html, text } = page({ is: 'to read', proposal, found });
    expect(text).toContain('Ho trovato un dato privato Non ho creato niente.');
    expect(text).toMatch(/BUTTON Viene dopo «LIST» Un indirizzo email: anna@host\.it/);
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
    expect(text).toContain('LIST Non dipende da altre Apri #69');
    expect(text).toContain('BUTTON Viene dopo #69 NEEDS #69');
    expect(buttonsOf(html).slice(2)).toEqual([['Crea quella che manca', true]]);
  });

  it('shows the issues with their links, and cannot be thrown away while they are made', () => {
    const creating = page({ is: 'creating', proposal: halfCreated });
    expect(creating.text).toContain("Creo le issue su GitHub, una dopo l'altra.");
    expect(buttonsOf(creating.html)).toEqual([['Indietro', true]]);
    const { html, text } = page({ is: 'created', proposal: allCreated }, { text: '', decided: [] });
    expect(text).toContain('Sono nate 2 issue Sono su GitHub, tra le issue da valutare.');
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

describe('the words of an idea', () => {
  it('are its first line until it has a name', () => {
    const now = { is: 'held' } as const;
    expect(ideaName(ideaIn(now))).toBe('TITLE');
    const text = '\nUna lista\ncon altro';
    const unnamed: IdeaState = { ...{ id: 'a', repository: 1, now }, text, decided: [] };
    expect(ideaName(unnamed)).toBe('Una lista');
    expect(ideaName({ ...unnamed, text: 'x'.repeat(200) })).toHaveLength(80);
  });

  it.each<[IdeaNow, string]>([
    [{ is: 'working', waits: false, first: true }, 'Claude legge il repository'],
    [{ is: 'working', waits: false, first: false }, 'Claude ci pensa'],
    [{ is: 'working', waits: true, first: true }, "In attesa: Claude è su un'altra idea"],
    [{ is: 'held' }, 'Si è fermata'],
    [{ is: 'question', question }, 'Una domanda ti aspetta'],
    [{ is: 'to read', proposal: halfCreated, found: {} }, '1 issue da leggere'],
    [{ is: 'creating', proposal }, 'Le issue stanno nascendo'],
    [{ is: 'created', proposal: allCreated }, 'Sono nate 2 issue'],
  ])('say where it is in one line (%#)', (now, line) => {
    expect(lineOfIdea(italian, ideaIn(now))).toBe(line);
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
