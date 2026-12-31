import './bootstrap.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { reasonIn, Stopped } from './stopped.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no root');

createRoot(root).render(
  <StrictMode>
    <Stopped
      why={reasonIn(location.search)}
      onStart={() => {
        void window.monsterOven.startEngine();
      }}
    />
  </StrictMode>,
);
