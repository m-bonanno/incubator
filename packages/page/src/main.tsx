import './bootstrap.ts';
import { Dialog } from '@viraui/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app.tsx';
import { readState } from './read-state.ts';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no root');

const first = await readState();
createRoot(root).render(
  <StrictMode>
    <Dialog.Provider>
      <Dialog.IndentBackground />
      <Dialog.Indent>
        <App first={first} />
      </Dialog.Indent>
    </Dialog.Provider>
  </StrictMode>,
);
