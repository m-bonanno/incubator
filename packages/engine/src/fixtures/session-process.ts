import { writeSync } from 'node:fs';
import { createActs } from '../acts.ts';
import { createBox } from '../box.ts';
import { createJournal, realFiles } from '../journal.ts';
import { createSessions, LIMITS, sessionKinds } from '../sessions.ts';

/** An engine with sessions, to be killed. It stops for good before it writes the entry `stop`. */
const [dataDir = '', session = '', stop = '', what = ''] = process.argv.slice(2);
const say = (line: string) => writeSync(1, `${line}\n`);

const box = createBox({ env: {}, cwd: dataDir, program: process.execPath });
const limits = { ...LIMITS, againMs: 50 };
const kinds = sessionKinds(box, limits);
const journal = createJournal({
  dataDir,
  kinds: { acts: new Set(['start session', 'stop session']), decisions: new Map() },
  log: say,
  files: {
    ...realFiles,
    write: (file, data, ...where) => {
      const line = data.toString('latin1');
      if (stop !== '' && line.includes(`"entry":"${stop}"`)) {
        say('stopped');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
      }
      return realFiles.write(file, data, ...where);
    },
  },
});
const acts = createActs({
  journal,
  kinds: [kinds.start, kinds.stop],
  quietMs: 400,
  log: say,
});
const sessions = createSessions({ box, kinds, acts, limits, language: () => 'en' });
await journal.start();
say('usable');
void sessions.sweep();
if (what === 'turn') {
  const files = () => Promise.resolve(Buffer.from('made-up'));
  const { how } = await sessions.turn({
    ...{ repository: 7, session, model: 'made-up', skill: 'made-up', text: 'made-up' },
    files,
    material: () => Promise.resolve(''),
  });
  say(`turn: ${how}`);
}
setInterval(() => undefined, 1_000);
