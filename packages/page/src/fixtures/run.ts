import type { RunNow, RunState } from '@monster-oven/core';
import { issue } from './open.ts';

/** For a page on which nobody asks for a change. */
export const NOT_ASKED = {
  ...{ since: { told: undefined, onLines: () => undefined }, written: '', hint: '', isBusy: false },
  ...{ onWritten: () => undefined, onHint: () => undefined, onIdea: () => undefined },
};

/** The one issue that Claude does, of the first repository. */
export const runIn = (now: RunNow, more: Partial<RunState> = {}): RunState => ({
  ...issue(12, 'TITLE'),
  ...{ id: 'made-up-run', repository: 1, name: 'acme/shop', base: 'main', now },
  ...{ steps: [], again: false, files: [] },
  ...more,
});
