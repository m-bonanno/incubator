import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isLanguage, LANGUAGES, type Language } from '@monster-oven/core';

export interface KeptLanguage {
  now(): Language;
  /** What is not a language, from a page, changes nothing. */
  choose(value: unknown): void;
}

function kept(path: string): Language {
  try {
    const { language } = JSON.parse(readFileSync(path, 'utf8')) as { readonly language?: unknown };
    if (isLanguage(language)) return language;
  } catch {
    // Not there, or not to be read: nothing is lost but a choice that is made with one press.
  }
  return LANGUAGES[0];
}

/** Kept by the window, not by the page: it is needed also when there is no engine. */
export function openLanguage(dataDir: string): KeptLanguage {
  const path = join(dataDir, 'settings.json');
  let language = kept(path);
  return {
    now: () => language,
    choose(value) {
      if (!isLanguage(value)) return;
      language = value;
      try {
        writeFileSync(path, JSON.stringify({ language }));
      } catch (error) {
        const { code = 'no code' } = error as NodeJS.ErrnoException;
        console.error(`The language was not written: ${code}`);
      }
    },
  };
}
