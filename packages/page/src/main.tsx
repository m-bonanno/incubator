import './bootstrap.ts';
import { BreakpointsProvider, Dialog } from '@viraui/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app.tsx';
import { readState } from './read-state.ts';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no root');

/** The same width as in page.css. */
const BREAKPOINTS = { wide: '64em' };

const first = await readState();
createRoot(root).render(
  <StrictMode>
    <Dialog.Provider>
      <Dialog.IndentBackground />
      <Dialog.Indent>
        <BreakpointsProvider breakpoints={BREAKPOINTS}>
          <App first={first} />
        </BreakpointsProvider>
      </Dialog.Indent>
    </Dialog.Provider>
  </StrictMode>,
);
