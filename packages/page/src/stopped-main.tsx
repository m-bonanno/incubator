import './bootstrap.ts';
import { LANGUAGES } from '@monster-oven/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Speak } from './languages/speak.tsx';
import { reasonIn, Stopped } from './stopped.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no root');

const language = (await window.monsterOven?.language()) ?? LANGUAGES[0];
createRoot(root).render(
  <StrictMode>
    <Speak first={language}>
      <Stopped
        why={reasonIn(location.search)}
        onStart={() => {
          void window.monsterOven?.startEngine();
        }}
      />
    </Speak>
  </StrictMode>,
);
