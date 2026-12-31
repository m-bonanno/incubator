import { expect, it } from 'vitest';
import { engineEnv } from './engine-env.ts';

it('gives the engine the page and what Windows needs, and nothing else', () => {
  expect(engineEnv('/made-up/page', 'C:\\Windows')).toEqual({
    MONSTER_OVEN_PAGE: '/made-up/page',
    SystemRoot: 'C:\\Windows',
  });
});

it('gives only the page where there is no SystemRoot', () => {
  expect(engineEnv('/made-up/page', undefined)).toEqual({ MONSTER_OVEN_PAGE: '/made-up/page' });
});
