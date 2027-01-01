import { createJournal, startEngine } from '@monster-oven/engine';

const dataDir = process.env.MONSTER_OVEN_DATA ?? '';
const { port, secret, stopped } = await startEngine({
  pageDir: process.env.MONSTER_OVEN_PAGE ?? '',
  dataDir,
  journal: createJournal({ dataDir, kinds: { acts: new Set(), decisions: new Map() } }),
  gh: {
    ask: () => Promise.reject(new Error('made up')),
    fetch: () => Promise.reject(new Error('made up')),
    close: () => undefined,
  },
});
process.parentPort.postMessage({ port, secret });
await stopped;
console.error('The deaf engine was asked to stop.');
for (;;) {
  // It never ends.
}
