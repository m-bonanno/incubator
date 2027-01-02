import type { Language } from '@monster-oven/core';

/** Here, and not with the words of the page: when they are said there is no page yet. */
export const STILL_CLOSING: Readonly<
  Record<Language, { readonly title: string; readonly text: string; readonly stop: string }>
> = {
  en: {
    title: 'Monster Oven is still closing',
    text: 'It opens by itself as soon as the computer has finished closing it. That can take a few minutes. If it does not open, restart the computer.',
    stop: 'Do not wait',
  },
  it: {
    title: 'Monster Oven si sta ancora chiudendo',
    text: 'Si apre da solo appena il computer ha finito di chiuderlo. Può volerci qualche minuto. Se non si apre, riavvia il computer.',
    stop: 'Non aspettare',
  },
};
