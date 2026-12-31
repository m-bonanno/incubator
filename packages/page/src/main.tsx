import './bootstrap.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Factory } from './factory.tsx';
import { readState } from './read-state.ts';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no root');

const state = await readState();
createRoot(root).render(
  <StrictMode>
    <Factory state={state} />
  </StrictMode>,
);
