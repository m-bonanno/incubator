import type { Language } from '@monster-oven/core';

const NAMES: Readonly<Record<Language, string>> = { en: 'English', it: 'Italian' };

/** Under each message, and not only at the start: the person can change it between two turns. */
export const spokenIn = (text: string, language: Language): string =>
  `${text}\n\n(From the program, not from the person: whatever you give for the person to read is in ${NAMES[language]}, also when the idea, the issue, the repository or what was said before is in another language. Words that go in the product are quoted in their own language. What goes to GitHub keeps the language that your instructions say for it.)`;
