import type { Language } from '@monster-oven/core';
import { createContext, use, useLayoutEffect, useState, type ReactNode } from 'react';
import { english, type Words } from './english.ts';
import { italian } from './italian.ts';

export const WORDS: Readonly<Record<Language, Words>> = { en: english, it: italian };

interface Spoken {
  readonly language: Language;
  readonly words: Words;
  readonly onChoose: (language: Language) => void;
}

/** Only a test gives it words of its own. */
export const Spoken = createContext<Spoken | undefined>(undefined);

export function useSpoken(): Spoken {
  const spoken = use(Spoken);
  if (!spoken) throw new Error('No language was given');
  return spoken;
}

export const useWords = (): Words => useSpoken().words;

export function Speak({
  first,
  onChoose,
  children,
}: {
  readonly first: Language;
  readonly onChoose?: (language: Language) => void;
  readonly children: ReactNode;
}) {
  const [language, setLanguage] = useState(first);
  useLayoutEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  const spoken = {
    language,
    words: WORDS[language],
    onChoose(next: Language) {
      setLanguage(next);
      onChoose?.(next);
    },
  };
  return <Spoken value={spoken}>{children}</Spoken>;
}
