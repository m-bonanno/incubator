import type { Language } from '@monster-oven/core';

declare global {
  interface Window {
    /**
     * What the window's preload gives the page (packages/shell/src/preload.cjs). It is not there in
     * an ordinary browser, where the page still has to say that it cannot read the state.
     */
    readonly monsterOven?: {
      readonly startEngine: () => Promise<void>;
      /** Undefined when the app was not installed. */
      readonly version: () => Promise<string | undefined>;
      readonly language: () => Promise<Language>;
      readonly chooseLanguage: (language: Language) => Promise<void>;
    };
  }
}
