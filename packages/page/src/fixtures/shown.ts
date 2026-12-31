import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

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

export function shown(element: ReactElement): { readonly html: string; readonly text: string } {
  const html = renderToStaticMarkup(element);
  return { html, text: textOf(html) };
}
