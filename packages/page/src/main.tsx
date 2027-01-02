import './bootstrap.ts';
import { LANGUAGES } from '@monster-oven/core';
import { BreakpointsProvider, Dialog } from '@viraui/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app.tsx';
import { Speak } from './languages/speak.tsx';
import { panels } from './panels.ts';
import { readState } from './read-state.ts';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no root');

/** The same width as in page.css. */
const BREAKPOINTS = { wide: '64em' };

const [language = LANGUAGES[0], version, first] = await Promise.all([
  window.monsterOven?.language(),
  window.monsterOven?.version(),
  readState(),
]);
createRoot(root).render(
  <StrictMode>
    <Speak
      first={language}
      onChoose={(next) => {
        void window.monsterOven?.chooseLanguage(next);
      }}
    >
      <Dialog.Provider>
        <Dialog.IndentBackground />
        <Dialog.Indent>
          <BreakpointsProvider breakpoints={BREAKPOINTS}>
            <App first={first} version={version} />
          </BreakpointsProvider>
        </Dialog.Indent>
        <div ref={panels} className="panels" />
      </Dialog.Provider>
    </Speak>
  </StrictMode>,
);
