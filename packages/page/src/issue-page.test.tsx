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
    expect(text).not.toContain('La tua scelta');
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
    expect(sizeIn(html)).toEqual([false, true]);
    expect(text).toContain(
      "Completa: aspetta la Preparazione, che non c'è ancora Prima Claude scrive cosa fare",
    );
    expect(text).toContain(
      'Breve Per una correzione piccola: salta la Preparazione, e la fai partire con il suo bottone.',
    );
    expect(text).toContain('Metti in «Prossime»');
  });

  it('never lowers one that the person chose full', () => {
    expect(sizeIn(read({}, [marked(25, { size: 'full' })]).html)).toEqual([true, false]);
    const was = (size: 'full' | 'short', repository = 1) => ({
      changed: [{ ...HERE, repository, size }],
    });
    expect(sizeIn(read({}, [], was('full')).html)).toEqual([true, false]);
    expect(sizeIn(read({}, [], was('short')).html)).toEqual([false, true]);
    expect(sizeIn(read({}, [], was('full', 2)).html)).toEqual([false, true]);
  });

  it('says before the choice that an open pull request closes it already, and asks', () => {
    expect(read().text).not.toContain('PR aperta');
    const { text } = read({ closedBy: [15] });
    expect(text).toContain(
      "La tua scelta C'è già una PR aperta che la chiude: PR 15. Se la metti in «Prossime», si può fare una seconda volta. Misura",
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
  ])('says why the size of an issue by %s is always full', (author, sentence) => {
    const { html, text } = read({ mine: false, ...(author === undefined ? {} : { author }) });
    expect(html).not.toContain('role="radio"');
    expect(text).toContain("Sempre completa, perché non l'hai scritta tu.");
    expect(text).toContain("Per ora aspetta: la Preparazione non c'è ancora.");
    expect(text).toContain(sentence);
  });

  it('offers a place only among others: the last at first, or where it is', () => {
    expect(read().html).not.toContain('role="combobox"');
    const others = [marked(1, { title: 'One' }), marked(2, { title: 'Two' })];
    expect(read({}, others).text).toContain('Posto 3. Dopo shop #2 «Two»');
    const [one, two] = others as [NextIssue, NextIssue];
    const { text } = read({}, [one, marked(25, { size: 'short' }), two]);
    expect(text).toContain('Posto 2. Dopo shop #1 «One»');
    expect(text).toContain('Salva');
    expect(read({}, [marked(25), one]).text).toContain('Posto 1. Prima di tutte le altre');
  });
});
