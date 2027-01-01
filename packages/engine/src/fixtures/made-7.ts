import type { State } from '@monster-oven/core';

/** The repository of the made-up ideas. */
export const made7 = {
  ...{ id: 7, name: 'acme/made-up', facts: {} },
  profile: { choices: { base: 'trunk' } },
} as unknown as State['repositories'][number];
