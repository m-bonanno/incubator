import { createBox, createWork, startEngine } from '@monster-oven/engine';

const dataDir = process.env.MONSTER_OVEN_DATA ?? '';
const gh = {
  ask: () => Promise.reject(new Error('made up')),
  fetch: () => Promise.reject(new Error('made up')),
  close: () => undefined,
};
const { port, secret, stopped } = await startEngine({
  pageDir: process.env.MONSTER_OVEN_PAGE ?? '',
  dataDir,
  work: createWork({
    ...{ dataDir, gh, language: () => 'en' },
    box: createBox({ env: {}, cwd: dataDir, program: 'made-up' }),
  }),
  own: [],
  gh,
});
process.parentPort.postMessage({ port, secret });
await stopped;
console.error('The deaf engine was asked to stop.');
for (;;) {
  // It never ends.
}
