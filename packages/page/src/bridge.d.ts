import type { Language } from '@monster-oven/core';

declare global {
  /** What the window's preload gives the page (packages/shell/src/preload.cjs). */
  interface Window {
    readonly monsterOven: {
      readonly startEngine: () => Promise<void>;
      readonly language: () => Promise<Language>;
      readonly chooseLanguage: (language: Language) => Promise<void>;
    };
  }
}
