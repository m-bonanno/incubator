import type { Watch } from '../next.ts';

/** With nothing that the person marked. */
export const noWatch: Watch = {
  ask: () => ({ ids: [], told: () => undefined }),
  only: () => Promise.resolve(),
};
