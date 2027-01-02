import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Words } from '../languages/english.ts';
import { italian } from '../languages/italian.ts';
import { Spoken } from '../languages/speak.tsx';

const ENTITIES: Readonly<Record<string, string>> = {
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#x27;': "'",
  '&amp;': '&',
};

/** The words of a piece of HTML, as a person reads them. */
export const textOf = (html: string): string =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(lt|gt|quot|#x27|amp);/g, (one) => ENTITIES[one] ?? one)
    .replace(/\s+/g, ' ')
    .trim();

/** The words of the box at the top of the first page. */
export const turnsOf = (html: string): string =>
  textOf(/<section aria-label="(?:Tocca a te|Your turn)".*?<\/section>/s.exec(html)?.[0] ?? '');

/** In Italian unless it is asked otherwise: its words are the ones that the owner approved. */
export function shown(
  element: ReactElement,
  words: Words = italian,
): { readonly html: string; readonly text: string } {
  const language = words === italian ? 'it' : 'en';
  const html = renderToStaticMarkup(
    <Spoken value={{ language, words, onChoose: () => undefined }}>{element}</Spoken>,
  );
  return { html, text: textOf(html) };
}
