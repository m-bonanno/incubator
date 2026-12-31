import { startEngine } from '@monster-oven/engine';

const { port, secret, stopped } = await startEngine({
  pageDir: process.env.MONSTER_OVEN_PAGE ?? '',
  dataDir: process.env.MONSTER_OVEN_DATA ?? '',
  gh: { ask: () => Promise.reject(new Error('made up')), close: () => undefined },
});
process.parentPort.postMessage({ port, secret });
await stopped;
console.error('The deaf engine was asked to stop.');
for (;;) {
  // It never ends.
}
