import type { IssueToRead, NextIssue } from '@monster-oven/core';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { Answer } from './ask.ts';
import { issue, marked } from './fixtures/open.ts';
import { shown } from './fixtures/shown.tsx';
import { IssuePage } from './issue-page.tsx';

const HERE = { ...issue(25, 'Fix it'), repository: 1 };
const READ: IssueToRead = {
  ...HERE,
  ...{ seen: 'made-up', body: 'One\n\n<script>alert(1)</script> <!-- hidden -->', mine: true },
};

const page = (
  told: Answer<IssueToRead> | undefined,
  next: readonly NextIssue[] = [],
  more: Partial<ComponentProps<typeof IssuePage>> = {},
) =>
  shown(
    <IssuePage
      issue={HERE}
      told={told}
      next={next}
      names={new Map([[1, 'shop']])}
      atWork={undefined}
      onStart={vi.fn()}
      onChoose={vi.fn()}
      onAgain={vi.fn()}
      onBack={vi.fn()}
      changed={[]}
      {...more}
    />,
  );
const read = (
  change: Partial<IssueToRead> = {},
  next?: readonly NextIssue[],
  more?: Parameters<typeof page>[2],
) => page({ value: { ...READ, ...change } }, next, more);
/** The size that is chosen, when there is a choice. */
const sizeIn = (html: string) =>
  [...html.matchAll(/role="radio"[^>]*/g)].map(([one]) => one.includes('aria-checked="true"'));

describe('the page where an issue is read', () => {
  it('says that it reads, and then why it could not', () => {
    expect(page(undefined).text).toMatch(/Fix it shop #25 Leggo l'issue da GitHub…$/);
    const { text, html } = page({ problem: { kind: 'no network' } });
    expect(text).toMatch(/GitHub non si raggiunge.* Riprova$/);
    expect(html).toContain('role="alert"');
    expect(text).not.toContain('Che cosa ne fai?');
  });

  it('shows all the text as text, what HTML would hide too', () => {
    const { html, text } = read();
    expect(html).not.toContain('<script');
    expect(text).toContain('shop #25, scritta da te');
    expect(text).toContain('One <script>alert(1)</script> <!-- hidden -->');
    expect(text).toContain('I commenti non sono qui');
    expect(read({ body: 'a\u202eb', title: 'c\u200bd' }).text).toMatch(/c⟨U\+200B⟩d.*a⟨U\+202E⟩b/);
    expect(read({ body: ' ' }).text).toContain('Non ha un testo, solo il titolo.');
  });

  it('lets the person choose the size of their own, at first the one that can start', () => {
    const { html, text } = read();
    expect(sizeIn(html)).toEqual([true, false]);
    expect(text).toContain('Come la fa Claude Breve Per una correzione piccola, senza un piano.');
    expect(text).toContain('Con un piano Prima Claude scrive un piano, e tu lo approvi.');
    expect(text).toContain('per ora può solo aspettare in «Prossime».');
    expect(text).toContain('Metti in «Prossime»');
  });

  it('starts one from here, and says that the first press changes nothing', () => {
    const { text } = read();
    expect(text).toMatch(
      /Inizia… Prima ti mostro che cosa succede\. Parte solo dopo un altro sì\. Oppure più tardi/,
    );
    const full = read({}, [marked(25, { size: 'full' })]).text;
    expect(full).not.toMatch(/Inizia…|Oppure/);
    expect(read({ mine: false }).text).not.toMatch(/Inizia…|Oppure/);
  });

  it('says before the press that Claude is at another one, and only offers a place', () => {
    const { text } = read({}, [], { atWork: 'Water it' });
    expect(text).toContain(
      "Claude sta facendo «Water it», e ne fa una alla volta. Questa la inizi dopo, da «Prossime», o adesso se metti in pausa l'altra.",
    );
    expect(text).not.toMatch(/Inizia…|Oppure/);
    expect(text).toContain('Metti in «Prossime»');
    // One that cannot start anyway waits for something else.
    expect(read({ mine: false }, [], { atWork: 'Water it' }).text).not.toContain('Water it');
  });

  it('never lowers one that the person chose full', () => {
    expect(sizeIn(read({}, [marked(25, { size: 'full' })]).html)).toEqual([false, true]);
    const was = (size: 'full' | 'short', repository = 1) => ({
      changed: [{ ...HERE, repository, size }],
    });
    expect(sizeIn(read({}, [], was('full')).html)).toEqual([false, true]);
    expect(sizeIn(read({}, [], was('short')).html)).toEqual([true, false]);
    expect(sizeIn(read({}, [], was('full', 2)).html)).toEqual([true, false]);
  });

  it('says before the choice that an open pull request closes it already, and asks', () => {
    expect(read().text).not.toContain('PR aperta');
    const { text } = read({ closedBy: [15] });
    expect(text).toContain(
      "Che cosa ne fai? C'è già una PR aperta che la chiude: PR 15. Se vai avanti, si può fare una seconda volta. Come la fa Claude",
    );
    expect(text).toContain('Metti lo stesso in «Prossime»');
    expect(read({ mine: false, closedBy: [15, 16] }).text).toContain('PR 15, PR 16. ');
    // That was said already of one that is there.
    const there = read({ closedBy: [15] }, [marked(25)]).text;
    expect(there).toContain('PR 15. ');
    expect(there).not.toMatch(/seconda volta|lo stesso/);
  });

  it.each([
    ['somebody', 'shop #25, scritta da somebody'],
    [undefined, 'shop #25, scritta da un account cancellato'],
  ])('says why an issue by %s always has a plan', (author, sentence) => {
    const { html, text } = read({ mine: false, ...(author === undefined ? {} : { author }) });
    expect(html).not.toContain('role="radio"');
    expect(text).toContain("Sempre con un piano, perché non l'hai scritta tu.");
    expect(text).toContain('per ora può solo aspettare in «Prossime».');
    expect(text).toContain(sentence);
  });

  it('offers a place only among others, by their title and never by a number', () => {
    expect(read().html).not.toContain('role="combobox"');
    const [one, two] = [marked(1, { title: 'One' }), marked(2, { title: 'Two' })];
    const all = { ...one, size: 'short' } as const;
    expect(read({}, [all, { ...two, size: 'short' }]).text).toContain(
      'Posto in «Prossime» Dopo «Two» Metti',
    );
    const { text } = read({}, [one, marked(25, { size: 'short' }), two]);
    expect(text).toContain('Posto in «Prossime» Dopo «One» Salva');
    expect(read({}, [marked(25), one]).text).toContain('Posto in «Prossime» Prima di tutte');
  });

  it('proposes a place before those that wait for a plan at the end, but for one that waits too', () => {
    const short = marked(1, { title: 'One', size: 'short' });
    const full = [marked(2, { title: 'Two' }), marked(3, { title: 'Three' })];
    expect(read({}, [short, ...full]).text).toContain('Dopo «One»');
    expect(read({}, full).text).toContain('Prima di tutte');
    expect(read({}, [...full, short]).text).toContain('Dopo «One»');
    expect(read({ mine: false }, [short, ...full]).text).toContain('Dopo «Three»');
  });

  it('says of which repository the other is, when they are more than one', () => {
    const names = new Map([
      [1, 'shop'],
      [2, 'site'],
    ]);
    const other = marked(4, { repository: 2, title: 'Two', size: 'short' });
    expect(read({}, [other], { names }).text).toContain('Dopo «Two», site #4');
  });
});
